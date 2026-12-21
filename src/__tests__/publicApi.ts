import * as InatVision from '../index';
import type {
  CameraLogEvent,
  COMMON_ANCESTOR_RANK_TYPE,
  Location,
  GeomodelOptions,
  InatVisionModel,
  InatVisionModelState,
  MODE,
  ModelOptions,
  ModelVersion,
  NativePrediction,
  Options,
  OptionsForImage,
  OptionsForLocation,
  Prediction,
  RANK,
  RANK_LEVEL,
  Result,
  ResultForImage,
  ResultForLocation,
} from '../index';
import type { LocationLookup } from '../lookUpLocation';

// Pins the public API of the package. The runtime part is checked by jest, the
// type part by `yarn typecheck`. Change this file only in a commit that is
// meant to change the public API.

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Expect<T extends true> = T;

type FrameOptions = NonNullable<Parameters<InatVisionModel['predict']>[1]>;
type ImageOptions = Parameters<typeof InatVision.getPredictionsForImage>[0];
type LocationOptions = Parameters<
  typeof InatVision.getPredictionsForLocation
>[0];

type BaseOptionKeys =
  | 'version'
  | 'modelPath'
  | 'taxonomyPath'
  | 'confidenceThreshold'
  | 'cropRatio'
  | 'useGeomodel'
  | 'location'
  | 'geomodelPath';

