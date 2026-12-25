import {
  commonAncestorFromAggregatedScores,
  commonAncestorFromPredictions,
  limitLeafPredictionsThatIncludeHumans,
  scalePrediction,
} from '../index';
import type { Prediction } from '../index';

const HUMAN_TAXON_ID = 43584;

function prediction(overrides: Partial<Prediction>): Prediction {
  return {
    name: 'Test taxon',
    rank_level: 10,
    score: 0.5,
    combined_score: 0.5,
    vision_score: 0.5,
    geo_score: null,
    taxon_id: 1,
    ancestor_ids: [],
    ...overrides,
  };
}

describe('scalePrediction', () => {
  it('scales score fields to 0–100', () => {
    const scaled = scalePrediction(
      prediction({
        score: 0.42,
        vision_score: 0.35,
        geo_score: 0.2,
        geo_threshold: 0.15,
      }),
    );

    expect(scaled.score).toBe(42);
    expect(scaled.combined_score).toBe(42);
    expect(scaled.vision_score).toBe(35);
    expect(scaled.geo_score).toBe(20);
    expect(scaled.geo_threshold).toBe(15);
  });

  it('leaves null geo_score unchanged', () => {
    const scaled = scalePrediction(prediction({ geo_score: null }));

    expect(scaled.geo_score).toBeNull();
  });
});

describe('limitLeafPredictionsThatIncludeHumans', () => {
  it('returns an empty array unchanged', () => {
    expect(limitLeafPredictionsThatIncludeHumans([])).toEqual([]);
  });

  it('returns a single prediction unchanged', () => {
    const only = [prediction({ taxon_id: 123 })];

    expect(limitLeafPredictionsThatIncludeHumans(only)).toBe(only);
  });

  it('returns all predictions when humans are absent', () => {
    const predictions = [
      prediction({ taxon_id: 1, score: 0.9 }),
      prediction({ taxon_id: 2, score: 0.1 }),
    ];

    expect(limitLeafPredictionsThatIncludeHumans(predictions)).toEqual(
      predictions,
    );
  });

  it('returns only humans when they lead with a wide margin', () => {
    const human = prediction({ taxon_id: HUMAN_TAXON_ID, score: 0.9 });
    const other = prediction({ taxon_id: 2, score: 0.5 });

    expect(limitLeafPredictionsThatIncludeHumans([human, other])).toEqual([
      human,
    ]);
  });

  it('returns an empty array when humans lead but the margin is too small', () => {
    const human = prediction({ taxon_id: HUMAN_TAXON_ID, score: 0.6 });
    const other = prediction({ taxon_id: 2, score: 0.5 });

    expect(limitLeafPredictionsThatIncludeHumans([human, other])).toEqual([]);
  });

  it('returns an empty array when humans lead by exactly the margin', () => {
    const human = prediction({ taxon_id: HUMAN_TAXON_ID, score: 0.75 });
    const other = prediction({ taxon_id: 2, score: 0.5 });

    expect(limitLeafPredictionsThatIncludeHumans([human, other])).toEqual([]);
  });

  it('returns an empty array when humans are not the top prediction', () => {
    const other = prediction({ taxon_id: 2, score: 0.9 });
    const human = prediction({ taxon_id: HUMAN_TAXON_ID, score: 0.5 });

    expect(limitLeafPredictionsThatIncludeHumans([other, human])).toEqual([]);
  });
});

describe('commonAncestorFromPredictions', () => {
  const genus = prediction({ taxon_id: 20, rank_level: 20, score: 0.9 });
  const family = prediction({ taxon_id: 30, rank_level: 30, score: 0.9 });
  // 99 is an ancestor that is not among the predictions
  const leafA = prediction({
    taxon_id: 1,
    leaf_id: 0,
    score: 0.6,
    ancestor_ids: [99, 30, 20],
  });
  const leafB = prediction({
    taxon_id: 2,
    leaf_id: 1,
    score: 0.3,
    ancestor_ids: [99, 30, 20],
  });
  const all = [family, genus, leafA, leafB];

  it('returns the lowest ancestor above the score threshold', () => {
    expect(
      commonAncestorFromPredictions(all, [leafA, leafB], undefined),
    ).toEqual({ ...genus, score: 1 });
  });

  it('re-aggregates ancestor scores from the leaves above the cutoff', () => {
    const otherGenus = prediction({ taxon_id: 21, rank_level: 20, score: 0.3 });
    const leafC = prediction({
      taxon_id: 3,
      leaf_id: 2,
      score: 0.3,
      ancestor_ids: [99, 30, 21],
    });
    expect(
      commonAncestorFromPredictions(
        [...all, otherGenus, leafC],
        [leafA, leafC],
        undefined,
      ),
    ).toEqual({ ...family, score: 1 });
  });

  it('counts a leaf with exactly 1 % of the highest score', () => {
    const top = { ...leafA, score: 1 };
    const atCutoff = { ...leafB, score: 0.01, ancestor_ids: [30] };

    expect(
      commonAncestorFromPredictions(all, [top, atCutoff], undefined),
    ).toEqual({ ...genus, score: 1 / 1.01 });
  });

  it('returns undefined without leaves', () => {
    expect(commonAncestorFromPredictions(all, [], undefined)).toBeUndefined();
  });
});

describe('commonAncestorFromAggregatedScores', () => {
  it('returns no taxon with exactly the score threshold', () => {
    const genus = prediction({ rank_level: 20, score: 0.78 });

    expect(
      commonAncestorFromAggregatedScores([genus], undefined),
    ).toBeUndefined();
  });

  it('returns a superfamily, but nothing above it', () => {
    const superfamily = prediction({ rank_level: 33, score: 0.9 });
    const zoosubsection = prediction({ rank_level: 33.5, score: 0.9 });

    expect(commonAncestorFromAggregatedScores([superfamily], undefined)).toBe(
      superfamily,
    );
    expect(
      commonAncestorFromAggregatedScores([zoosubsection], undefined),
    ).toBeUndefined();
  });

  it('expects a taxon nearby with a geo score of exactly its threshold', () => {
    const genus = prediction({ rank_level: 20, score: 0.9 });
    const nearbyFamily = prediction({
      rank_level: 30,
      score: 0.9,
      geo_score: 0.25,
      geo_threshold: 0.25,
    });

    expect(
      commonAncestorFromAggregatedScores([genus, nearbyFamily], undefined),
    ).toBe(nearbyFamily);
  });

  it.each([
    { geo_score: 0.5, geo_threshold: 0 },
    { geo_score: 0, geo_threshold: 0 },
  ])(
    'expects a taxon nearby with a geo score of $geo_score and a threshold of $geo_threshold',
    (geo) => {
      const farGenus = prediction({
        rank_level: 20,
        score: 0.9,
        geo_score: 0.1,
        geo_threshold: 0.2,
      });
      const nearbyFamily = prediction({ rank_level: 30, score: 0.9, ...geo });

      expect(
        commonAncestorFromAggregatedScores([farGenus, nearbyFamily], undefined),
      ).toBe(nearbyFamily);
    },
  );
});
