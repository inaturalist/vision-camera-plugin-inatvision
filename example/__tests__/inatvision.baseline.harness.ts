import { Platform } from 'react-native';
import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  modelPath,
  modelVersion,
  taxonomyPath,
  testLocationEurope,
} from '../src/modelFiles';
import { stageFixture } from './fixture';

// Exact scores for fixtures/fixture.jpg and testLocationEurope, per
// platform: Android runs the TF Lite models with LiteRT 1.4.1, iOS the
// CoreML models. On Android the vision model scores also depend on the CPU
// architecture (about 0.3 points between arm64 and x86_64, with near-tied
// taxa swapping places), so Android has one baseline per architecture: arm64
// recorded on a local arm64 emulator, x86_64 on the CI emulator. The
// geomodel scores are the same on both.
//
// The other tests only check taxa and loose bounds; these catch a runtime or
// input change that shifts the scores. Update the values only for an
// intended model or input change: every run logs the current values as JSON.

// Allowed absolute difference of a score, to absorb floating point
// differences between devices and OS versions on the same architecture.
// Image scores are percentages (0-100), predictLocation geo scores
// are 0-1.
const TOLERANCE = 0.01;
const LOCATION_TOLERANCE = 0.0001;

// How many predictions of each list to compare.
const TOP_COUNT = 5;

type ScoreSnapshot = {
  taxon_id: number;
  score: number;
  vision_score: number;
  geo_score: number | null;
};

type ImageBaseline = {
  topLeafCombinedScore: number;
  commonAncestorTopLeaves: ScoreSnapshot[];
  bestBranch: ScoreSnapshot[];
};

type PlatformBaseline = {
  image: { withoutGeomodel: ImageBaseline; withGeomodel: ImageBaseline };
  location: { taxon_id: number; geo_score: number }[];
};

const ANDROID_ARM64_BASELINE: PlatformBaseline = {
  image: {
    withoutGeomodel: {
      topLeafCombinedScore: 94.3928,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 49348,
          score: 0.2511,
          vision_score: 0.2511,
          geo_score: null,
        },
        {
          taxon_id: 52681,
          score: 0.1652,
          vision_score: 0.1652,
          geo_score: null,
        },
        {
          taxon_id: 48987,
          score: 0.1634,
          vision_score: 0.1634,
          geo_score: null,
        },
        {
          taxon_id: 52471,
          score: 0.1269,
          vision_score: 0.1269,
          geo_score: null,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: null,
        },
        {
          taxon_id: 1,
          score: 99.6068,
          vision_score: 99.6068,
          geo_score: null,
        },
        {
          taxon_id: 2,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 3,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 6888,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 6912,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 6922,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
        {
          taxon_id: 6930,
          score: 99.1922,
          vision_score: 99.1922,
          geo_score: null,
        },
      ],
    },
    withGeomodel: {
      topLeafCombinedScore: 96.6963,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 52471,
          score: 0.1555,
          vision_score: 0.1271,
          geo_score: 13.2793,
        },
        {
          taxon_id: 51610,
          score: 0.1435,
          vision_score: 0.0635,
          geo_score: 24.5125,
        },
        {
          taxon_id: 52681,
          score: 0.1256,
          vision_score: 0.1654,
          geo_score: 8.2432,
        },
        {
          taxon_id: 76610,
          score: 0.1247,
          vision_score: 0.0862,
          geo_score: 15.6972,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: 24.5125,
        },
        {
          taxon_id: 1,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 2,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 3,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6888,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6912,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6922,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6930,
          score: 99.1196,
          vision_score: 99.3553,
          geo_score: 10.8279,
        },
      ],
    },
  },
  location: [
    {
      taxon_id: 950603,
      geo_score: 0.274783,
    },
    {
      taxon_id: 51884,
      geo_score: 0.267996,
    },
    {
      taxon_id: 207977,
      geo_score: 0.260313,
    },
    {
      taxon_id: 55757,
      geo_score: 0.251271,
    },
    {
      taxon_id: 52628,
      geo_score: 0.24906,
    },
  ],
};

