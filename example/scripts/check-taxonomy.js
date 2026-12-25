// Checks what the library does not notice in the taxonomy file of a full model.
// The library rejects a file with a broken tree or leaf classes itself.
const fs = require('node:fs/promises');
const observations = require('../__tests__/observations.json');
const places = require('../__tests__/places.json');

// Without a threshold the library expects a species everywhere. 2.20 and 2.30
// have two such species each, more point to a mistake in making the file.
const MAX_WITHOUT_THRESHOLD = 10;

/** Throws an error that lists every problem. */
module.exports = async function checkTaxonomy(file, { hasGeomodel }) {
  const csv = await fs.readFile(file, 'utf8');
  const [header, ...lines] = csv
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/);
  const columns = header.split(',');
  const leaves = new Map();
  for (const line of lines) {
    const values = line.split(',');
    const taxon = Object.fromEntries(columns.map((c, i) => [c, values[i]]));
    if (taxon.leaf_class_id) {
      leaves.set(Number(taxon.taxon_id), taxon);
    }
  }
  console.log(`The taxonomy has ${leaves.size} leaf taxa.`);

  const problems = [];
  const species = hasGeomodel
    ? [...observations, ...places.flatMap((place) => place.species)]
    : observations;
  for (const { taxonId, name } of species) {
    if (!leaves.has(taxonId)) {
      problems.push(`${name} (${taxonId}) is not a leaf taxon`);
    } else if (leaves.get(taxonId).name !== name) {
      problems.push(`${taxonId} is ${leaves.get(taxonId).name}, not ${name}`);
    }
  }

  if (hasGeomodel) {
    const names = [...leaves.values()]
      .filter((taxon) => !taxon.geo_threshold)
      .map((taxon) => taxon.name);
    if (names.length > MAX_WITHOUT_THRESHOLD) {
      problems.push(
        `${names.length} leaf taxa have no geo_threshold. Was the file made with scripts/createTaxonomy.js?`,
      );
    } else if (names.length > 0) {
      console.log(`Without a geo_threshold: ${names.join(', ')}`);
    }
  }

  if (problems.length > 0) {
    throw new Error(`Problems in ${file}:\n  ${problems.join('\n  ')}`);
  }
};
