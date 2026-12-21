import * as fc from 'fast-check';
import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  buildAndroidTaxonomy,
  buildIosTaxonomy,
  writeCases,
  writeTaxonomy,
} from './helpers/taxonomyDrivers';

// Runs the taxonomy code of both platforms on the same generated taxonomies
// and scores and compares what they return. Both need to run on the same
// machine, and the iOS one needs CoreML, so this only runs on macOS.
//
// The taxonomies and scores differ on every run. A failure prints the seed:
// TAXONOMY_SEED=<seed> runs the same ones again. TAXONOMY_RUNS=<number> sets
// how many taxonomies are generated.

const LIFE = 48460;
const seed = process.env.TAXONOMY_SEED
  ? Number(process.env.TAXONOMY_SEED)
  : Math.floor(Math.random() * 2 ** 31);

// The taxonomy of the example model, there after `yarn add-example-model`.
// TAXONOMY_EXAMPLE_REQUIRED fails the test instead of skipping it without it.
const exampleTaxonomyPath = [
  'example/ios/taxonomy.csv',
  'example/android/app/src/main/assets/taxonomy.csv',
]
  .map((file) => path.join(process.cwd(), file))
  .find((file) => fs.existsSync(file));

// ---------------------------------------------------------------------------
// Generators

const uniform = (min, max) =>
  fc
    .integer({ min: 0, max: 2 ** 20 })
    .map((step) => min + ((max - min) * step) / 2 ** 20);

const rankLevels = [70, 60, 57, 50, 40, 34.5, 30, 20, 10, 5];

/**
 * A taxonomy as rows for writeTaxonomy. Every taxon hangs below an earlier one
 * or below Life, the taxa without children are the leaves, and the rows come
 * in any order.
 */
const taxonomyArbitrary = fc
  .record({
    taxa: fc.array(
      fc.record({
        parent: fc.nat(),
        rankLevel: fc.constantFrom(...rankLevels),
        geoThreshold: uniform(0.0001, 0.5),
        leafOrder: fc.nat(),
        rowOrder: fc.nat(),
      }),
      { minLength: 1, maxLength: 60 },
    ),
    // How deep the tree gets: every taxon picks its parent among the last few
    reach: fc.integer({ min: 1, max: 60 }),
    thresholds: fc.constantFrom('all', 'none', 'some'),
    shuffled: fc.boolean(),
  })
  .map(({ taxa, reach, thresholds, shuffled }) => {
    const rows = taxa.map((taxon, index) => {
      // One more choice than there are candidates stands for Life
      const candidates = Math.min(index, reach);
      const pick = taxon.parent % (candidates + 1);
      return {
        ...taxon,
        id: index + 1,
        parent: pick === candidates ? undefined : index - pick,
        name: `Taxon ${index + 1}`,
      };
    });
    const parents = new Set(rows.map((row) => row.parent));
    const leaves = rows.filter((row) => !parents.has(row.id));
    leaves
      .sort((a, b) => a.leafOrder - b.leafOrder || a.id - b.id)
      .forEach((leaf, leafId) => {
        leaf.leafId = leafId;
      });
    rows.forEach((row) => {
      const hasThreshold =
        row.leafId !== undefined &&
        (thresholds === 'all' ||
          (thresholds === 'some' && row.leafOrder % 2 === 0));
      if (!hasThreshold) {
        delete row.geoThreshold;
      }
    });
    if (shuffled) {
      rows.sort((a, b) => a.rowOrder - b.rowOrder || a.id - b.id);
    }
    return {
      rows,
      // By leaf id, undefined for a leaf without one
      leafThresholds: leaves.map((leaf) => leaf.geoThreshold),
    };
  });

const normalized = (values) => {
  const sum = values.reduce((total, value) => total + value, 0);
  return sum > 0 ? values.map((value) => value / sum) : values;
};

/**
 * Scores for a model with one leaf per entry of leafThresholds: vision scores
 * that add up to 1 with a few high ones, geo scores of which some are exactly 0
 * and some just below or above the geo threshold of their leaf, and combined
 * scores that are their normalized product, as in the app.
 */
