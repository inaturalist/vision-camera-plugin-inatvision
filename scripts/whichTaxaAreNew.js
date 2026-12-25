// Lists the taxa that were added and removed between two taxonomy files.
// Usage: node scripts/whichTaxaAreNew.js <old taxonomy.csv> <new taxonomy.csv>
// Writes newTaxa.json and removedTaxa.json to the current directory.
const fs = require('fs');
const csv = require('csv-parser');

const readTaxonomy = async (file) => {
  const entries = [];
  for await (const row of fs.createReadStream(file).pipe(csv())) {
    entries.push({
      ...row,
      parent_taxon_id: parseInt(row.parent_taxon_id, 10),
      taxon_id: parseInt(row.taxon_id, 10),
      rank_level: parseInt(row.rank_level, 10),
      leaf_class_id: parseInt(row.leaf_class_id, 10),
    });
  }
  console.log(`${file}: ${entries.length} taxa`);
  return entries;
};

const withoutTaxaOf = (entries, others) => {
  const otherIds = new Set(others.map((entry) => entry.taxon_id));
  return entries.filter((entry) => !otherIds.has(entry.taxon_id));
};

const main = async () => {
  const [oldFile, newFile] = process.argv.slice(2);
  if (!oldFile || !newFile) {
    throw new Error(
      'Usage: node scripts/whichTaxaAreNew.js <old taxonomy.csv> <new taxonomy.csv>',
    );
  }
  const oldTaxa = await readTaxonomy(oldFile);
  const newTaxa = await readTaxonomy(newFile);

  const added = withoutTaxaOf(newTaxa, oldTaxa);
  console.log('newTaxa', added.length);
  fs.writeFileSync('newTaxa.json', JSON.stringify(added, null, 2));

  const removed = withoutTaxaOf(oldTaxa, newTaxa);
  console.log('removedTaxa', removed.length);
  fs.writeFileSync('removedTaxa.json', JSON.stringify(removed, null, 2));

  // Combine all taxon_ids of removed species into a comma separated string
  const removedSpecies = removed.filter((entry) => entry.rank_level === 10);
  console.log('removedSpecies.length', removedSpecies.length);
  console.log(
    'removedTaxaIdsString',
    removedSpecies.map((entry) => entry.taxon_id).join(','),
  );
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
