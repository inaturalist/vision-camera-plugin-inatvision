// Downloads the first photo of the observations in
// example/__tests__/observations.json, runs the on-device suite that
// identifies them (inatvision.observations.harness.ts), and deletes the photos
// again, also when the tests fail or the run is interrupted.
/* global AbortSignal */
const { Buffer } = require('node:buffer');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { parseArgs } = require('node:util');
const checkTaxonomy = require('./check-taxonomy');
const observations = require('../__tests__/observations.json');

const usage = `Usage: test-observations.js <ios|android> [--model <file> --taxonomy <file> [--geomodel <file>]]

Tests the example model by default. Pass --model (.mlmodel for ios, .tflite for
android) and --taxonomy (.csv) to test a full model instead, and --geomodel to
test its geomodel too.`;

const exampleDir = path.join(__dirname, '..');
// One folder per platform, so that both can run at the same time.
const getPhotosDir = (platform) =>
  path.join(exampleDir, '__tests__', 'fixtures', `observations-${platform}`);

// Where inatvision.observations.harness.ts looks for a full model. Apps on the
// simulator can read /tmp of the Mac, apps on Android /data/local/tmp.
const deviceModelDir = {
  ios: '/tmp/inatvision-observations-model',
  android: '/data/local/tmp/inatvision-observations-model',
};

const ATTEMPTS = 3;
const TIMEOUT_MS = 30000;

const interrupted = new AbortController();
let harness;
process.on('SIGINT', () => interrupted.abort(new Error('Interrupted')));
process.on('SIGTERM', () => {
  interrupted.abort(new Error('Terminated'));
  harness?.kill('SIGTERM');
});

/** Fetches a URL, and tries again after a network error, a 429 or a 5xx. */
async function fetchWithRetry(url, read) {
  for (let attempt = 1; ; attempt++) {
    let error;
    let canRetry = true;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.any([
          interrupted.signal,
          AbortSignal.timeout(TIMEOUT_MS),
        ]),
      });
      if (response.ok) {
        return await read(response);
      }
      error = new Error(`${url} answered with status ${response.status}`);
      canRetry = response.status === 429 || response.status >= 500;
    } catch (cause) {
      const reason = cause.cause?.message ?? cause.message;
      error = new Error(`${url} failed: ${reason}`, { cause });
    }
    interrupted.signal.throwIfAborted();
    if (!canRetry || attempt === ATTEMPTS) {
      throw error;
    }
    await sleep(1000 * 2 ** attempt, undefined, { signal: interrupted.signal });
  }
}

async function downloadPhoto(observation, photosDir) {
  if (!observation) {
    throw new Error('the observation no longer exists');
  }
  const photo = observation.photos[0];
  if (!photo) {
    throw new Error('the observation no longer has a photo');
  }
  // The API returns the URL of the thumbnail. "large" is at most 1024 pixels
  // wide or high, more than the model looks at.
  const url = photo.url.replace('/square.', '/large.');
  const bytes = await fetchWithRetry(url, async (response) => {
    const type = response.headers.get('content-type');
    if (!type?.startsWith('image/')) {
      throw new Error(`expected an image, got ${type}`);
    }
    return Buffer.from(await response.arrayBuffer());
  });
  // Always .jpg, so that the test knows the name. The image loaders of both
  // platforms look at the content.
  await fs.writeFile(path.join(photosDir, `${observation.id}.jpg`), bytes);
}

async function downloadPhotos(photosDir) {
  const ids = observations.map(({ id }) => id);
  console.log(`Downloading the photos of ${ids.length} observations...`);
  await fs.mkdir(photosDir, { recursive: true });
  const { results } = await fetchWithRetry(
    `https://api.inaturalist.org/v1/observations?id=${ids.join(',')}&per_page=${ids.length}`,
    (response) => response.json(),
  );
  const downloads = await Promise.allSettled(
    ids.map((id) =>
      downloadPhoto(
        results.find((result) => result.id === id),
        photosDir,
      ),
    ),
  );
  interrupted.signal.throwIfAborted();
  const failures = downloads.flatMap(({ reason }, index) =>
    reason
      ? `  https://www.inaturalist.org/observations/${ids[index]}: ${reason.message}`
      : [],
  );
  if (failures.length > 0) {
    throw new Error(`Could not download every photo:\n${failures.join('\n')}`);
  }
}

async function clearModel(platform) {
  const dir = deviceModelDir[platform];
  if (platform === 'ios') {
    await fs.rm(dir, { recursive: true, force: true });
  } else {
    execFileSync('adb', ['shell', 'rm', '-rf', dir], { stdio: 'inherit' });
  }
}

async function stageModel(platform, { model, geomodel, taxonomy }) {
  const dir = deviceModelDir[platform];
  const models = geomodel ? { model, geomodel } : { model };
  const adb = (...args) => execFileSync('adb', args, { stdio: 'inherit' });
  if (platform === 'ios') {
    await fs.mkdir(dir, { recursive: true });
    await fs.copyFile(taxonomy, path.join(dir, 'taxonomy.csv'));
  } else {
    adb('shell', 'mkdir', '-p', dir);
    adb('push', taxonomy, `${dir}/taxonomy.csv`);
  }
  for (const [name, file] of Object.entries(models)) {
    console.log(`Copying ${path.basename(file)} to ${dir}...`);
    if (platform === 'ios') {
      execFileSync('xcrun', ['coremlcompiler', 'compile', file, dir], {
        stdio: ['ignore', 'ignore', 'inherit'],
      });
      await fs.rename(
        path.join(dir, `${path.basename(file, '.mlmodel')}.mlmodelc`),
        path.join(dir, `${name}.mlmodelc`),
      );
    } else {
      adb('push', file, `${dir}/${name}.tflite`);
    }
  }
}

function runHarness(platform) {
  return new Promise((resolve, reject) => {
    harness = spawn('yarn', [`test:harness:${platform}`], {
      cwd: exampleDir,
      env: { ...process.env, HARNESS_OBSERVATIONS: 'true' },
      stdio: 'inherit',
    });
    harness.on('error', reject);
    harness.on('exit', (code) => resolve(code ?? 1));
  });
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: 'string' },
      geomodel: { type: 'string' },
      taxonomy: { type: 'string' },
    },
  });
  const [platform] = positionals;
  const { model, geomodel, taxonomy } = values;
  if (
    positionals.length !== 1 ||
    !Object.hasOwn(deviceModelDir, platform) ||
    !model !== !taxonomy ||
    (geomodel && !model)
  ) {
    throw new Error(usage);
  }
  for (const file of Object.values(values)) {
    await fs.access(file);
  }
  if (taxonomy) {
    await checkTaxonomy(taxonomy, { hasGeomodel: Boolean(geomodel) });
  }

  const photosDir = getPhotosDir(platform);
  try {
    if (model) {
      await clearModel(platform);
      await stageModel(platform, values);
    }
    await downloadPhotos(photosDir);
    process.exitCode = await runHarness(platform);
    interrupted.signal.throwIfAborted();
  } finally {
    await fs.rm(photosDir, { recursive: true, force: true });
    if (model) {
      await clearModel(platform);
    }
    console.log('Deleted the downloaded photos.');
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