const scoresArbitrary = (leafThresholds) => {
  const numLeaves = leafThresholds.length;
  const perLeaf = (arbitrary) =>
    fc.array(arbitrary, { minLength: numLeaves, maxLength: numLeaves });
  return fc
    .record({
      mode: fc.constantFrom('best', 'best', 'ancestor', 'nearby'),
      vision: perLeaf(uniform(0, 1)),
      geo: perLeaf(
        fc.oneof(
          { weight: 4, arbitrary: uniform(0, 1) },
          fc.constant(0),
          // A fraction of the geo threshold instead. Not the threshold itself,
          // see the inputs that are left out, further down.
          fc.constantFrom(-0.999, -1.001),
        ),
      ),
      sharpness: fc.integer({ min: 1, max: 12 }),
      hasGeo: fc.boolean(),
      // A custom cutoff as a fraction of the top score
      cutoff: fc.option(uniform(0, 0.9), { nil: undefined, freq: 4 }),
    })
    .map(({ mode, vision, geo, sharpness, hasGeo, cutoff }) => {
      const visionScores = normalized(
        vision.map((value) => value ** sharpness),
      ).map(Math.fround);
      if (visionScores.every((value) => value === 0)) {
        visionScores[0] = 1;
      }
      const geoScores = geo.map((value, leafId) =>
        Math.fround(
          value < 0 ? (leafThresholds[leafId] ?? 0.5) * -value : value ** 4,
        ),
      );
      if (mode === 'nearby') {
        return { mode, geo: geoScores };
      }
      if (!hasGeo) {
        return withCutoff(
          { mode, combined: visionScores, vision: visionScores },
          cutoff,
        );
      }
      let combined = normalized(
        visionScores.map((value, index) => value * geoScores[index]),
      ).map(Math.fround);
      if (combined.every((value) => value === 0)) {
        combined = visionScores;
      }
      return withCutoff(
        { mode, combined, vision: visionScores, geo: geoScores },
        cutoff,
      );
    });
};

function withCutoff(testCase, fraction) {
  return fraction === undefined
    ? testCase
    : { ...testCase, cutoff: Math.max(...testCase.combined) * fraction };
}

// ---------------------------------------------------------------------------
// Comparison

// Where the platforms are known to differ. Each of these hides one difference
// from the comparison. Remove it when the platforms agree.
const knownDifferences = {
  // iOS returns a geo score of exactly 0 as null. Android returns 0.
  geoScore: (androidPrediction) =>
    androidPrediction.geo_score === 0
      ? { ...androidPrediction, geo_score: null }
      : androidPrediction,
  // In the common ancestor mode iOS returns an empty object for Life.
  // Android returns Life with its scores.
  life: (prediction) =>
    prediction.taxon_id !== undefined && prediction.taxon_id !== LIFE,
  // With a cutoff of 0, taxa with a score of 0 are kept. In the common
  // ancestor mode iOS then also returns those below a taxon without a score,
  // Android does not.
  withoutScore: (prediction) => prediction.score !== 0,
  // Android also returns the name of the rank, which is not compared.
};

// Inputs on which the platforms are known to differ and which the generators
// above leave out. Generate them when the platforms agree.
//
// - A geo score that is the 32 bit float closest to its geo threshold. iOS
//   compares both as floats and expects the taxon nearby. Android compares
//   with the threshold as a double, and does not when the float is below it.
// - No leaf with a combined score at or above the cutoff: all scores 0, or a
//   custom cutoff above the top score. Android throws a NullPointerException.
//   iOS returns Life and the first taxon of every level with a score of 0.

const tolerance = 1e-5;
const close = (a, b) =>
  Object.is(a, b) ||
  (typeof a === 'number' &&
    typeof b === 'number' &&
    Math.abs(a - b) <= tolerance * Math.max(Math.abs(a), Math.abs(b), 1e-3));

const floatKeys = ['score', 'vision_score', 'geo_score', 'geo_threshold'];
const exactKeys = ['taxon_id', 'rank_level', 'leaf_id', 'name', 'ancestor_ids'];

const show = (value) =>
  typeof value === 'number' ? String(value) : JSON.stringify(value);

function predictionDifference(android, ios) {
  const keys = [...floatKeys, ...exactKeys];
  const key = keys.find((candidate) =>
    floatKeys.includes(candidate)
      ? !close(android[candidate], ios[candidate])
      : JSON.stringify(android[candidate]) !== JSON.stringify(ios[candidate]),
  );
  return key === undefined
    ? undefined
    : `${key} of taxon ${android.taxon_id}: ${show(android[key])} on Android, ` +
        `${show(ios[key])} on iOS`;
}

const byTaxonId = (a, b) => a.taxon_id - b.taxon_id;

/**
 * The first difference between the results of the two platforms for a case, or
 * undefined.
 */
