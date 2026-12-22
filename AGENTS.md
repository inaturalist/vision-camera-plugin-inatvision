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
4. Before every commit, verify:
   - `yarn install --immutable`, `yarn lint` (output unchanged from before the change unless the commit intends otherwise), `yarn typecheck`, `yarn test`
   - `yarn prepack`, then diff `lib/` against the previous build. Every difference must be explained by the commit.
   - For changes affecting the example app: release bundles for both platforms, iOS simulator and Android debug builds, and the on-device harness suites (`yarn example test:harness:ios` / `test:harness:android`)

   If a check fails, fix it within that commit or stop and ask. A tooling bump that forces a code change (for example, a prettier reformat) goes into its own commit before the bump.

5. Update the reference commit above in the same PR.

### Deliberate differences from react-native-fs

- Nitro module (nitrogen, `nitro.json`, podspec) instead of a TurboModule.
- VisionCamera, Nitro, worklets and the on-device test harness (deps and `.github/workflows/harness.yml`) follow the [VisionCamera](https://github.com/mrousavy/react-native-vision-camera) tag of the installed version instead (`apps/simple-camera`). One exception: the iOS job restores `example/ios/Pods` only on an exact cache key match, because a `Pods` folder from another React Native version keeps the old versions in `Pods/Local Podspecs` and `pod install` fails.
- The native format checks (`scripts/kotlin-format.sh`, `scripts/swift-format.sh`, `scripts/clang-format.sh`, `config/`, `.github/workflows/lint-kotlin.yml`, `lint-swift.yml`, `lint-cpp.yml`) follow the same VisionCamera tag, with pinned ktlint and clang-format versions, without path filters, and with `RCT_EXPORT_METHOD` left unformatted. Run `yarn lint-kotlin`, `yarn lint-swift` and `yarn lint-cpp` before committing native changes.
- A commit that only changes formatting goes into its own pull request, and its hash on main is then added to `.git-blame-ignore-revs`, so `git blame` skips it.
- CI runs on GitHub Actions with pinned runners instead of CircleCI. No Windows target, no pre-commit hooks.
- `.prettierrc.js` has no `arrowParens: 'avoid'`.
- The example app keeps its own devDependency list (only versions are aligned), plus Jest unit tests and release-it at the root.
- Android Lint runs on the library: `./gradlew :vision-camera-plugin-inatvision:lintDebug` in `example/android`. `android/lint-baseline.xml` holds the findings that existed when lint was introduced; new errors fail the build. Fix a new finding instead of adding it to the baseline.
- Property tests with [fast-check](https://fast-check.dev) in `src/__tests__/*.properties.ts`, which neither reference project has. `fc.assert` returns a promise: return it from the test, or a failure crashes jest instead of failing the test. They run with a random seed. A failure prints the seed and the smallest counterexample: add that counterexample as an ordinary test next to the fix.
- The taxonomy code of both platforms (`Taxonomy.java`, `VCPTaxonomy.m`) is compiled and run outside the app by jest: `src/__tests__/taxonomy.js` checks each against hand-written values, `src/__tests__/taxonomyPlatforms.js` compares them on generated taxonomies and scores (macOS only, random seed, a failure prints `TAXONOMY_SEED`). The differences the comparison allows are listed in `knownDifferences` in that file. When changing the taxonomy code of one platform, change the other too, and do not add to that list without asking.
- `tsconfig.json` extends `@react-native/typescript-config` instead of inlining the options.
- No 32-bit x86 Android: `reactNativeArchitectures` in `example/android/gradle.properties` and the fallback in `android/build.gradle` omit `x86`, because LiteRT 2 has no x86 build.
