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
const belowCutoff = { combined: [0.5, 2 ** -12, 2 ** -12] };
const cases = [
  { mode: 'best', ...scores },
  { mode: 'best', ...scores, geo: undefined },
  { mode: 'ancestor', ...scores },
  // Species b and c are below the cutoff, the top score * 0.001
  { mode: 'best', ...scores, ...belowCutoff },
  { mode: 'ancestor', ...scores, ...belowCutoff },
  { mode: 'nearby', geo: scores.geo },
  { mode: 'best', ...scores, combined: [0, 0, 0] },
  { mode: 'ancestor', ...scores, combined: [0, 0, 0] },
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
    // Species a is the only leaf above the cutoff, so it has the whole score,
    // although the combined scores do not add up to 1
    top: 0.5,
    predictions: [
      scored(life, 1, 1, 0.5, 0.25),
      scored(animalia, 1, 1, 0.5, 0.25),
      scored(genusOne, 1, 1, 0.5, 0.25),
      scored(speciesA, 1, 1, 0.5, 0.25),
    ],
  },
  {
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
  { top: 0, predictions: [] },
  { top: 0, predictions: [] },
];

// One taxonomy is used for many calls. Which leaves are above the cutoff changes
// the geo threshold of their ancestors, but only for the same call.
const weak = 2 ** -12;
const changingLeaves = [
  { combined: [0.5, 0.25, 0.25], vision: [0.25, 0.5, 0.25] },
  // Without species a, the lowest threshold is that of species b
  { combined: [weak, 0.75, 0.25], vision: [0.5, 0.25, 0.25] },
  // Species c has no threshold
  { combined: [weak, weak, 0.5], vision: [0.5, 0.25, 0.25] },
  { combined: [0.5, 0.25, 0.25], vision: [0.25, 0.5, 0.25] },
];
const allLeavesLeft = {
  best: [
    scored(life, 1, 1, 0.75, 0.25),
    scored(animalia, 1, 1, 0.75, 0.25),
    scored(genusOne, 0.75, 0.75, 0.5, 0.25),
    scored(speciesA, 0.5, 0.25, 0.5, 0.25),
  ],
  ancestor: [
    scored(animalia, 1, 1, 0.75, 0.25),
    scored(genusOne, 0.75, 0.75, 0.5, 0.25),
    scored(genusTwo, 0.25, 0.25, 0.75),
    scored(speciesA, 0.5, 0.25, 0.5, 0.25),
    scored(speciesB, 0.25, 0.5, 0.125, 0.5),
    scored(speciesC, 0.25, 0.25, 0.75),
    scored(life, 1, 1, 0.75, 0.25),
  ],
};
const withoutSpeciesA = {
  best: [
    scored(life, 1, 1, 0.75, 0.5),
    scored(animalia, 1, 1, 0.75, 0.5),
    scored(genusOne, 0.75, 0.5, 0.125, 0.5),
    scored(speciesB, 0.75, 0.5, 0.125, 0.5),
  ],
  ancestor: [
    scored(animalia, 1, 1, 0.75, 0.5),
    scored(genusOne, 0.75, 0.5, 0.125, 0.5),
    scored(genusTwo, 0.25, 0.5, 0.75),
    scored(speciesB, 0.75, 0.5, 0.125, 0.5),
    scored(speciesC, 0.25, 0.5, 0.75),
    scored(life, 1, 1, 0.75, 0.5),
  ],
};
const onlySpeciesC = {
  best: [
    scored(life, 1, 1, 0.75),
    scored(animalia, 1, 1, 0.75),
    scored(genusTwo, 1, 1, 0.75),
    scored(speciesC, 1, 1, 0.75),
  ],
  ancestor: [
    scored(animalia, 1, 1, 0.75),
    scored(genusTwo, 1, 1, 0.75),
    scored(speciesC, 1, 1, 0.75),
    scored(life, 1, 1, 0.75),
  ],
};
const expectedChanging = [
  { top: 0.5, leaves: allLeavesLeft },
  { top: 0.75, leaves: withoutSpeciesA },
  { top: 0.5, leaves: onlySpeciesC },
  { top: 0.5, leaves: allLeavesLeft },
];

