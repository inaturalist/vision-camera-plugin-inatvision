# Unreleased: create a model, then predict with it

The model files are loaded once into a model object, as in the VisionCamera libraries (`createBarcodeScanner`, `useResizer`). `inatVision(frame, options)` and `resetStoredResults()` are gone.

```diff
+const { model } = useInatVisionModel({ version, modelPath, taxonomyPath, geomodelPath });
+
 const frameOutput = useFrameOutput({
   pixelFormat: 'yuv',
   onFrame(frame) {
     'worklet';
-    const result = inatVision(frame, {
-      version,
-      modelPath,
-      taxonomyPath,
-      geomodelPath,
-      useGeomodel,
-      location,
-      confidenceThreshold,
-    });
-    frame.dispose();
+    try {
+      if (!model) return;
+      const result = model.predict(frame, { useGeomodel, location });
+    } finally {
+      frame.dispose();
+    }
   },
 });
```

Dispose every frame, also while the model is loading and when `predict` throws. The camera stalls when frames are not released.

- `useInatVisionModel` returns `{ state: 'loading' | 'ready' | 'error', model, error }`, loads a new model when an option changes and disposes the model when the component unmounts. Outside of a component use `await createInatVisionModel(options)` and call `model.dispose()` yourself.
- The files have to exist when the model is created. A missing file fails there, not on the first frame.
- `version` has to be `'2.30'` or `'small_2'` (the example model). The cv models 1.0, 2.3, 2.4, 2.13 and 2.20 are no longer supported: creating a model with one of them rejects. Ship the 2.30 model files with the app and pass `'2.30'`.
- `geomodelPath` is optional. Without it, `useGeomodel: true` throws. With it, `useGeomodel` can still be switched per frame.
- With `useGeomodel: true` the `location` needs an `elevation`: pass the result of `getCellLocation`.
- `confidenceThreshold` and `taxonomyRollupCutoff` are gone. The threshold is always 70, which was the default for images. For frames the default was 0: leaving the option out returned every taxon of the best branch, now only those that score above 70. JavaScript code that still passes the options gets no error, they are ignored.
- `resetStoredResults()` is `model.resetStoredResults()`. Every model stores its own frame results.
- `getPredictionsForImage(options)` is `model.predictImage(options)`, without the options the model already has:

  ```diff
  -const result = await getPredictionsForImage({ uri, version, modelPath, taxonomyPath, geomodelPath, useGeomodel, location });
  +const result = await model.predictImage({ uri, useGeomodel, location });
  ```

  Invalid options reject the promise, they no longer throw before one is returned. `useGeomodel: true` rejects for a model created without a `geomodelPath`.

- `getPredictionsForLocation(options)` is `model.predictLocation({ location })`, on a model created with a `geomodelPath`:

  ```diff
  -const result = await getPredictionsForLocation({ taxonomyPath, geomodelPath, location });
  +const result = await model.predictLocation({ location });
  ```

  An invalid location rejects the promise, it no longer throws before one is returned. `result.options` holds only the `location` that was predicted for.

- `addLogListener` returns a subscription, as the listeners of VisionCamera do. `removeLogListener()` is gone:

  ```diff
  -addLogListener(callback);
  -removeLogListener();
  +const subscription = addLogListener(callback);
  +subscription.remove();
  ```

  A second `addLogListener` adds a listener, it no longer replaces the first.

- The option types changed with it: `OptionsForLocation` has only `location`, `OptionsForImage` and `GeomodelOptions` have no `version` and no paths, `Options` has no `version`, `modelPath`, `taxonomyPath` and `geomodelPath`, `ModelOptions` has them. `Options` and `OptionsForImage` have no `confidenceThreshold`, and `Options` has no `taxonomyRollupCutoff`.

# Unreleased: stricter TypeScript types

Nothing of this changes at runtime. TypeScript code may need these changes:

`version` only accepts the supported model versions. A variable of type `string` no longer compiles, type it as `ModelVersion`:

```diff
-const version: string = '2.30';
+const version: ModelVersion = '2.30';
```

`useGeomodel: true` requires `location`. If `useGeomodel` or the location is only known at runtime, build the geomodel options first:

