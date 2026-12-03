import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  modelPath,
  modelVersion,
  taxonomyPath,
} from '../src/modelFiles';
import { stageFixture } from './fixture';

// Taxon the CV model (small_2) predicts for fixtures/fixture.jpg on both
// platforms: 58991, Portulaca oleracea. Update it when the model changes.
const EXPECTED_TAXON_ID = 58991;

const confidenceThreshold = 70;

describe('getPredictionsForImage', () => {
  let fixtureUri: string;

  beforeAll(async () => {
    await ensureModelFiles();
    fixtureUri = await stageFixture();
  });

  it('returns top KPCOFGS predictions above the threshold in BEST_BRANCH mode', async () => {
    const result = await InatVision.getPredictionsForImage({
      uri: fixtureUri,
      version: modelVersion,
      modelPath,
      taxonomyPath,
      mode: InatVision.MODE.BEST_BRANCH,
      confidenceThreshold,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
    for (const prediction of result.predictions) {
      expect(prediction.rank_level % 10).toBe(0);
      expect(prediction.score).toBeGreaterThan(confidenceThreshold);
    }
  });

  it('returns at most 10 leaf predictions in COMMON_ANCESTOR mode', async () => {
    const result = await InatVision.getPredictionsForImage({
      uri: fixtureUri,
      version: modelVersion,
      modelPath,
      taxonomyPath,
      mode: InatVision.MODE.COMMON_ANCESTOR,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
    expect(result.predictions.length).toBeLessThanOrEqual(10);
    for (const prediction of result.predictions) {
      expect(prediction.leaf_id).toBeDefined();
    }
  });

  it('only returns a common ancestor between genus and superfamily with a score of at least 78', async (context) => {
    const result = await InatVision.getPredictionsForImage({
      uri: fixtureUri,
      version: modelVersion,
      modelPath,
      taxonomyPath,
      mode: InatVision.MODE.COMMON_ANCESTOR,
    });
    const commonAncestor = result.commonAncestor;
    if (commonAncestor === undefined) {
      return context.skip(
        'commonAncestor: none above the threshold for this fixture',
      );
    }

    expect(commonAncestor.rank_level).toBeGreaterThanOrEqual(20);
    expect(commonAncestor.rank_level).toBeLessThanOrEqual(33);
    expect(commonAncestor.score).toBeGreaterThanOrEqual(78);
  });

  it('predicts the expected taxon for the fixture', async () => {
    const result = await InatVision.getPredictionsForImage({
      uri: fixtureUri,
      version: modelVersion,
      modelPath,
      taxonomyPath,
      mode: InatVision.MODE.COMMON_ANCESTOR,
    });
    const topLeaf = result.predictions[0];
    console.log(
      `Top leaf prediction for fixture: ${topLeaf?.taxon_id} (${topLeaf?.name})`,
    );
    expect(topLeaf?.taxon_id).toBe(EXPECTED_TAXON_ID);
  });

  it('rejects when the image does not exist', async () => {
    await expect(
      InatVision.getPredictionsForImage({
        uri: 'file:///does/not/exist.jpg',
        version: modelVersion,
        modelPath,
        taxonomyPath,
      }),
    ).rejects.toThrow();
  });
});