function difference(testCase, android, ios) {
  let androidPredictions = android.predictions.map(knownDifferences.geoScore);
  let iosPredictions = ios.predictions;
  if (testCase.mode === 'ancestor') {
    // The common ancestor predictions come in no particular order
    const compared = (predictions) =>
      predictions
        .filter(knownDifferences.life)
        .filter(knownDifferences.withoutScore)
        .sort(byTaxonId);
    androidPredictions = compared(androidPredictions);
    iosPredictions = compared(iosPredictions);
  }
  if (!close(android.top, ios.top)) {
    return `top score: ${android.top} on Android, ${ios.top} on iOS`;
  }
  if (androidPredictions.length !== iosPredictions.length) {
    return `${androidPredictions.length} predictions on Android, ${iosPredictions.length} on iOS`;
  }
  return androidPredictions
    .map((prediction, index) =>
      predictionDifference(prediction, iosPredictions[index]),
    )
    .find((found) => found !== undefined);
}

// ---------------------------------------------------------------------------

const describeOnMac = process.platform === 'darwin' ? describe : describe.skip;

describeOnMac('native taxonomy on Android and iOS', () => {
  let dir;
  let runAndroid;
  let runIos;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taxonomy-platforms-'));
    runAndroid = buildAndroidTaxonomy(path.join(dir, 'android'));
    runIos = buildIosTaxonomy(path.join(dir, 'ios'));
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  // Writes the cases of every taxonomy, runs both platforms and fails with
  // the smallest case that differs
  function compare(inputs) {
    const pairs = inputs.map(({ taxonomyPath, cases }, index) => {
      const casesPath = path.join(dir, `cases-${index}.txt`);
      writeCases(casesPath, cases);
      return [taxonomyPath, casesPath];
    });
    const android = runAndroid(pairs);
    const ios = runIos(pairs);

    const differences = inputs.flatMap(({ taxonomyPath, cases }, index) =>
      cases.flatMap((testCase, caseIndex) => {
        const found = difference(
          testCase,
          android[index][caseIndex],
          ios[index][caseIndex],
        );
        return found === undefined
          ? []
          : [{ found, taxonomyPath, testCase, size: cases[0].size }];
      }),
    );
    if (differences.length > 0) {
      const smallest = differences.reduce((a, b) => (b.size < a.size ? b : a));
      const { size, ...testCase } = smallest.testCase;
      const taxonomy =
        size > 100
          ? smallest.taxonomyPath
          : `\n${fs.readFileSync(smallest.taxonomyPath, 'utf8')}`;
      throw new Error(
        `${differences.length} cases differ (TAXONOMY_SEED=${seed}). ` +
          `The one with the smallest taxonomy: ${smallest.found}\n` +
          `case: ${JSON.stringify(testCase)}\ntaxonomy: ${taxonomy}`,
      );
    }
  }

  it('return the same predictions for generated taxonomies', async () => {
    const samples = await fc.sample(
      taxonomyArbitrary.chain((taxonomy) =>
        fc
          .array(scoresArbitrary(taxonomy.leafThresholds), {
            minLength: 10,
            maxLength: 10,
          })
          .map((cases) => ({ taxonomy, cases })),
      ),
      { seed, numRuns: Number(process.env.TAXONOMY_RUNS ?? 200) },
    );
    const inputs = samples.map(({ taxonomy, cases }, index) => {
      const taxonomyPath = path.join(dir, `taxonomy-${index}.csv`);
      writeTaxonomy(taxonomyPath, taxonomy.rows);
      return {
        taxonomyPath,
        cases: cases.map((testCase) => ({
          ...testCase,
          size: taxonomy.rows.length,
        })),
      };
    });
    compare(inputs);
  });

  it('return the same predictions for the taxonomy of the example model', async () => {
    if (exampleTaxonomyPath === undefined) {
      if (process.env.TAXONOMY_EXAMPLE_REQUIRED) {
        throw new Error(
          'No taxonomy.csv in the example app. Run yarn add-example-model.',
        );
      }
      console.warn(
        'Skipped: no taxonomy.csv in the example app. Run yarn add-example-model.',
      );
      return;
    }
    // The example taxonomy has no geo thresholds
    const leafThresholds = fs
      .readFileSync(exampleTaxonomyPath, 'utf8')
      .split('\n')
      .slice(1)
      .filter((line) => line.split(',')[3])
      .map(() => undefined);
    const samples = await fc.sample(scoresArbitrary(leafThresholds), {
      seed,
      numRuns: 20,
    });
    const cases = samples.map((testCase) => ({
      ...testCase,
      size: leafThresholds.length,
    }));
    compare([{ taxonomyPath: exampleTaxonomyPath, cases }]);
  });
});
