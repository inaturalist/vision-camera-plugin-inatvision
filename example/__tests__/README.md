# On-device tests

These tests run inside the example app on a simulator or emulator, with the real native code and the real example models. They use [react-native-harness](https://www.react-native-harness.dev), a Jest-compatible runner that talks to the app through Metro.

[CONTRIBUTING.md](../../CONTRIBUTING.md#on-device-tests) explains how to build the app and run the tests, and which environment variables select the device. What does not need the native code or a model file belongs in the unit tests in [`src/__tests__`](../../src/__tests__), which are much faster.

## Suites

| File                                                                         | Covers                                                                                                                           |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [inatvision.model.harness.ts](inatvision.model.harness.ts)                   | `createInatVisionModel`: loading the model files, the error messages for missing, broken and malformed files, `dispose()`        |
| [inatvision.image.harness.ts](inatvision.image.harness.ts)                   | `predictImage`: both modes with and without the geomodel, `cropRatio`, the kinds of `uri`, images that cannot be read            |
| [inatvision.geomodel.harness.ts](inatvision.geomodel.harness.ts)             | `predictLocation`, a geomodel that fails, and a taxonomy that does not belong to the models                                      |
| [inatvision.camera.android.harness.ts](inatvision.camera.android.harness.ts) | `predict` in a frame processor on a real camera session. Android only: the iOS Simulator has no camera                           |
| [inatvision.log.harness.ts](inatvision.log.harness.ts)                       | `addLogListener`, which only gets log lines on Android                                                                           |
| [inatvision.baseline.harness.ts](inatvision.baseline.harness.ts)             | The exact scores for one image and one location, see below                                                                       |
| [inatvision.observations.harness.ts](inatvision.observations.harness.ts)     | `predictImage` on photos of iNaturalist observations and `predictLocation` at known places, only with its own command, see below |

The frame processor is therefore not tested on iOS. Try changes to it on an iPhone.

[fixture.ts](fixture.ts) copies [fixtures/fixture.jpg](fixtures/fixture.jpg) onto the device and has the taxon the models predict for it. The camera suite sees the same picture, but only if the emulator was started with it as its back camera.

## The baseline

The other suites check taxa and loose bounds. They still pass when a change to the image preprocessing, the runtime or a model shifts the scores a little. The baseline suite compares the scores with recorded values, so it fails for such a change.

- There is one baseline for iOS and two for Android, because the scores of the vision model depend on the CPU: `arm64` for local emulators on a Mac with Apple silicon and for phones, `x86_64` for the emulator in CI.
- **A failure is a finding, not an outdated snapshot.** Find out what shifted the scores first. Only record new values for a change that is meant to change them, such as another model or fixture, and say so in the pull request.
- Every run logs the current values in lines that start with `Baseline`. Those for `x86_64` come from the log of the CI job.
- For a refactoring of the native code, compare these lines with a run on main. They should be identical, which is stricter than the tolerance of the test.

## The observations

The observations suite checks that `predictImage` identifies the first photo of the observations in [observations.json](observations.json) to species. The photos are not in git, so the suite is not part of `test:harness:ios` and `test:harness:android`. Its own command downloads the photos, runs the suite, and deletes them again:

```sh
yarn example test:observations:ios
yarn example test:observations:android
```

The example model only knows about 500 species and identifies two of the photos, the others are skipped. This suite does not run in CI, which only has the example model. Its purpose is to check a new full model.

The two commands can run at the same time if one of them gets another Metro port, for example `HARNESS_METRO_PORT=8082`.

## Checking a new model

Do this on both platforms before an app ships a new full model. The model files are not public, and stay outside of this repository.

1. Build and install the example app, see [CONTRIBUTING.md](../../CONTRIBUTING.md#on-device-tests). It does not have to be rebuilt for another model. For Android, start the emulator.
2. Run the observations suite with the files of the new model. The paths have to be absolute:

   ```sh
   yarn example test:observations:ios --model /path/to/model.mlmodel --taxonomy /path/to/taxonomy.csv --geomodel /path/to/geomodel.mlmodel
   yarn example test:observations:android --model /path/to/model.tflite --taxonomy /path/to/taxonomy.csv --geomodel /path/to/geomodel.tflite
   ```

   Without `--geomodel`, only the vision model is tested. The command
   - checks the taxonomy file: it has to know the species of the tests, and nearly all of its leaf taxa need a `geo_threshold`, because the library expects a taxon without one everywhere. It lists the few that have none. The library itself rejects a file with a broken tree or missing leaf classes.
   - identifies the photos without and with the geomodel, at the location of the observation.
   - checks that `predictLocation` expects the species of each place in [places.json](places.json) there, and none of the species of the other places.

3. List the taxa that were added and removed since the last model, and look for species that should not be gone. This writes `newTaxa.json` and `removedTaxa.json` to the current directory:

   ```sh
   node scripts/whichTaxaAreNew.js /path/to/old/taxonomy.csv /path/to/new/taxonomy.csv
   ```

4. Compare the log lines that start with `Observation` with the table below. They have the finest taxon of each photo and its score. The expected species needs a score above 70, otherwise the test fails. Also look for a score that dropped a lot on only one platform: that points to the conversion of the model for that platform.
5. When the model is good, update the table. If the library does not support its version yet, add it to `ModelVersion` in [`src/specs/ModelVersion.ts`](../../src/specs/ModelVersion.ts) and to `supportedVersions` in [`src/validation.ts`](../../src/validation.ts). The suite does not need this: it creates every full model as `2.30`, and the native code does not read the version.

Scores of 2.30, from an iPhone 17 Pro simulator (iOS 26.5) and an arm64 emulator (API 33) on a Mac with Apple silicon:

| Group  | Observation                                                     | Expected species              | iOS   | Android | iOS with geomodel | Android with geomodel |
| ------ | --------------------------------------------------------------- | ----------------------------- | ----- | ------- | ----------------- | --------------------- |
| Plant  | [137834274](https://www.inaturalist.org/observations/137834274) | Orobanche hederae             | 99.5  | 99.6    | 97.3              | 96.7                  |
| Plant  | [3485073](https://www.inaturalist.org/observations/3485073)     | Asclepias syriaca             | 77.3  | 75.0    | 95.9              | 94.4                  |
| Insect | [4953316](https://www.inaturalist.org/observations/4953316)     | Chrysocale principalis        | 99.6  | 99.7    | 100.0             | 100.0                 |
| Insect | [140247122](https://www.inaturalist.org/observations/140247122) | Danaus plexippus              | 95.0  | 87.2    | 100.0             | 99.8                  |
| Bird   | [2643958](https://www.inaturalist.org/observations/2643958)     | Sarcoramphus papa             | 100.0 | 100.0   | 100.0             | 100.0                 |
| Bird   | [68803218](https://www.inaturalist.org/observations/68803218)   | Cathartes aura                | 91.9  | 87.0    | 100.0             | 100.0                 |
| Mammal | [16046036](https://www.inaturalist.org/observations/16046036)   | Panthera tigris               | 98.5  | 97.9    | 100.0             | 100.0                 |
| Fish   | [32460005](https://www.inaturalist.org/observations/32460005)   | Rhinomuraena quaesita         | 99.9  | 100.0   | 100.0             | 100.0                 |
| Fish   | [43340772](https://www.inaturalist.org/observations/43340772)   | Boleophthalmus pectinirostris | 96.6  | 99.4    | 99.7              | 100.0                 |

### When a test fails

- **The photo changed.** The suite takes the first photo of the observation, and the observer can change it. Look at the observation.
- **The species is not in the new taxonomy**, or has another taxon id after a taxonomic change. Search the taxonomy file for the `taxonId` in [observations.json](observations.json).
- **The model stops at a coarser taxon.** Without the geomodel, one or two photos that stop at the right genus are normal for a good model: 2.13 and 2.20 do so for _Asclepias syriaca_ on both platforms, and 2.13 for _Danaus plexippus_ on Android. More photos, or a wrong taxon, are a finding about the model or its conversion.
- **A species is expected at a place where it does not live.** The geomodel is lenient. It also expects species that are kept, planted or have escaped there: 2.30 expects zebras in San Francisco and Rainbow Lorikeets in Wellington. Look at the observations around the place first. The same species missing from its own place, or failures at many places, are a finding.

To replace a photo or add one, edit [observations.json](observations.json). `exampleModel` says whether the example model identifies the photo to species too. 2.30 also identifies these on both platforms: [53860842](https://www.inaturalist.org/observations/53860842) (Iris setosa), [139053635](https://www.inaturalist.org/observations/139053635) (Iris virginica), [64221](https://www.inaturalist.org/observations/64221) (Libellula saturata), [126012542](https://www.inaturalist.org/observations/126012542) (Spheniscus magellanicus) and [4832742](https://www.inaturalist.org/observations/4832742) (Onychorhynchus coronatus).

## Writing a test

- Harness is not Jest: there is no `it.each`. Use a loop, as in the existing suites.
- Call `ensureModelFiles()` in `beforeAll`, and `dispose()` every model a test creates.
- Write one test for both platforms, with the same expected values and error messages. Only branch on `Platform.OS` where the platforms are meant to differ.
- Classify only as many camera frames as the test needs. Running the model on every frame keeps the emulator in CI so busy that the app stops responding.
- Do not change `src/` or `example/` while the tests run. Metro bundles from the working tree.

## When a run fails

In CI, the failed job uploads an artifact, `harness-android-logs` or `harness-ios-logs`, with the device log. On Android it also has screen recordings and the camera frames that were classified.

**`The native runtime disconnected while preparing to run this test file.`** Harness lost the app between two test files, and no test of the second file ran. This has happened on Android before different suites, and the next run passed. The cause is not known. Before you run the job again, download the artifact and check the device log for a crash of the app: that would be a bug, not a flaky run.