export type PublicApiTypeChecks = [
  // Types
  Expect<Equal<CameraLogEvent, { log: string }>>,
  Expect<
    Equal<
      Required<Location>,
      { latitude: number; longitude: number; elevation: number }
    >
  >,
  Expect<Equal<Pick<Location, 'latitude' | 'longitude'>, LatLng>>,
  Expect<
    Equal<
      keyof Prediction,
      | 'name'
      | 'rank_level'
      | 'score'
      | 'combined_score'
      | 'vision_score'
      | 'geo_score'
      | 'geo_threshold'
      | 'taxon_id'
      | 'ancestor_ids'
      | 'rank'
      | 'leaf_id'
    >
  >,
  Expect<Equal<Prediction['geo_score'], number | null>>,
  Expect<Equal<Omit<Prediction, 'combined_score'>, NativePrediction>>,
  Expect<Equal<Prediction['ancestor_ids'], number[]>>,
  Expect<
    Equal<
      keyof Result,
      | 'options'
      | 'predictions'
      | 'timestamp'
      | 'timeElapsed'
      | 'topLeafCombinedScore'
    >
  >,
  Expect<Equal<Result['options'], FrameOptions>>,
  Expect<Equal<Result['predictions'], Prediction[]>>,
  Expect<
    Equal<
      keyof ResultForImage,
      | 'options'
      | 'predictions'
      | 'timeElapsed'
      | 'topLeafCombinedScore'
      | 'commonAncestor'
    >
  >,
  Expect<Equal<ResultForImage['options'], ImageOptions>>,
  Expect<Equal<ResultForImage['commonAncestor'], Prediction | undefined>>,
  Expect<Equal<Prediction['rank'], RANK | undefined>>,
  Expect<Equal<Prediction['rank_level'], RANK_LEVEL>>,
  Expect<Equal<'species' | 'genus', Extract<RANK, 'species' | 'genus'>>>,
  Expect<Equal<10 | 20, Extract<RANK_LEVEL, 10 | 20>>>,
  Expect<
    Equal<keyof ResultForLocation, 'options' | 'predictions' | 'timeElapsed'>
  >,
  Expect<Equal<ResultForLocation['options'], OptionsForLocation>>,
  Expect<Equal<ResultForLocation['predictions'], NativePrediction[]>>,
  // Options
  Expect<Equal<FrameOptions, Options>>,
  Expect<Equal<ImageOptions, OptionsForImage>>,
  Expect<Equal<LocationOptions, OptionsForLocation>>,
  Expect<
    Equal<
      keyof FrameOptions,
      | 'confidenceThreshold'
      | 'cropRatio'
      | 'useGeomodel'
      | 'location'
      | 'numStoredResults'
      | 'taxonomyRollupCutoff'
      | 'filterByTaxonId'
      | 'negativeFilter'
    >
  >,
  Expect<
    Equal<
      Required<ModelOptions>,
      {
        version: ModelVersion;
        modelPath: string;
        taxonomyPath: string;
        geomodelPath: string;
      }
    >
  >,
  Expect<
    Equal<
      Pick<ModelOptions, 'version' | 'modelPath' | 'taxonomyPath'>,
      { version: ModelVersion; modelPath: string; taxonomyPath: string }
    >
  >,
  Expect<
    Equal<
      keyof ImageOptions,
      BaseOptionKeys | 'uri' | 'mode' | 'commonAncestorRankType'
    >
  >,
  Expect<Equal<ModelVersion, '2.30' | 'small_2'>>,
  Expect<Equal<ImageOptions['version'], ModelVersion>>,
  // useGeomodel: true requires location and geomodelPath
  Expect<
    Equal<
      Extract<GeomodelOptions, { useGeomodel: true }>,
      { useGeomodel: true; location: Location; geomodelPath: string }
    >
  >,
  Expect<
    Equal<
      Exclude<GeomodelOptions, { useGeomodel: true }>,
      { useGeomodel?: false; location?: Location; geomodelPath?: string }
    >
  >,
  // On a frame, useGeomodel: true requires a location
  Expect<
    Equal<Extract<FrameOptions, { useGeomodel: true }>['location'], Location>
  >,
  Expect<Equal<ImageOptions extends GeomodelOptions ? true : false, true>>,
  Expect<Equal<FrameOptions['useGeomodel'], boolean | undefined>>,
  Expect<Equal<FrameOptions['location'], Location | undefined>>,
  Expect<Equal<ImageOptions['mode'], MODE | undefined>>,
  Expect<
    Equal<
      ImageOptions['commonAncestorRankType'],
      COMMON_ANCESTOR_RANK_TYPE | undefined
    >
  >,
  Expect<
    Equal<
      LocationOptions,
      { taxonomyPath: string; geomodelPath: string; location: Location }
    >
  >,
  // Functions
  Expect<
    Equal<
      typeof InatVision.addLogListener,
      (callback: (event: CameraLogEvent) => void) => void
    >
  >,
  Expect<Equal<typeof InatVision.removeLogListener, () => void>>,
  Expect<
    Equal<
      typeof InatVision.createInatVisionModel,
      (options: ModelOptions) => Promise<InatVisionModel>
    >
  >,
  Expect<
    Equal<
      typeof InatVision.useInatVisionModel,
      (options: ModelOptions) => InatVisionModelState
    >
  >,
  Expect<
    Equal<
      InatVisionModelState,
      | { state: 'loading'; model: undefined; error: undefined }
      | { state: 'ready'; model: InatVisionModel; error: undefined }
      | { state: 'error'; model: undefined; error: Error }
    >
  >,
  Expect<
    Equal<
      keyof InatVisionModel,
      'options' | 'predict' | 'resetStoredResults' | 'dispose'
    >
  >,
  Expect<Equal<InatVisionModel['options'], ModelOptions>>,
  Expect<Equal<InatVisionModel['resetStoredResults'], () => void>>,
  Expect<Equal<InatVisionModel['dispose'], () => void>>,
  Expect<
    Equal<
      typeof InatVision.getCellLocation,
      (location: Location) => LocationLookup
    >
  >,
  Expect<Equal<ReturnType<InatVisionModel['predict']>, Result>>,
  Expect<
    Equal<
      ReturnType<typeof InatVision.getPredictionsForImage>,
      Promise<ResultForImage>
    >
  >,
  Expect<
    Equal<
      ReturnType<typeof InatVision.getPredictionsForLocation>,
      Promise<ResultForLocation>
    >
  >,
  Expect<
    Equal<
      typeof InatVision.scalePrediction,
      (p: NativePrediction) => Prediction
    >
  >,
  // These helpers return the kind of prediction they are given
  Expect<
    Equal<
      typeof InatVision.limitLeafPredictionsThatIncludeHumans,
      <T extends NativePrediction>(predictions: T[]) => T[]
    >
  >,
  Expect<
    Equal<
      typeof InatVision.commonAncestorFromPredictions,
      <T extends NativePrediction>(
        predictions: T[],
        top15Leaves: T[],
        commonAncestorRankType: COMMON_ANCESTOR_RANK_TYPE | undefined,
      ) => T | undefined
    >
  >,
  Expect<
    Equal<
      typeof InatVision.commonAncestorFromAggregatedScores,
      <T extends NativePrediction>(
        predictions: T[],
        commonAncestorRankType: COMMON_ANCESTOR_RANK_TYPE | undefined,
      ) => T | undefined
    >
  >,
  // Calls that passed scaled predictions keep their result types
  Expect<
    Equal<
      ReturnType<
        typeof InatVision.limitLeafPredictionsThatIncludeHumans<Prediction>
      >,
      Prediction[]
    >
  >,
  Expect<
    Equal<
      ReturnType<typeof InatVision.commonAncestorFromPredictions<Prediction>>,
      Prediction | undefined
    >
  >,
];

type LatLng = { latitude: number; longitude: number };

describe('public API', () => {
  it('exports exactly these runtime values', () => {
    expect(Object.keys(InatVision).sort()).toEqual([
      'COMMON_ANCESTOR_RANK_TYPE',
      'MODE',
      'addLogListener',
      'commonAncestorFromAggregatedScores',
      'commonAncestorFromPredictions',
      'createInatVisionModel',
      'getCellLocation',
      'getPredictionsForImage',
      'getPredictionsForLocation',
      'limitLeafPredictionsThatIncludeHumans',
      'removeLogListener',
      'scalePrediction',
      'useInatVisionModel',
    ]);
  });

  it('keeps the enum values', () => {
    expect(InatVision.MODE).toEqual({
      BEST_BRANCH: 'BEST_BRANCH',
      COMMON_ANCESTOR: 'COMMON_ANCESTOR',
    });
    expect(InatVision.COMMON_ANCESTOR_RANK_TYPE).toEqual({
      MAJOR: 'major',
      UNRESTRICTED: 'unrestricted',
    });
  });
});
