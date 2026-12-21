import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  buildAndroidTaxonomy,
  buildIosTaxonomy,
  writeCases,
  writeTaxonomy,
} from './helpers/taxonomyDrivers';

// Runs the native taxonomy code of each platform, compiled outside of the app,
// on a small hand-written taxonomy.

const LIFE = 48460;

// Animalia
// ├── Genus one
// │   ├── Species a   leaf 0, expected nearby from a geo score of 0.25
// │   └── Species b   leaf 1, expected nearby from a geo score of 0.5
// └── Genus two
//     └── Species c   leaf 2, no geo threshold
const taxonomy = [
  { id: 1, rankLevel: 70, name: 'Animalia' },
  { parent: 1, id: 2, rankLevel: 20, name: 'Genus one' },
  { parent: 1, id: 3, rankLevel: 20, name: 'Genus two' },
  {
    parent: 2,
    id: 10,
    rankLevel: 10,
    leafId: 0,
    geoThreshold: 0.25,
    name: 'Species a',
  },
  {
    parent: 2,
    id: 11,
    rankLevel: 10,
    leafId: 1,
    geoThreshold: 0.5,
    name: 'Species b',
  },
  { parent: 3, id: 12, rankLevel: 10, leafId: 2, name: 'Species c' },
];

// All scores are exact in binary, so the expected values are exact too
const scores = {
  combined: [0.5, 0.25, 0.25],
  vision: [0.25, 0.5, 0.25],
  geo: [0.5, 0.125, 0.75],
};
const cases = [
  { mode: 'best', ...scores },
  { mode: 'best', ...scores, geo: undefined },
  { mode: 'ancestor', ...scores },
  // Only Species a is at or above this cutoff
  { mode: 'best', ...scores, cutoff: 0.5 },
  { mode: 'nearby', geo: scores.geo },
];

const life = {
  taxon_id: LIFE,
  rank_level: 100,
  name: 'Life',
  ancestor_ids: [],
};
const animalia = {
  taxon_id: 1,
  rank_level: 70,
  name: 'Animalia',
  ancestor_ids: [LIFE],
};
const genusOne = {
  taxon_id: 2,
  rank_level: 20,
  name: 'Genus one',
  ancestor_ids: [LIFE, 1],
};
const genusTwo = {
  taxon_id: 3,
  rank_level: 20,
  name: 'Genus two',
  ancestor_ids: [LIFE, 1],
};
const speciesA = {
  taxon_id: 10,
  rank_level: 10,
  leaf_id: 0,
  name: 'Species a',
  ancestor_ids: [LIFE, 1, 2],
};
const speciesB = {
  taxon_id: 11,
  rank_level: 10,
  leaf_id: 1,
  name: 'Species b',
  ancestor_ids: [LIFE, 1, 2],
};
const speciesC = {
  taxon_id: 12,
  rank_level: 10,
  leaf_id: 2,
  name: 'Species c',
  ancestor_ids: [LIFE, 1, 3],
};

const scored = (node, score, vision_score, geo_score, geo_threshold) => ({
  ...node,
  score,
  vision_score,
  geo_score,
  ...(geo_threshold === undefined ? {} : { geo_threshold }),
});

// An ancestor has the sum of the combined and vision scores of its leaves, the
// highest of their geo scores and the lowest of their geo thresholds
const expected = [
  {
    top: 0.5,
    predictions: [
      scored(life, 1, 1, 0.75, 0.25),
      scored(animalia, 1, 1, 0.75, 0.25),
      scored(genusOne, 0.75, 0.75, 0.5, 0.25),
      scored(speciesA, 0.5, 0.25, 0.5, 0.25),
    ],
  },
  {
    top: 0.5,
    predictions: [
      scored(life, 1, 1, null, 0.25),
      scored(animalia, 1, 1, null, 0.25),
      scored(genusOne, 0.75, 0.75, null, 0.25),
      scored(speciesA, 0.5, 0.25, null, 0.25),
    ],
  },
  {
    top: 0.5,
    predictions: [
      scored(animalia, 1, 1, 0.75, 0.25),
      scored(genusOne, 0.75, 0.75, 0.5, 0.25),
      scored(genusTwo, 0.25, 0.25, 0.75),
      scored(speciesA, 0.5, 0.25, 0.5, 0.25),
      scored(speciesB, 0.25, 0.5, 0.125, 0.5),
      scored(speciesC, 0.25, 0.25, 0.75),
      scored(life, 1, 1, 0.75, 0.25),
    ],
  },
  {
    // The scores of the leaves below the cutoff are taken out of the total
    top: 0.5,
    predictions: [
      scored(life, 1, 1, 0.5, 0.25),
      scored(animalia, 1, 1, 0.5, 0.25),
      scored(genusOne, 1, 1, 0.5, 0.25),
      scored(speciesA, 1, 1, 0.5, 0.25),
    ],
  },
  {
    predictions: [
      scored(speciesA, 0, 0, 0.5, 0.25),
      scored(speciesC, 0, 0, 0.75),
    ],
  },
];

// A prediction without a taxon comes last
const byTaxonId = (a, b) => (a.taxon_id ?? Infinity) - (b.taxon_id ?? Infinity);
// The common ancestor predictions come in no particular order
const sorted = (results) =>
  results.map((result, index) =>
    cases[index].mode === 'ancestor'
      ? { ...result, predictions: [...result.predictions].sort(byTaxonId) }
      : result,
  );

const rankNames = {
  100: 'stateofmatter',
  70: 'kingdom',
  20: 'genus',
  10: 'species',
};

describe('native taxonomy', () => {
  let dir;
  let taxonomyPath;
  let casesPath;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taxonomy-'));
    taxonomyPath = path.join(dir, 'taxonomy.csv');
    casesPath = path.join(dir, 'cases.txt');
    writeTaxonomy(taxonomyPath, taxonomy);
    writeCases(casesPath, cases);
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('returns the expected predictions on Android', () => {
    const run = buildAndroidTaxonomy(path.join(dir, 'android'));

    // Android also names the rank
    const withRank = (result) => ({
      ...result,
      predictions: result.predictions.map((prediction) => ({
        ...prediction,
        rank: rankNames[prediction.rank_level],
      })),
    });
    expect(sorted(run([[taxonomyPath, casesPath]])[0])).toEqual(
      sorted(expected).map(withRank),
    );
  });

  (process.platform === 'darwin' ? it : it.skip)(
    'returns the expected predictions on iOS',
    () => {
      const run = buildIosTaxonomy(path.join(dir, 'ios'));

      // In the common ancestor mode iOS returns an empty object for Life,
      // because Life is not in its lookup of taxa by id
      const withoutLife = (result, index) =>
        cases[index].mode === 'ancestor'
          ? {
              ...result,
              predictions: result.predictions.map((prediction) =>
                prediction.taxon_id === LIFE ? {} : prediction,
              ),
            }
          : result;
      expect(sorted(run([[taxonomyPath, casesPath]])[0])).toEqual(
        sorted(expected.map(withoutLife)),
      );
    },
  );
});
