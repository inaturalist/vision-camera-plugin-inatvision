// Downloads the example model files into the example app.
// Port of scripts/add-example-model.js from iNaturalistReactNative / SeekReactNative.
const { DownloaderHelper } = require('node-downloader-helper');
const fs = require('fs').promises;
const path = require('path');
const yargs = require('yargs');

const binariesBaseDir =
  'https://github.com/inaturalist/model-files/releases/download/v25.01.15';

const androidExt = 'tflite';
const iosExt = 'mlmodel';
const cvModelFilename = 'INatVision_Small_2_fact256_8bit';
const geomodelFilename = 'INatGeomodel_Small_2_8bit';

const androidDestination = path.join(
  __dirname,
  '..',
  'example',
  'android',
  'app',
  'src',
  'main',
  'assets',
);
const iosDestination = path.join(__dirname, '..', 'example', 'ios');

const platforms = {
  android: {
    destination: androidDestination,
    files: [
      `${cvModelFilename}.${androidExt}`,
      `${geomodelFilename}.${androidExt}`,
      'taxonomy.csv',
    ],
  },
  ios: {
    destination: iosDestination,
    files: [
      `${cvModelFilename}.${iosExt}`,
      `${geomodelFilename}.${iosExt}`,
      'taxonomy.json',
    ],
  },
};

const fileExists = async (filePath) => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

const downloadFile = (url, destination) =>
  new Promise((resolve, reject) => {
    const dl = new DownloaderHelper(url, destination, { override: true });
    dl.on('end', () => {
      console.log(`Download Completed: ${url}`);
      resolve();
    });
    dl.on('error', (err) => reject(err));
    dl.start().catch(reject);
  });

const downloadPlatform = async (name) => {
  const { destination, files } = platforms[name];

  console.log(`Checking ${name} model files...`);
  const missing = [];
  for (const file of files) {
    if (!(await fileExists(path.join(destination, file)))) {
      missing.push(file);
    }
  }

  if (missing.length === 0) {
    console.log(`${name} model files exist!`);
    return;
  }

  console.log(
    `${name} model files missing (${missing.join(', ')}), downloading from '${binariesBaseDir}'...`,
  );

  await fs.mkdir(destination, { recursive: true });
  for (const file of missing) {
    await downloadFile(`${binariesBaseDir}/${file}`, destination);
  }

  console.log(`${name} done!`);
};

yargs
  .usage('Usage: $0 [args]')
  .option('platform', {
    alias: 'p',
    type: 'string',
    choices: ['android', 'ios', 'all'],
    default: 'all',
    description: 'Platform to download example model files for',
  })
  .command(
    '$0',
    'Download example model files if not present',
    () => {},
    async (argv) => {
      const selected =
        argv.platform === 'all' ? Object.keys(platforms) : [argv.platform];
      try {
        for (const name of selected) {
          await downloadPlatform(name);
        }
      } catch (err) {
        console.error('Download Failed', err);
        process.exitCode = 1;
      }
    },
  )
  .help().argv;
