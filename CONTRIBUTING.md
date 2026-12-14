# Contributing

Contributions are always welcome, no matter how large or small!

We want this community to be friendly and respectful to each other. Please follow it in all your interactions with the project. Before contributing, please read the [code of conduct](./CODE_OF_CONDUCT.md).

## Development workflow

To get started with the project, run `yarn` in the root directory to install the required dependencies for each package:

```sh
yarn
```

> While it's possible to use [`npm`](https://github.com/npm/cli), the tooling is built around [`yarn`](https://classic.yarnpkg.com/), so you'll have an easier time if you use `yarn` for development.

The example app needs the computer vision model files, which are not checked in. Download them with:

```sh
yarn add-example-model
```

While developing, you can run the [example app](/example/) to test your changes. Any changes you make in your library's JavaScript code will be reflected in the example app without a rebuild. If you change any native code, then you'll need to rebuild the example app.

To start the packager:

```sh
yarn example start
```

To run the example app on Android:

```sh
yarn example android
```

To run the example app on iOS:

```sh
yarn example ios
```

Make sure your code passes TypeScript and ESLint. Run the following to verify:

```sh
yarn typecheck
yarn lint
```

To fix formatting errors, run the following:

```sh
yarn lint --fix
```

Remember to add tests for your change if possible. Run the unit tests by:

```sh
yarn test
```

### On-device tests

