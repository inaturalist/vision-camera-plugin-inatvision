import {
  CachesDirectoryPath,
  readFile,
  unlink,
  writeFile,
} from '@dr.pogodin/react-native-fs';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  modelPath,
  modelVersion,
  taxonomyPath,
  testLocationAmerica,
  testLocationEurope,
} from '../src/modelFiles';
import { stageFixture } from './fixture';

const topTaxonIds = (result: InatVision.ResultForLocation, count: number) =>
  [...result.predictions]
    .sort((a, b) => (b.geo_score ?? 0) - (a.geo_score ?? 0))
    .slice(0, count)
    .map((prediction) => prediction.taxon_id);

describe('predictLocation', () => {
  let model: InatVision.InatVisionModel;

  beforeAll(async () => {
    await ensureModelFiles();
    model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });
  });

  afterAll(() => {
    model.dispose();
  });

  it('returns geo scored predictions for a location', async () => {
    const result = await model.predictLocation({
      location: testLocationEurope,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
    for (const prediction of result.predictions) {
      expect(Number.isFinite(prediction.geo_score)).toBe(true);
      expect(prediction.rank).toBe('species');
    }
  });

  it('returns the cell location it predicted for', async () => {
    const result = await model.predictLocation({
      location: testLocationEurope,
    });

    expect(result.options.location).toEqual(
      InatVision.getCellLocation(testLocationEurope),
    );
  });

  it('returns different top taxa for different continents', async () => {
    const europe = await model.predictLocation({
      location: testLocationEurope,
    });
    const america = await model.predictLocation({
      location: testLocationAmerica,
    });

    expect(topTaxonIds(europe, 20)).not.toEqual(topTaxonIds(america, 20));
  });

  it('rejects for an invalid location', async () => {
    await expect(
      model.predictLocation({
        location: { latitude: Number.NaN, longitude: 0 },
      }),
    ).rejects.toThrow('location must have latitude and longitude set.');
  });

  it('rejects for a model without a geomodel', async () => {
    const withoutGeomodel = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
    });

    await expect(
      withoutGeomodel.predictLocation({ location: testLocationEurope }),
    ).rejects.toThrow(
      'predictLocation needs a model that was created with a geomodelPath.',
    );
    withoutGeomodel.dispose();
  });
});

describe('a geomodel that fails', () => {
  const message = 'Could not predict with the geomodel';
  let model: InatVision.InatVisionModel;

  beforeAll(async () => {
    await ensureModelFiles();
    model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      // Loads, but takes an image instead of a location
      geomodelPath: modelPath,
    });
  });

  afterAll(() => {
    model.dispose();
  });

  it('rejects for a location', async () => {
    await expect(
      model.predictLocation({ location: testLocationEurope }),
    ).rejects.toThrow(message);
  });

  it('rejects for an image with useGeomodel', async () => {
    const uri = await stageFixture();

    await expect(
      model.predictImage({
        uri,
        useGeomodel: true,
        location: testLocationEurope,
      }),
    ).rejects.toThrow(message);
  });

  it('does not matter for an image without useGeomodel', async () => {
    const uri = await stageFixture();
    const { predictions } = await model.predictImage({ uri });

    expect(predictions.length).toBeGreaterThan(0);
  });
});

/**
 * Writes the taxonomy with other leaves: rows of the CSV file, by column name.
 */
async function writeTaxonomy(
  path: string,
  changeLeaves: (leaves: Record<string, string>[]) => Record<string, string>[],
): Promise<void> {
  const csv = (await readFile(taxonomyPath, 'utf8')).trimEnd();
  const [header, ...lines] = csv.split(/\r?\n/);
  const columns = header!.split(',');
  const rows = lines.map((line) => {
    const fields = line.split(',');
    return Object.fromEntries(
      columns.map((column, index) => [column, fields[index]!]),
    );
  });
  const taxa = [
    ...rows.filter((row) => row.leaf_class_id === ''),
    ...changeLeaves(rows.filter((row) => row.leaf_class_id !== '')),
  ];
  await writeFile(
    path,
    `${[header, ...taxa.map((row) => columns.map((column) => row[column]).join(','))].join('\n')}\n`,
    'utf8',
  );
}

const mismatches: {
  name: string;
  changeLeaves: Parameters<typeof writeTaxonomy>[1];
  message: (model: string) => string;
}[] = [
  {
    name: 'a taxonomy with a taxon the models do not know',
    changeLeaves: (leaves) => [
      ...leaves,
      {
        ...leaves[0]!,
        taxon_id: '999999999',
        leaf_class_id: String(leaves.length),
      },
    ],
    message: (model) =>
      `The ${model} does not have a score for every taxon of the taxonomy`,
  },
  {
    name: 'a taxonomy without a taxon the models know',
    changeLeaves: (leaves) => {
      // One with a sibling, so its parent still has children
      const removed = leaves.find((leaf) =>
        leaves.some(
          (other) =>
            other !== leaf && other.parent_taxon_id === leaf.parent_taxon_id,
        ),
      )!;
      // The last leaf takes its place, so the leaf ids have no gap
      return leaves
        .filter((leaf) => leaf !== removed)
        .map((leaf) =>
          leaf.leaf_class_id === String(leaves.length - 1)
            ? { ...leaf, leaf_class_id: removed.leaf_class_id! }
            : leaf,
        );
    },
    message: (model) =>
      `The taxonomy does not have a taxon for every score of the ${model}`,
  },
];
for (const { name, changeLeaves, message } of mismatches) {
  describe(name, () => {
    const otherTaxonomyPath = `${CachesDirectoryPath}/harness-other-taxonomy.csv`;
    let model: InatVision.InatVisionModel;

    beforeAll(async () => {
      await ensureModelFiles();
      await writeTaxonomy(otherTaxonomyPath, changeLeaves);
      model = await InatVision.createInatVisionModel({
        version: modelVersion,
        modelPath,
        taxonomyPath: otherTaxonomyPath,
        geomodelPath,
      });
    });

    afterAll(async () => {
      model.dispose();
      await unlink(otherTaxonomyPath);
    });

    it('rejects for a location', async () => {
      await expect(
        model.predictLocation({ location: testLocationEurope }),
      ).rejects.toThrow(message('geomodel'));
    });

    it('rejects for an image', async () => {
      const uri = await stageFixture();

      await expect(model.predictImage({ uri })).rejects.toThrow(
        message('vision model'),
      );
    });
  });
}