// The filter options are Android only
const filterCases = [
  // No taxon of the taxonomy
  { mode: 'best', ...scores, filter: '999' },
  { mode: 'ancestor', ...scores, filter: '999' },
  // Everything but Animalia
  { mode: 'best', ...scores, filter: '!1' },
  { mode: 'best', ...scores, filter: '3' },
];
const expectedFiltered = [
  { top: 0.5, predictions: [] },
  { top: 0.5, predictions: [] },
  { top: 0.5, predictions: [] },
  {
    top: 0.5,
    predictions: [
      scored(life, 1, 1, 0.75),
      scored(animalia, 1, 1, 0.75),
      scored(genusTwo, 1, 1, 0.75),
      scored(speciesC, 1, 1, 0.75),
    ],
  },
];

// Two weak species in a genus of their own, next to many others that hold
// almost the whole score
const manyLeaves = () => {
  const numOthers = 60000;
  const rows = [
    { id: 1, rankLevel: 20, name: 'Weak genus' },
    { parent: 1, id: 2, rankLevel: 10, leafId: 0, name: 'Weak species a' },
    { parent: 1, id: 3, rankLevel: 10, leafId: 1, name: 'Weak species b' },
    { id: 4, rankLevel: 20, name: 'Other genus' },
  ];
  // Above the cutoff, the top score * 0.001
  const raw = [3 * 2 ** -20, 2 ** -20];
  for (let index = 0; index < numOthers; index++) {
    const leafId = index + 2;
    rows.push({
      parent: 4,
      id: 100000 + index,
      rankLevel: 10,
      leafId,
      name: `Other species ${index}`,
    });
    raw.push(index === 0 ? 2 ** -11 : (index % 7) / 7 / numOthers);
  }
  // Normalized with a sum in 32 bit floats, as the app combines the vision and
  // geomodel scores. They add up to 1 only roughly.
  const sum = raw.reduce((total, score) => Math.fround(total + score), 0);
  return { rows, scores: raw.map((score) => Math.fround(score / sum)) };
};

const withRow = (id, change) =>
  taxonomy.map((row) => (row.id === id ? { ...row, ...change } : row));

// Predicting with these crashed or gave wrong scores
const malformed = {
  'a leaf without a taxon id': withRow(12, { id: '' }),
  'a genus without a taxon id': withRow(3, { id: '' }),
  'a taxon id that is not a number': withRow(12, { id: 'x' }),
  'a taxon id that is too large': withRow(12, { id: '9999999999' }),
  'a taxon id that is there twice': withRow(12, { id: 11 }),
  // Every taxon hangs below the Life the native side adds
  'a leaf with the id of Life': withRow(12, { id: LIFE }),
  'a genus with the id of Life': withRow(3, { id: LIFE }),
  'no rank level': withRow(1, { rankLevel: '' }),
  'a rank level that is not a number': withRow(1, { rankLevel: 'kingdom' }),
  'a geo threshold that is not a number': withRow(10, { geoThreshold: 'x' }),
  'a negative leaf id': withRow(12, { leafId: -1 }),
  'a leaf id that is not a number': withRow(12, { leafId: 'x' }),
  'a leaf id beyond the number of leaves': withRow(12, { leafId: 3 }),
  'a leaf id that is there twice': withRow(12, { leafId: 1 }),
  'a species without a leaf id': withRow(12, { leafId: undefined }),
  'a leaf with children': withRow(3, { leafId: 3 }),
  'a parent that is not in the file': withRow(12, { parent: 4 }),
  'a parent that is not a number': withRow(12, { parent: 'x' }),
  'taxa that are their own ancestors': withRow(1, { parent: 2 }),
  'no leaves': [],
};

// A prediction without a taxon comes last
const byTaxonId = (a, b) => (a.taxon_id ?? Infinity) - (b.taxon_id ?? Infinity);
// The common ancestor predictions come in no particular order
const sorted = (results, testCases = cases) =>
  results.map((result, index) =>
    testCases[index].mode === 'ancestor'
      ? { ...result, predictions: [...result.predictions].sort(byTaxonId) }
      : result,
  );

const platforms = [
  { name: 'Android', build: buildAndroidTaxonomy, test: it },
  {
    name: 'iOS',
    build: buildIosTaxonomy,
    test: process.platform === 'darwin' ? it : it.skip,
  },
];