The unit tests mock the native module. To test the native code with the real models, `example/__tests__/*.harness.ts` runs inside the example app on a simulator or emulator with [react-native-harness](https://www.react-native-harness.dev). The setup mirrors the one in react-native-vision-camera, keep the harness versions in lockstep with its `apps/simple-camera` example.

Harness does not build the app, so build and install a debug build first:

```sh
yarn add-example-model
# iOS
yarn pods && yarn example ios
yarn example test:harness:ios
# Android
yarn example android
yarn example test:harness:android
# Only one file
yarn example test:harness:ios --testPathPatterns=geomodel
```

Defaults for the simulator and emulator are in `example/rn-harness.config.mjs` and can be overridden with environment variables, for example:

- `HARNESS_IOS_SIMULATOR` / `HARNESS_IOS_SIMULATOR_VERSION`: name and iOS version of the simulator, e.g. `"iPhone 17 Pro"` and `26.5`.
- `HARNESS_ANDROID_EMULATOR` / `HARNESS_ANDROID_API_LEVEL`: AVD name and API level of the emulator.
- `HARNESS_ANDROID_DEVICE_MODE=physical` with `HARNESS_ANDROID_DEVICE_MANUFACTURER` / `HARNESS_ANDROID_DEVICE_MODEL`: run on a connected phone.
- `HARNESS_METRO_PORT`: Metro port if 8081 is taken by another app's packager.

The image tests use `example/__tests__/fixtures/fixture.jpg`.

`inatvision.camera.android.harness.ts` runs the frame processor on a real camera session and only runs on Android, because the iOS Simulator has no camera. It needs the emulator to render the fixture as its back camera, so start the emulator yourself before running the tests:

```sh
emulator -avd <name> -camera-back imagefile:$PWD/example/__tests__/fixtures/fixture.jpg
```

Without this flag the emulator shows its default camera scene and the taxon assertion fails. The same tests run in CI on every pull request (`.github/workflows/harness.yml`).

To edit the Objective-C or Swift files, open `example/ios/VisionCameraPluginInatVisionExample.xcworkspace` in XCode and find the source files at `Pods > Development Pods > vision-camera-plugin-inatvision`.

To edit the Java or Kotlin files, open `example/android` in Android studio and find the source files at `vision-camera-plugin-inatvision` under `Android`.


### Commit message convention

We follow the [conventional commits specification](https://www.conventionalcommits.org/en) for our commit messages:

- `fix`: bug fixes, e.g. fix crash due to deprecated method.
- `feat`: new features, e.g. add new method to the module.
- `refactor`: code refactor, e.g. migrate from class components to hooks.
- `docs`: changes into documentation, e.g. add usage example for the module..
- `test`: adding or updating tests, e.g. add integration tests using detox.
- `chore`: tooling changes, e.g. change CI config.

Our pre-commit hooks verify that your commit message matches this format when committing.

### Linting and tests

[ESLint](https://eslint.org/), [Prettier](https://prettier.io/), [TypeScript](https://www.typescriptlang.org/)

We use [TypeScript](https://www.typescriptlang.org/) for type checking, [ESLint](https://eslint.org/) with [Prettier](https://prettier.io/) for linting and formatting the code, and [Jest](https://jestjs.io/) for testing.

Our pre-commit hooks verify that the linter and tests pass when committing.

### Publishing to npm

We use [release-it](https://github.com/release-it/release-it) to make it easier to publish new versions. It handles common tasks like bumping version based on semver, creating tags and releases etc.

To publish new versions, run the following:

```sh
yarn release
```

### Nitro codegen

After changing files in `src/specs/`, regenerate native bindings:

```sh
yarn nitrogen
```

Commit the updated files under `nitrogen/generated/`.

### Scripts

The `package.json` file contains various scripts for common tasks:

- `yarn typecheck`: type-check files with TypeScript.
- `yarn lint`: lint files with ESLint.
- `yarn test`: run unit tests with Jest.
- `yarn nitrogen`: regenerate Nitro bindings after spec changes.
- `yarn example start`: start the Metro server for the example app.
- `yarn example android`: run the example app on Android.
- `yarn example ios`: run the example app on iOS.
- `yarn pods`: install CocoaPods for the example app.
- `yarn add-example-model`: download the model files for the example app (`--platform android|ios`).
- `yarn example test:harness:ios` / `yarn example test:harness:android`: run the on-device tests.

### Scaffolding

The project scaffolding (root tooling configs and devDependencies, Yarn and Node versions, the example app's React Native template files) follows [`@dr.pogodin/react-native-fs`](https://github.com/birdofpreyru/react-native-fs), which resets its scaffolding with `create-react-native-library` for each React Native version.

Currently synced to: **react-native-fs `bca99db`** (v2.38.2, React Native 0.85).

When upgrading React Native, find the react-native-fs release for the new version and port the scaffolding changes since the commit above, then update it here:

```sh
git clone https://github.com/birdofpreyru/react-native-fs.git && cd react-native-fs
git log --oneline bca99db..<target>
git diff bca99db..<target> -- . ':!src' ':!ios' ':!android/src' ':!windows' \
  ':!example/src' ':!yarn.lock' ':!*/*/Podfile.lock' ':!.yarn/releases' ':!.README' ':!CHANGELOG.md'
```

Deliberate differences from react-native-fs:

- Nitro module (nitrogen, `nitro.json`, podspec) instead of a TurboModule.
- VisionCamera, Nitro, worklets and the on-device test harness follow the [VisionCamera](https://github.com/mrousavy/react-native-vision-camera) tag of the installed version instead.
- CI runs on GitHub Actions instead of CircleCI. No Windows target, no pre-commit hooks.
- `.prettierrc.js` has no `arrowParens: 'avoid'`.
- The example app keeps its own devDependency list (only versions are aligned), plus Jest unit tests and release-it at the root.

### Sending a pull request

> **Working on your first pull request?** You can learn how from this _free_ series: [How to Contribute to an Open Source Project on GitHub](https://app.egghead.io/playlists/how-to-contribute-to-an-open-source-project-on-github).

When you're sending a pull request:

- Prefer small pull requests focused on one change.
- Verify that linters and tests are passing.
- Review the documentation to make sure it looks good.
- Follow the pull request template when opening a pull request.
- For pull requests that change the API or implementation, discuss with maintainers first by opening an issue.