const ANDROID_X86_64_BASELINE: PlatformBaseline = {
  image: {
    withoutGeomodel: {
      topLeafCombinedScore: 94.6833,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 49348,
          score: 0.2451,
          vision_score: 0.2451,
          geo_score: null,
        },
        {
          taxon_id: 48987,
          score: 0.1497,
          vision_score: 0.1497,
          geo_score: null,
        },
        {
          taxon_id: 52681,
          score: 0.1495,
          vision_score: 0.1495,
          geo_score: null,
        },
        {
          taxon_id: 52471,
          score: 0.1116,
          vision_score: 0.1116,
          geo_score: null,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: null,
        },
        {
          taxon_id: 1,
          score: 99.7389,
          vision_score: 99.7389,
          geo_score: null,
        },
        {
          taxon_id: 2,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 3,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 6888,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 6912,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 6922,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
        {
          taxon_id: 6930,
          score: 99.344,
          vision_score: 99.344,
          geo_score: null,
        },
      ],
    },
    withGeomodel: {
      topLeafCombinedScore: 96.8905,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 52471,
          score: 0.1368,
          vision_score: 0.1118,
          geo_score: 13.2793,
        },
        {
          taxon_id: 51610,
          score: 0.1299,
          vision_score: 0.0575,
          geo_score: 24.5125,
        },
        {
          taxon_id: 76610,
          score: 0.1175,
          vision_score: 0.0812,
          geo_score: 15.6972,
        },
        {
          taxon_id: 54227,
          score: 0.1173,
          vision_score: 0.0781,
          geo_score: 16.2935,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: 24.5125,
        },
        {
          taxon_id: 1,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 2,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 3,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6888,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6912,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6922,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
        {
          taxon_id: 6930,
          score: 99.2757,
          vision_score: 99.4575,
          geo_score: 10.8279,
        },
      ],
    },
  },
  location: [
    {
      taxon_id: 950603,
      geo_score: 0.274783,
    },
    {
      taxon_id: 51884,
      geo_score: 0.267996,
    },
    {
      taxon_id: 207977,
      geo_score: 0.260313,
    },
    {
      taxon_id: 55757,
      geo_score: 0.251271,
    },
    {
      taxon_id: 52628,
      geo_score: 0.24906,
    },
  ],
};

const IOS_BASELINE: PlatformBaseline = {
  image: {
    withoutGeomodel: {
      topLeafCombinedScore: 93.585,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 49348,
          score: 0.3211,
          vision_score: 0.3211,
          geo_score: null,
        },
        {
          taxon_id: 48987,
          score: 0.2153,
          vision_score: 0.2153,
          geo_score: null,
        },
        {
          taxon_id: 52681,
          score: 0.1633,
          vision_score: 0.1633,
          geo_score: null,
        },
        {
          taxon_id: 62741,
          score: 0.1068,
          vision_score: 0.1068,
          geo_score: null,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: null,
        },
        {
          taxon_id: 1,
          score: 99.629,
          vision_score: 99.629,
          geo_score: null,
        },
        {
          taxon_id: 2,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 3,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 6888,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 6912,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 6922,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
        {
          taxon_id: 6930,
          score: 99.0926,
          vision_score: 99.0926,
          geo_score: null,
        },
      ],
    },
    withGeomodel: {
      topLeafCombinedScore: 96.5513,
      commonAncestorTopLeaves: [
        {
          taxon_id: 6930,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 54227,
          score: 0.1432,
          vision_score: 0.0952,
          geo_score: 15.2845,
        },
        {
          taxon_id: 76610,
          score: 0.1365,
          vision_score: 0.1014,
          geo_score: 13.6816,
        },
        {
          taxon_id: 52681,
          score: 0.1301,
          vision_score: 0.1642,
          geo_score: 8.0557,
        },
      ],
      bestBranch: [
        {
          taxon_id: 48460,
          score: 100,
          vision_score: 100,
          geo_score: 15.2845,
        },
        {
          taxon_id: 1,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 2,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 3,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 6888,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 6912,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 6922,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
        {
          taxon_id: 6930,
          score: 99.5903,
          vision_score: 99.6391,
          geo_score: 10.1649,
        },
      ],
    },
  },
  location: [
    {
      taxon_id: 51884,
      geo_score: 0.24311,
    },
    {
      taxon_id: 207977,
      geo_score: 0.236776,
    },
    {
      taxon_id: 55757,
      geo_score: 0.235272,
    },
    {
      taxon_id: 51610,
      geo_score: 0.223374,
    },
    {
      taxon_id: 950603,
      geo_score: 0.222924,
    },
  ],
};