```ts
const geomodelOptions: GeomodelOptions =
  useGeomodel && location ? { useGeomodel: true, location } : {};
const result = await model.predictImage({ uri, ...geomodelOptions });
```

Predicting a location resolves with `ResultForLocation` instead of `Result`. It has no `timestamp`, and its predictions are `NativePrediction`s: they have no `combined_score` and their `geo_score` is a fraction of 1.

# Migrating to 8.0: iOS uses taxonomy.csv

> This section shows the API of 8.0. `inatVision`, `getPredictionsForImage` and `getPredictionsForLocation` are gone since: [create a model, then predict with it](#unreleased-create-a-model-then-predict-with-it).

Breaking change: iOS now reads the same `taxonomy.csv` file as Android. The `taxonomy.json` file is no longer supported.

On iOS, bundle `taxonomy.csv` instead of `taxonomy.json` and point `taxonomyPath` to it, for the frame processor, `getPredictionsForImage` and `getPredictionsForLocation`:

```diff
-const taxonomyPath = `${MainBundlePath}/taxonomy.json`;
+const taxonomyPath = `${MainBundlePath}/taxonomy.csv`;
```

Use the taxonomy CSV produced by `scripts/createTaxonomy.js` (`taxonomy_with_thresholds.csv`) on both platforms. Geomodel thresholds are read from its `geo_threshold` column. The `taxonomy.csv` shipped in the model repo is the script's input, and its `spatial_threshold` column is not read.

# Migrating from 6.x to 7.0

> This section shows the API of 7.0. `inatVision`, `getPredictionsForImage`, `getPredictionsForLocation`, `resetStoredResults` and `removeLogListener` are gone since: [create a model, then predict with it](#unreleased-create-a-model-then-predict-with-it).

## Peer dependency changes

| Package                      | 6.x                          | 7.x                                                         |
| ---------------------------- | ---------------------------- | ----------------------------------------------------------- |
| `react-native-vision-camera` | `>=4.1.0`                    | `>=5.2.5 <5.2.6`                                            |
| Worklets                     | `react-native-worklets-core` | `react-native-worklets`                                     |
| Nitro                        | —                            | `react-native-nitro-modules >=0.37.2` (required for frames) |
| Node.js                      | `>=20`                       | `>=22.11.0`                                                 |

Also install `react-native-vision-camera-worklets` alongside Vision Camera 5.

## Babel plugin

Replace the worklets-core plugin with the new worklets plugin:

```diff
 module.exports = {
   presets: ['module:@react-native/babel-preset'],
-  plugins: ['react-native-worklets-core/plugin'],
+  plugins: ['react-native-worklets/plugin'],
 };
```

## Camera API: `useFrameProcessor` → `useFrameOutput`

Vision Camera 5 replaces frame processors with frame outputs.

**Before (6.x / Vision Camera 4):**

```tsx
import { useFrameProcessor } from 'react-native-vision-camera';
import { inatVision } from 'vision-camera-plugin-inatvision';

const frameProcessor = useFrameProcessor((frame) => {
  'worklet';
  const result = inatVision(frame, {
    version: 'small_2',
    modelPath,
    taxonomyPath,
  });
  runOnJS(setPredictions)(result.predictions);
}, []);

<Camera frameProcessor={frameProcessor} />;
```

**After (7.0 / Vision Camera 5):**

```tsx
import { useFrameOutput } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';
import * as InatVision from 'vision-camera-plugin-inatvision';

const frameOutput = useFrameOutput({
  pixelFormat: 'yuv',
  onFrame(frame) {
    'worklet';
    const result = InatVision.inatVision(frame, {
      version: 'small_2',
      modelPath,
      taxonomyPath,
    });
    scheduleOnRN(setPredictions, result.predictions);
    frame.dispose();
  },
});

<Camera outputs={[frameOutput]} />;
```

Key differences:

- Use `useFrameOutput` with `outputs={[frameOutput]}` instead of `frameProcessor`
- Call `frame.dispose()` when done processing each frame
- Use `scheduleOnRN` from `react-native-worklets` instead of `runOnJS` from worklets-core

## Unchanged APIs

These work the same as in 6.x:

- `getPredictionsForImage`
- `getPredictionsForLocation`
- `getCellLocation`
- `resetStoredResults`
- `addLogListener` / `removeLogListener`
