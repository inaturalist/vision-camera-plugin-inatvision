# AGENTS.md

## Scaffolding follows react-native-fs

The project scaffolding (root tooling configs and devDependencies, Yarn and Node versions, the example app's React Native template files) follows [`@dr.pogodin/react-native-fs`](https://github.com/birdofpreyru/react-native-fs). For each React Native version, react-native-fs resets its scaffolding with `create-react-native-library` (commits titled "Scaffolding reset"), usually followed by "iOS updates" / "Misc updates" commits up to the next release tag.

Currently synced to: **react-native-fs `b9b80c9`** (v2.40.0, React Native 0.86).

### When upgrading React Native

1. Find the react-native-fs release whose example app uses the new React Native version. Take the whole range from the commit above to that release (the reset plus its follow-up commits).
2. Diff only the scaffolding files:

   ```sh
   git clone https://github.com/birdofpreyru/react-native-fs.git && cd react-native-fs
   git log --oneline b9b80c9..<target>
   git diff b9b80c9..<target> -- . ':!src' ':!ios' ':!android/src' ':!windows' \
     ':!example/src' ':!yarn.lock' ':!*/*/Podfile.lock' ':!.yarn/releases' ':!.README' ':!CHANGELOG.md'
   ```

   If react-native-fs has no scaffolding reset for a version, use the React Native Upgrade Helper diff for the example app instead.

3. Port the changes as one commit per concern (a Yarn bump, a Node bump, one group of related dependencies, one config file), keeping the deliberate differences listed below.
4. Before every commit, run `yarn install --immutable`, `yarn lint` (output unchanged from before the change unless the commit intends otherwise), `yarn typecheck` and `yarn test`. If a check fails, fix it within that commit or stop and ask. A tooling bump that forces a code change (for example, a prettier reformat) goes into its own commit before the bump.
5. Once for the whole PR, before it is opened and again after changes that affect the result, verify:
   - `yarn prepack`, then diff `lib/` against a build of main. Every difference must be explained by a commit.
   - For changes affecting the example app: release bundles for both platforms, iOS simulator and Android debug builds, and the on-device harness suites (`yarn example test:harness:ios` / `test:harness:android`)

   If one of these fails, bisect the commits and fix the one that caused it.

6. Update the reference commit above in the same PR.

### Deliberate differences from react-native-fs

- Nitro module (nitrogen, `nitro.json`, podspec) instead of a TurboModule.
- VisionCamera, Nitro, worklets and the on-device test harness (deps and `.github/workflows/harness.yml`) follow the [VisionCamera](https://github.com/mrousavy/react-native-vision-camera) tag of the installed version instead (`apps/simple-camera`). One exception: the iOS job restores `example/ios/Pods` only on an exact cache key match, because a `Pods` folder from another React Native version keeps the old versions in `Pods/Local Podspecs` and `pod install` fails. Another exception: `react-native-worklets` is 0.13.4, ahead of the 0.9.1 of that tag, because 0.9 supports React Native only up to 0.86. Return to VisionCamera's version when it has caught up.
- The native format checks (`scripts/kotlin-format.sh`, `scripts/swift-format.sh`, `scripts/clang-format.sh`, `config/`, `.github/workflows/lint-kotlin.yml`, `lint-swift.yml`, `lint-cpp.yml`) follow the same VisionCamera tag, with pinned ktlint and clang-format versions, without path filters, and with `RCT_EXPORT_METHOD` left unformatted. Run `yarn lint-kotlin`, `yarn lint-swift` and `yarn lint-cpp` before committing native changes.
- A commit that only changes formatting goes into its own pull request, and its hash on main is then added to `.git-blame-ignore-revs`, so `git blame` skips it.
- CI runs on GitHub Actions with pinned runners instead of CircleCI. No Windows target, no pre-commit hooks.
- `.prettierrc.js` has no `arrowParens: 'avoid'`.
- The example app keeps its own devDependency list (only versions are aligned), plus Jest unit tests and release-it at the root.
- Android Lint runs on the library: `./gradlew :vision-camera-plugin-inatvision:lintDebug` in `example/android`. `android/lint-baseline.xml` holds the findings that existed when lint was introduced; new errors fail the build. Fix a new finding instead of adding it to the baseline.
- Property tests with [fast-check](https://fast-check.dev) in `src/__tests__/*.properties.ts`, which neither reference project has. `fc.assert` returns a promise: return it from the test, or a failure crashes jest instead of failing the test. They run with a random seed. A failure prints the seed and the smallest counterexample: add that counterexample as an ordinary test next to the fix.
- The taxonomy code of both platforms (`Taxonomy.java`, `VCPTaxonomy.m`) is compiled and run outside the app by jest: `src/__tests__/taxonomy.js` checks each against hand-written values, `src/__tests__/taxonomyPlatforms.js` compares them on generated taxonomies and scores (macOS only, random seed, a failure prints `TAXONOMY_SEED`). When changing the taxonomy code of one platform, change the other too, and do not make the comparison allow a difference without asking.
- The conversion of camera frames on Android (`YuvConverter.java`) has no Android imports and is compiled and run outside the app by jest too: `src/__tests__/yuvConverter.js`.
- The Android log lines go through `Logger.java`, which has no Android imports and is tested the same way: `src/__tests__/logger.js`. It only passes them to the listeners of `addLogListener`, there is no logging library.
- `tsconfig.json` extends `@react-native/typescript-config` instead of inlining the options.
- No 32-bit x86 Android: `reactNativeArchitectures` in `example/android/gradle.properties` and the fallback in `android/build.gradle` omit `x86`, because only old emulators use it.

## Native API follows the VisionCamera sub-libraries

The Nitro contract in `src/specs` is structured like the VisionCamera sub-libraries of the installed tag (`packages/react-native-vision-camera-barcode-scanner`, `-location`, `-resizer`):

- Only a factory is autolinked in `nitro.json` (`InatVisionFactory`). It creates a hybrid object that owns the loaded model files until `dispose()` (`NativeModel`). There is no other native module.
- One `*.nitro.ts` file per hybrid object, one file per struct. Options and results are structs, so a field that is named or typed differently on one platform does not compile. Run `yarn nitrogen` after changing a spec and commit `nitrogen/generated`.
- JS has a `create…` function and a `use…` hook, and the methods are on the created object. A method that takes a frame is a worklet and synchronous, the others return promises.
- Listeners are `addOn…Listener(callback)` on the native side and return a `ListenerSubscription`.
- Errors are plain errors without codes, with the same message on both platforms. Validation in JS rejects from the promise methods instead of throwing. `example/__tests__/inatvision.model.harness.ts` compares the messages on both platforms.
- Both platforms return the same prediction shape. The name of the rank is filled in by JS, and `geo_score` is `null` only without a geomodel.

### Deliberate differences from VisionCamera

- Results are structs of numbers and strings instead of hybrid objects, because they are stored between frames and passed between runtimes.
- An image is given as a `uri` string instead of a `react-native-nitro-image` `Image`.
- The iOS classifier is Objective-C (`ios/Classifier`) behind the Swift hybrid objects, with `VCPInatVisionModel.h` as the only header Swift sees. The Android classifier is Java behind the Kotlin hybrid objects.
- The Android package class is in `com.visioncameraplugininatvision`, the namespace of the library, where autolinking looks for it. All other hand-written Android code is there too, except `HybridInatVisionFactory`: Nitro autolinking looks for it in `com.margelo.nitro.visioncameraplugininatvision`, the package of the generated code.
- JS guards against use after `dispose()` with a flag the frame worklet can read. Nitro only checks for a disposed hybrid object in debug builds.
