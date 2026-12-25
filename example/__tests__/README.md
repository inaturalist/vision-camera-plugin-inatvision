# On-device tests

These tests run inside the example app on a simulator or emulator, with the real native code and the real example models. They use [react-native-harness](https://www.react-native-harness.dev), a Jest-compatible runner that talks to the app through Metro.

[CONTRIBUTING.md](../../CONTRIBUTING.md#on-device-tests) explains how to build the app and run the tests, and which environment variables select the device. What does not need the native code or a model file belongs in the unit tests in [`src/__tests__`](../../src/__tests__), which are much faster.

## Suites

| File                                                                         | Covers                                                                                                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [inatvision.model.harness.ts](inatvision.model.harness.ts)                   | `createInatVisionModel`: loading the model files, the error messages for missing, broken and malformed files, `dispose()` |
| [inatvision.image.harness.ts](inatvision.image.harness.ts)                   | `predictImage`: both modes with and without the geomodel, `cropRatio`, the kinds of `uri`, images that cannot be read     |
| [inatvision.geomodel.harness.ts](inatvision.geomodel.harness.ts)             | `predictLocation`, a geomodel that fails, and a taxonomy that does not belong to the models                               |
| [inatvision.camera.android.harness.ts](inatvision.camera.android.harness.ts) | `predict` in a frame processor on a real camera session. Android only: the iOS Simulator has no camera                    |
| [inatvision.log.harness.ts](inatvision.log.harness.ts)                       | `addLogListener`, which only gets log lines on Android                                                                    |
| [inatvision.baseline.harness.ts](inatvision.baseline.harness.ts)             | The exact scores for one image and one location, see below                                                                |

The frame processor is therefore not tested on iOS. Try changes to it on an iPhone.

[fixture.ts](fixture.ts) copies [fixtures/fixture.jpg](fixtures/fixture.jpg) onto the device and has the taxon the models predict for it. The camera suite sees the same picture, but only if the emulator was started with it as its back camera.

## The baseline

The other suites check taxa and loose bounds. They still pass when a change to the image preprocessing, the runtime or a model shifts the scores a little. The baseline suite compares the scores with recorded values, so it fails for such a change.

- There is one baseline for iOS and two for Android, because the scores of the vision model depend on the CPU: `arm64` for local emulators on a Mac with Apple silicon and for phones, `x86_64` for the emulator in CI.
- **A failure is a finding, not an outdated snapshot.** Find out what shifted the scores first. Only record new values for a change that is meant to change them, such as another model or fixture, and say so in the pull request.
- Every run logs the current values in lines that start with `Baseline`. Those for `x86_64` come from the log of the CI job.
- For a refactoring of the native code, compare these lines with a run on main. They should be identical, which is stricter than the tolerance of the test.

## Writing a test

- Harness is not Jest: there is no `it.each`. Use a loop, as in the existing suites.
- Call `ensureModelFiles()` in `beforeAll`, and `dispose()` every model a test creates.
- Write one test for both platforms, with the same expected values and error messages. Only branch on `Platform.OS` where the platforms are meant to differ.
- Classify only as many camera frames as the test needs. Running the model on every frame keeps the emulator in CI so busy that the app stops responding.
- Do not change `src/` or `example/` while the tests run. Metro bundles from the working tree.

## When a run fails

In CI, the failed job uploads an artifact, `harness-android-logs` or `harness-ios-logs`, with the device log. On Android it also has screen recordings and the camera frames that were classified.

**`The native runtime disconnected while preparing to run this test file.`** Harness lost the app between two test files, and no test of the second file ran. This has happened on Android before different suites, and the next run passed. The cause is not known. Before you run the job again, download the artifact and check the device log for a crash of the app: that would be a bug, not a flaky run.
