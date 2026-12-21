import { NativeModules } from 'react-native';

import { getPredictionsForImage, MODE } from '../index';
import type { OptionsForImage } from '../index';

const correctOptions: OptionsForImage = {
  uri: 'testUri',
  version: '2.30',
  modelPath: 'testModelPath',
  taxonomyPath: 'testTaxonomyPath',
  confidenceThreshold: 50,
  cropRatio: 0.8,
};

describe('getPredictionsForImage', () => {
  it('should not throw an error when options are valid', () => {
    const options = correctOptions;

    expect(() => getPredictionsForImage(options)).not.toThrowError();
  });
});

describe('common ancestor mode', () => {
  it('should not throw an error when options are valid', () => {
    const options = { ...correctOptions, mode: MODE.COMMON_ANCESTOR };

    expect(() => getPredictionsForImage(options)).not.toThrowError();
  });
});

describe('best branch mode', () => {
  it('should not throw an error when options are valid', () => {
    const options = { ...correctOptions, mode: MODE.BEST_BRANCH };

    expect(() => getPredictionsForImage(options)).not.toThrowError();
  });
});

describe('confidenceThreshold', () => {
  it('should throw an error when confidenceThreshold is not a number', () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: 'invalid',
    };

    // @ts-expect-error confidenceThreshold must be a number
    expect(() => getPredictionsForImage(options)).toThrowError(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });

  it('should throw an error when confidenceThreshold is less than 0', () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: -50,
    };

    expect(() => getPredictionsForImage(options)).toThrowError(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });

  it('should throw an error when confidenceThreshold is greater than 100', () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: 150,
    };

    expect(() => getPredictionsForImage(options)).toThrowError(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });
});

describe('cropRatio', () => {
  it('should throw an error when cropRatio is not a number', () => {
    const options = {
      ...correctOptions,
      cropRatio: 'invalid',
    };

    // @ts-expect-error cropRatio must be a number
    expect(() => getPredictionsForImage(options)).toThrowError(
      'cropRatio must be a number between 0 and 1.',
    );
  });

  it('should throw an error when cropRatio is less than 0', () => {
    const options = {
      ...correctOptions,
      cropRatio: -0.5,
    };

    expect(() => getPredictionsForImage(options)).toThrowError(
      'cropRatio must be a number between 0 and 1.',
    );
  });

  it('should throw an error when cropRatio is greater than 1', () => {
    const options = {
      ...correctOptions,
      cropRatio: 1.5,
    };

    expect(() => getPredictionsForImage(options)).toThrowError(
      'cropRatio must be a number between 0 and 1.',
    );
  });
});

describe('getPredictionsForImage result handling', () => {
  const baseOptions: OptionsForImage = {
    uri: 'testUri',
    version: '2.30',
    modelPath: 'testModelPath',
    taxonomyPath: 'testTaxonomyPath',
    confidenceThreshold: 0,
  };

  beforeEach(() => {
    NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockReset();
  });

  it('propagates native promise rejections', async () => {
    const nativeError = new Error('native failure');
    NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockRejectedValueOnce(
      nativeError,
    );

    await expect(getPredictionsForImage(baseOptions)).rejects.toThrow(
      'native failure',
    );
  });

  it('returns scaled best-branch predictions', async () => {
    NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockResolvedValueOnce(
      {
        predictions: [
          {
            rank_level: 10,
            score: 0.8,
            vision_score: 0.8,
            taxon_id: '1',
          },
        ],
      },
    );

    const result = await getPredictionsForImage(baseOptions);

    expect(result.predictions).toHaveLength(1);
    expect(result.predictions[0]?.score).toBe(80);
  });

  it('returns common-ancestor results in common ancestor mode', async () => {
    NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockResolvedValueOnce(
      {
        predictions: [
          {
            leaf_id: 1,
            rank_level: 10,
            score: 0.8,
            vision_score: 0.8,
            taxon_id: 101,
            ancestor_ids: [20],
          },
          {
            rank_level: 20,
            score: 0,
            vision_score: 0,
            taxon_id: 20,
            ancestor_ids: [],
          },
        ],
      },
    );

    const result = await getPredictionsForImage({
      ...baseOptions,
      mode: MODE.COMMON_ANCESTOR,
    });

    expect(result.predictions[0]?.score).toBe(80);
    expect(result.commonAncestor?.taxon_id).toBe(20);
  });

  it.each([MODE.BEST_BRANCH, MODE.COMMON_ANCESTOR])(
    'scales topLeafCombinedScore to 0–100 in %s mode',
    async (mode) => {
      NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockResolvedValueOnce(
        { predictions: [], topLeafCombinedScore: 0.5 },
      );

      const result = await getPredictionsForImage({ ...baseOptions, mode });

      expect(result.topLeafCombinedScore).toBe(50);
    },
  );

  it.each([MODE.BEST_BRANCH, MODE.COMMON_ANCESTOR])(
    'leaves topLeafCombinedScore undefined in %s mode when native returns none',
    async (mode) => {
      NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockResolvedValueOnce(
        { predictions: [] },
      );

      const result = await getPredictionsForImage({ ...baseOptions, mode });

      expect(result.topLeafCombinedScore).toBeUndefined();
    },
  );

  it('does not use the confidenceThreshold on topLeafCombinedScore', async () => {
    NativeModules.VisionCameraPluginInatVision.getPredictionsForImage.mockResolvedValueOnce(
      {
        predictions: [
          { rank_level: 10, score: 0.2, vision_score: 0.2, taxon_id: 1 },
        ],
        topLeafCombinedScore: 0.2,
      },
    );

    const result = await getPredictionsForImage({
      ...baseOptions,
      confidenceThreshold: 70,
    });

    expect(result.predictions).toHaveLength(0);
    expect(result.topLeafCombinedScore).toBe(20);
  });
});
