# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Types of changes

### Added

for new features.

### Changed

for changes in existing functionality.

### Deprecated

for soon-to-be removed features.

### Removed

for now removed features.

### Fixed

for any bug fixes.

### Security

in case of vulnerabilities.

## [Unreleased] - YYYY-MM-DD

### Added

- `createInatVisionModel` and the `useInatVisionModel` hook load the model files once and return an `InatVisionModel`. Its `dispose()` releases them
- `topLeafCombinedScore` on results of frame and image predictions
- Exported the types `Options`, `OptionsForImage`, `OptionsForLocation`, `RANK` and `RANK_LEVEL`
- `NativePrediction` type for predictions with unscaled scores. `scalePrediction`, `limitLeafPredictionsThatIncludeHumans`, `commonAncestorFromPredictions` and `commonAncestorFromAggregatedScores` accept it

### Changed

- Updated example app and dev dependencies to React Native 0.87.1
- Updated the example app and dev dependencies to react-native-worklets 0.13.4
- Android: the library is compiled for Java 17 instead of 1.8
- Android: apps that do not set their own versions build the library with compile SDK 37 and Kotlin 2.2.0
- Android: the library does not apply the Kotlin Gradle plugin when AGP 9 has already registered its built-in Kotlin
- The `exports` entry that points at `src/` uses the condition `vision-camera-plugin-inatvision-source` instead of `source`
- Breaking: frames are predicted with `model.predict(frame, options)` instead of `inatVision(frame, options)`. `modelPath`, `taxonomyPath` and `geomodelPath` are options of the model, no longer of every frame. See MIGRATION.md
- Breaking: `addLogListener(callback)` returns a subscription, and `subscription.remove()` replaces `removeLogListener()`. Adding a second listener no longer removes the first
- Breaking: images are predicted with `model.predictImage(options)` instead of `getPredictionsForImage(options)`, without `version`, `modelPath`, `taxonomyPath` and `geomodelPath` in the options. Invalid options reject the promise instead of throwing. On Android the model files are no longer loaded for every image. See MIGRATION.md
- Breaking: locations are predicted with `model.predictLocation({ location })` instead of `getPredictionsForLocation(options)`. The model has to be created with a `geomodelPath`. An invalid location rejects the promise instead of throwing, and `options` of the result holds only the `location`. The model files are no longer loaded on every call. See MIGRATION.md
- Predictions have the same shape on Android and iOS. `rank` is the name of the `rank_level` on every prediction: iOS left it out for images and locations. `geo_score` is `null` only when no geomodel was used: iOS returned a geo score of exactly 0 as `null`
- Breaking: stored frame results belong to a model. `model.resetStoredResults()` replaces `resetStoredResults()`
- Breaking: on a frame, `useGeomodel: true` throws for a `location` without a finite `elevation` and for a model created without a `geomodelPath`. iOS used an elevation of 0 before, Android crashed
- Android: a frame is converted from YUV to RGB directly, and only the center square that is predicted on. Before, the whole frame was compressed to a JPEG and decoded again, which took about five times as long and added compression artifacts. Scores of frames can differ slightly from earlier versions
- Android: a model with a geomodel reads the taxonomy file once instead of twice. The second copy of the taxonomy of 2.30 took tens of megabytes of memory
- Android: `cropRatio` and `negativeFilter` apply to the frame they are passed with. Leaving them out used the value of the previous frame before
- Breaking (types only): `useGeomodel: true` requires `location` in the option types (`GeomodelOptions`). It was already required at runtime
- Breaking (types only): predicting a location resolves with the new `ResultForLocation` type instead of `Result`. It never had a `timestamp`, and its predictions are `NativePrediction`s without `combined_score` whose `geo_score` is a fraction of 1. The values returned are unchanged

### Fixed

- The same error messages on Android and iOS: `Failed to load the vision model at <path>`, `Failed to load the taxonomy at <path>`, `Failed to load the geomodel at <path>` and `Could not read the image at <uri>`. Android reported a failed model as `Android version is too old - needs to be at least 6.0`
- iOS: a taxonomy file that is missing, unreadable or without taxa rejects the creation of the model. It stopped the app in debug builds and was ignored in release builds
- A malformed taxonomy file rejects the creation of the model, for example with a taxon without a `taxon_id`, a parent that is not in the file, the id of Life (48460) or leaf ids that are not 0 to the number of leaves. Predicting with it stopped the app on iOS and returned no predictions on Android
- iOS: a frame or an image returns no predictions when every taxon has a score of 0, as on Android. It returned Life and other taxa with a score of 0
- iOS: an image the vision model cannot read rejects instead of resolving without predictions, and a frame it cannot read throws
- A frame throws, and an image or a location rejects, when the model files do not work together. Before, Android returned no predictions for frames and images:
  - `Could not predict with the geomodel` when the geomodel fails, for example because the file is another kind of model. iOS predicted frames and images without it, and locations without a `geo_score`. It could stop the app on Android
  - `Could not combine the vision and geomodel scores: <reason>` when, for example, the two models have a different number of taxa. It stopped the app on iOS in debug builds
  - `The vision model does not have a score for every taxon of the taxonomy`, or `The geomodel …`, when the taxonomy is newer than the model. It stopped the app on iOS
  - `The taxonomy does not have a taxon for every score of the vision model`, or `… of the geomodel`, when the taxonomy is older than the model. iOS predicted with wrong scores
