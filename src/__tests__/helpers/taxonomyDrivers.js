import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

// Builds and runs the native taxonomy code outside of the app, through the
// drivers in src/__tests__/native.
//
// A cases file has four lines per case:
//   case <id> <best|ancestor|nearby> <taxonomyRollupCutoff or -> <filter or ->
//   <combined scores, one per leaf, or ->
//   <vision scores or ->
//   <geo scores or ->
// The filter is a filterByTaxonId, after a ! with negativeFilter. Only Android
// has these options, the iOS driver ignores it.
// A driver takes pairs of a taxonomy file and a cases file. It prints
// "rejected" for a taxonomy that does not load, otherwise "taxonomy" and, per
// case, "case <id>", "top <top combined
// score>" (not for nearby), one "prediction" line of tab separated key=value
// pairs per prediction and "end".
//
// The functions that run a driver take a list of [taxonomy file, cases file]
// and return, per pair, one { top, predictions } per case, or null for a
// taxonomy that does not load.

const root = process.cwd();
const androidSources = path.join(
  root,
  'android/src/main/java/com/visioncameraplugininatvision',
);
const iosSources = path.join(root, 'ios/Classifier');
const nativeTests = path.join(root, 'src/__tests__/native');

/**
 * Compiles the Android taxonomy into dir and returns a function that runs it.
 */
export function buildAndroidTaxonomy(dir) {
  execFileSync(
    'javac',
    [
      '-nowarn',
      '-d',
      dir,
      path.join(androidSources, 'Node.java'),
      path.join(androidSources, 'Prediction.java'),
      path.join(androidSources, 'Taxonomy.java'),
      path.join(androidSources, 'TaxonomyException.java'),
      path.join(nativeTests, 'stubs/timber/log/Timber.java'),
      path.join(nativeTests, 'TaxonomyDriver.java'),
    ],
    { stdio: ['ignore', 'inherit', 'pipe'] },
  );
  return (pairs) =>
    parseOutput(
      execFileSync(
        'java',
        [
          '-cp',
          dir,
          'com.visioncameraplugininatvision.TaxonomyDriver',
          ...pairs.flat(),
        ],
        { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 },
      ),
    );
}

/**
 * Compiles the iOS taxonomy into dir and returns a function that runs it.
 * Needs CoreML, so it only works on macOS.
 */
export function buildIosTaxonomy(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const binary = path.join(dir, 'VCPTaxonomyDriver');
  execFileSync(
    'clang',
    [
      '-fmodules',
      '-fobjc-arc',
      '-framework',
      'Foundation',
      '-framework',
      'CoreML',
      '-framework',
      'Accelerate',
      '-I',
      iosSources,
      path.join(iosSources, 'VCPNode.m'),
      path.join(iosSources, 'VCPPrediction.m'),
      path.join(iosSources, 'VCPTaxonomy.m'),
      path.join(nativeTests, 'VCPTaxonomyDriver.m'),
      '-o',
      binary,
    ],
    { stdio: ['ignore', 'inherit', 'pipe'] },
  );
  return (pairs) =>
    parseOutput(
      execFileSync(binary, pairs.flat(), {
        encoding: 'utf8',
        maxBuffer: 1024 * 1024 * 1024,
      }),
    );
}

// Scores are 32 bit floats on both platforms. A float printed as a double
// reads back as the same float.
const formatScores = (scores) =>
  scores ? scores.map((score) => String(Math.fround(score))).join(' ') : '-';

export function writeTaxonomy(file, rows) {
  const header =
    'parent_taxon_id,taxon_id,rank_level,leaf_class_id,geo_threshold,name';
  const lines = rows.map((row) =>
    [
      row.parent ?? '',
      row.id,
      row.rankLevel,
      row.leafId ?? '',
      row.geoThreshold ?? '',
      row.name,
    ].join(','),
  );
  fs.writeFileSync(file, `${[header, ...lines].join('\n')}\n`);
}

export function writeCases(file, cases) {
  const lines = cases.flatMap((testCase, index) => [
    `case ${index} ${testCase.mode} ${testCase.cutoff ?? '-'} ${testCase.filter ?? '-'}`,
    formatScores(testCase.combined),
    formatScores(testCase.vision),
    formatScores(testCase.geo),
  ]);
  fs.writeFileSync(file, `${lines.join('\n')}\n`);
}

const numericKeys = [
  'taxon_id',
  'rank_level',
  'leaf_id',
  'score',
  'vision_score',
  'geo_score',
  'geo_threshold',
];

// Java prints Infinity and NaN, C prints inf and nan
const parseNumber = (value) => {
  const special = { 'inf': Infinity, '-inf': -Infinity, 'nan': NaN };
  return value in special ? special[value] : Number(value);
};

function parsePrediction(fields) {
  const prediction = {};
  fields.forEach((field) => {
    const separator = field.indexOf('=');
    const key = field.slice(0, separator);
    const value = field.slice(separator + 1);
    if (key === 'ancestor_ids') {
      prediction[key] = value === '' ? [] : value.split(',').map(Number);
    } else if (value === 'null') {
      prediction[key] = null;
    } else if (numericKeys.includes(key)) {
      prediction[key] = parseNumber(value);
    } else {
      prediction[key] = value;
    }
  });
  return prediction;
}

export function parseOutput(output) {
  const taxonomies = [];
  let results;
  let current;
  output.split('\n').forEach((line) => {
    const [kind, ...fields] = line.split('\t');
    if (kind === 'taxonomy') {
      results = [];
      taxonomies.push(results);
    } else if (kind === 'rejected') {
      taxonomies.push(null);
    } else if (kind === 'case') {
      current = { predictions: [] };
    } else if (kind === 'top') {
      current.top = parseNumber(fields[0]);
    } else if (kind === 'prediction') {
      current.predictions.push(parsePrediction(fields));
    } else if (kind === 'end') {
      results.push(current);
    }
  });
  return taxonomies;
}