describe.each(platforms)('native taxonomy on $name', (platform) => {
  let dir;
  let taxonomyPath;
  let casesPath;
  let run;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taxonomy-'));
    taxonomyPath = path.join(dir, 'taxonomy.csv');
    casesPath = path.join(dir, 'cases.txt');
    writeTaxonomy(taxonomyPath, taxonomy);
    writeCases(casesPath, cases);
    if (platform.test === it) {
      run = platform.build(path.join(dir, 'build'));
    }
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  platform.test('returns the expected predictions', () => {
    expect(sorted(run([[taxonomyPath, casesPath]])[0])).toEqual(
      sorted(expected),
    );
  });

  ['best', 'ancestor'].forEach((mode) => {
    platform.test(
      `finds the geo thresholds of every call anew in the mode ${mode}`,
      () => {
        const file = path.join(dir, `changing-${mode}.txt`);
        const changingCases = [
          ...changingLeaves.map((leaves) => ({ mode, ...scores, ...leaves })),
          // Expected nearby from the thresholds in the file, as before
          { mode: 'nearby', geo: scores.geo },
        ];
        writeCases(file, changingCases);

        const results = run([[taxonomyPath, file]])[0];

        expect(sorted(results, changingCases)).toEqual(
          sorted(
            [
              ...expectedChanging.map(({ top, leaves }) => ({
                top,
                predictions: leaves[mode],
              })),
              {
                predictions: [
                  scored(speciesA, 0, 0, 0.5, 0.25),
                  scored(speciesC, 0, 0, 0.75),
                ],
              },
            ],
            changingCases,
          ),
        );
      },
    );
  });

  platform.test('returns a geo threshold of 0, unlike a missing one', () => {
    const file = path.join(dir, 'zero-threshold.csv');
    const zeroCases = path.join(dir, 'zero-threshold-cases.txt');
    writeTaxonomy(file, withRow(10, { geoThreshold: 0 }));
    writeCases(zeroCases, [
      { mode: 'best', ...scores },
      { mode: 'nearby', geo: [0, 0, 0] },
    ]);

    const [best, nearby] = run([[file, zeroCases]])[0];

    expect(best.predictions).toEqual([
      scored(life, 1, 1, 0.75, 0),
      scored(animalia, 1, 1, 0.75, 0),
      scored(genusOne, 0.75, 0.75, 0.5, 0),
      scored(speciesA, 0.5, 0.25, 0.5, 0),
    ]);
    expect(nearby.predictions).toEqual([
      scored(speciesA, 0, 0, 0, 0),
      scored(speciesC, 0, 0, 0),
    ]);
  });

  // The scores are 32 bit floats, and the one closest to 0.7 is below it
  platform.test(
    'expects a taxon nearby with a geo score of exactly its threshold',
    () => {
      const file = path.join(dir, 'threshold.csv');
      const thresholdCases = path.join(dir, 'threshold-cases.txt');
      writeTaxonomy(file, withRow(11, { geoThreshold: 0.7 }));
      writeCases(thresholdCases, [{ mode: 'nearby', geo: [0, 0.7, 0] }]);

      const [{ predictions }] = run([[file, thresholdCases]])[0];

      // Species c has no threshold
      expect(predictions.map(({ name }) => name)).toEqual([
        'Species b',
        'Species c',
      ]);
    },
  );

  platform.test('does not load a malformed taxonomy', () => {
    const names = Object.keys(malformed);
    const files = names.map((name, index) => {
      const file = path.join(dir, `malformed-${index}.csv`);
      writeTaxonomy(file, malformed[name]);
      return file;
    });

    const results = run(files.map((file) => [file, casesPath]));

    expect(names.filter((_, index) => results[index] !== null)).toEqual([]);
    expect(results).toHaveLength(names.length);
  });

  if (platform.name === 'Android') {
    it('returns no predictions when the filter leaves no taxon', () => {
      const file = path.join(dir, 'filter-cases.txt');
      writeCases(file, filterCases);

      expect(run([[taxonomyPath, file]])[0]).toEqual(expectedFiltered);
    });

    it('gives the whole score to the taxa the filter leaves, however low they score', () => {
      const { rows, scores: leafScores } = manyLeaves();
      const manyLeavesPath = path.join(dir, 'many-leaves.csv');
      const file = path.join(dir, 'many-leaves-cases.txt');
      writeTaxonomy(manyLeavesPath, rows);
      writeCases(file, [
        {
          mode: 'best',
          combined: leafScores,
          vision: leafScores,
          filter: '1',
        },
      ]);

      const [{ predictions }] = run([[manyLeavesPath, file]])[0];

      expect(predictions.map(({ name }) => name)).toEqual([
        'Life',
        'Weak genus',
        'Weak species a',
      ]);
      [1, 1, 0.75].forEach((share, index) => {
        expect(predictions[index].score).toBeCloseTo(share, 6);
        expect(predictions[index].vision_score).toBeCloseTo(share, 6);
      });
    });
  }
});