// Emulator fingerprints name the ABI, e.g. google/sdk_gphone64_x86_64/...;
// physical Android devices are arm64.
const isAndroidX86 =
  Platform.OS === 'android' && Platform.constants.Fingerprint.includes('x86');

const BASELINE =
  Platform.OS === 'ios'
    ? IOS_BASELINE
    : isAndroidX86
      ? ANDROID_X86_64_BASELINE
      : ANDROID_ARM64_BASELINE;

const snapshot = (prediction: InatVision.Prediction): ScoreSnapshot => ({
  taxon_id: prediction.taxon_id,
  score: prediction.score,
  vision_score: prediction.vision_score,
  geo_score: prediction.geo_score ?? null,
});

const expectScore = (
  actual: number | null | undefined,
  expected: number | null,
  tolerance = TOLERANCE,
) => {
  if (expected === null) {
    expect(actual ?? null).toBeNull();
    return;
  }
  expect(actual).toBeDefined();
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(
    tolerance,
  );
};

const expectSnapshots = (
  actual: ScoreSnapshot[],
  expected: ScoreSnapshot[],
) => {
  expect(actual.map((p) => p.taxon_id)).toEqual(
    expected.map((p) => p.taxon_id),
  );
  actual.forEach((prediction, index) => {
    const reference = expected[index]!;
    expectScore(prediction.score, reference.score);
    expectScore(prediction.vision_score, reference.vision_score);
    expectScore(prediction.geo_score, reference.geo_score);
  });
};

describe('baseline scores', () => {
  let fixtureUri: string;

  beforeAll(async () => {
    await ensureModelFiles();
    fixtureUri = await stageFixture();
  });

  for (const useGeomodel of [false, true]) {
    const key = useGeomodel ? 'withGeomodel' : 'withoutGeomodel';

    it(`getPredictionsForImage ${useGeomodel ? 'with' : 'without'} geomodel matches the baseline`, async () => {
      const geomodelOptions: InatVision.GeomodelOptions = useGeomodel
        ? { useGeomodel, geomodelPath, location: testLocationEurope }
        : {};
      const options: InatVision.OptionsForImage = {
        uri: fixtureUri,
        version: modelVersion,
        modelPath,
        taxonomyPath,
        ...geomodelOptions,
      };
      const commonAncestor = await InatVision.getPredictionsForImage({
        ...options,
        mode: InatVision.MODE.COMMON_ANCESTOR,
      });
      const bestBranch = await InatVision.getPredictionsForImage({
        ...options,
        mode: InatVision.MODE.BEST_BRANCH,
      });
      const actual: ImageBaseline = {
        topLeafCombinedScore: commonAncestor.topLeafCombinedScore as number,
        commonAncestorTopLeaves: commonAncestor.predictions
          .slice(0, TOP_COUNT)
          .map(snapshot),
        bestBranch: bestBranch.predictions.map(snapshot),
      };
      console.log(`Baseline image ${key}: ${JSON.stringify(actual)}`);

      const expected = BASELINE.image[key];
      expectScore(actual.topLeafCombinedScore, expected.topLeafCombinedScore);
      expectSnapshots(
        actual.commonAncestorTopLeaves,
        expected.commonAncestorTopLeaves,
      );
      expectSnapshots(actual.bestBranch, expected.bestBranch);
    });
  }

  it('predictLocation matches the baseline', async () => {
    const model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });
    const result = await model.predictLocation({
      location: testLocationEurope,
    });
    model.dispose();
    const actual = [...result.predictions]
      .sort((a, b) => (b.geo_score ?? 0) - (a.geo_score ?? 0))
      .slice(0, TOP_COUNT)
      .map((prediction) => ({
        taxon_id: prediction.taxon_id,
        geo_score: prediction.geo_score as number,
      }));
    console.log(`Baseline location: ${JSON.stringify(actual)}`);

    const expected = BASELINE.location;
    expect(actual.map((p) => p.taxon_id)).toEqual(
      expected.map((p) => p.taxon_id),
    );
    actual.forEach((prediction, index) => {
      expectScore(
        prediction.geo_score,
        expected[index]!.geo_score,
        LOCATION_TOLERANCE,
      );
    });
  });
});