- Android: a frame or an image the vision model fails on throws or rejects as on iOS, instead of returning no predictions
- A `cropRatio` of 0 throws, or rejects for an image. It and ratios of less than a pixel failed with a bitmap error on Android
- A frame is no longer answered with the result of an earlier frame that had another `filterByTaxonId` or `negativeFilter`. It could have taxa the filter excludes
- `filterByTaxonId` throws for a string that is not a taxon id. Android filtered by taxon 0
- Android: with a `filterByTaxonId` that leaves only taxa with low scores, all scores of the frame could be off by the same factor. Life now scores 100%, and the other taxa have their share of what is left. Without a filter, scores on both platforms can change slightly, because they are divided by the sum of the scores that are left instead of by 1 minus the excluded scores
- Android: `predictLocation` returns a taxon with a geo score of exactly its `geo_threshold`, as on iOS. Rounding could leave it out
- Using a model after `dispose()` throws `This model has been disposed.`, or rejects with it for an image or a location
- iOS: with `useCommonAncestor`, the native predictions contained an empty object instead of Life. Life is now a candidate as on Android, so with `commonAncestorRankType` `MAJOR` or `UNRESTRICTED` it can be returned as the common ancestor
- `model.predict` throws for a `numStoredResults` that is not a non-negative integer. A negative number made the frame processor loop forever, and `NaN` or `Infinity` made it store every frame
- `cropRatio` throws for `NaN` and for values that are not numbers, such as `'0.5'`. These passed validation and reached the native side
- A `location` with a latitude outside -90 to 90 or a longitude outside -180 to 180 throws. Such coordinates were silently wrapped around the globe, and infinite ones failed with an H3 error
- `getCellLocation` throws for such a `location` too. It returned a valid location somewhere else, which `model.predict` then accepted
- `model.predict` returns the best of the stored frames after their age penalty. With several older frames it could return one that a frame before it beat
- `model.resetStoredResults()` while a frame is predicted no longer has the results from before the reset come back
- `commonAncestor`: a taxon with a `geo_threshold` of 0 is expected nearby, as in `predictLocation`. It counted as a taxon without a threshold

### Removed

- Breaking: the `confidenceThreshold` option of frames and images. Only taxa of the best branch that score above 70 are returned, the previous default for images. Frames returned every taxon of the best branch by default. See MIGRATION.md
- Breaking: the `taxonomyRollupCutoff` option of frames. The cutoff is always the top combined score * 0.001, as it was by default
- Breaking: the `version` option. It was only compared with a list of versions and never with the model file. See MIGRATION.md
- Support for cv models 1.0, 2.3, 2.4, 2.13 and 2.20
- 32-bit x86 Android (emulators) from the default `reactNativeArchitectures` of the library and the example app. Only old emulators use it

## [8.0.0] - 2026-12-15

### Changed

- Updated example app and dev dependencies to React Native 0.85.3
- Updated to VisionCamera 5.2.5, Nitro 0.37.2 and NitroImage 0.15.2
- Breaking: iOS now reads the same `taxonomy.csv` file as Android, `taxonomyPath` must point to the .csv file instead of `taxonomy.json` on iOS

## [7.0.0] - 2026-09-06

### Added

- Nitro hybrid frame processor for Vision Camera 5
- `getCellLocation` helper for geomodel use with the frame processor

### Changed

- Breaking: Migrated to Vision Camera 5 (`useFrameOutput` instead of `useFrameProcessor`)
- Breaking: Replaced `react-native-worklets-core` with `react-native-worklets`
- Breaking: Added `react-native-nitro-modules` peer dependency for the frame processor path
- Breaking: Node.js >= 22.11.0 required

### Removed

- Vision Camera 4 frame processor plugin registration
- `react-native-worklets-core` peer dependency

## [6.0.0] - 2026-07-08

### Changed

- Breaking: Changed to use LiteRT instead of tensorflow-lite on Android. Set version with `litertVersion` property instead of `tensorflowVersion`.
- Updated peer dependencies to latest versions.
- Fixed: Model being put into memory twice in one session on iOS

## [5.3.0] - 2025-08-29

### Changed

- Updated react-native-vision-camera dependency to >= v4.1.0 this includes native handling of camera orientation

### Removed

- patchedOrientationAndroid property
- Custom INatVisionError class

## [5.2.0] - 2025-03-09

### Removed

- Two properties (`iconic_class_id` and `spatial_class_id`) from `Prediction` and taxonomy file

## [5.1.0] - 2025-03-09

### Added

- Support for cv model 2.20

## [5.0.0] - 2025-02-28

### Added

- Common ancestor calculation for predictions from image file
- iOS now also returns ancestor_ids for predictions

### Changed

- Breaking: Prediction scores are now in range of 0-100
- Prediction from image file now uses top score * 0.001 as threshold for filtering before aggregating scores up the taxonomic tree
