# vision-camera-plugin-inatvision

A [VisionCamera](https://github.com/margelo/react-native-vision-camera) Frame Processor Plugin to label images using iNaturalist's computer vision model on device.

## Installation

1. Add the plugin to your package.json file directly from GitHub, because it's not published to npm:

```json
{
  "dependencies": {
    "vision-camera-plugin-inatvision": "github:inaturalist/vision-camera-plugin-inatvision"
  }
}
```

2. Install the plugin:

```sh
npm install
cd ios && pod install
```

### Babel

Add the worklets plugin to your app's `babel.config.js`:

```js
module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: ['react-native-worklets/plugin'],
};
```

## Usage

Load the model files once, then predict with the model. The API follows the VisionCamera libraries: a `create…` function and a `use…` hook return an object that holds the native resources until it is disposed.

```tsx
import { useFrameOutput } from 'react-native-vision-camera';
import { useInatVisionModel } from 'vision-camera-plugin-inatvision';

function Camera() {
  // Loads the files again when an option changes, disposes the model on unmount
  const { model, state, error } = useInatVisionModel({
    version: '2.30',
    modelPath,
    taxonomyPath,
    geomodelPath, // optional
  });

  const frameOutput = useFrameOutput({
    // Required: the default 'native' has no pixels to read on Android
    pixelFormat: 'yuv',
    onFrame(frame) {
      'worklet';
      try {
        if (!model) return;
        const result = model.predict(frame);
        console.log(result.predictions);
      } finally {
        // Also while the model is loading and when predict throws
        frame.dispose();
      }
    },
  });
  // ...
}
```

`state` is `'loading'`, `'ready'` or `'error'`. Outside of a component, create and dispose the model yourself:

```ts
import { createInatVisionModel } from 'vision-camera-plugin-inatvision';

const model = await createInatVisionModel({
  version: '2.30',
  modelPath,
  taxonomyPath,
  geomodelPath,
});
// ...
model.dispose();
```

A model has these methods:

| Method                              | Returns                      |                                                                                                                           |
| ----------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `predict(frame, options?)`          | `Result`                     | Predicts on a camera frame. A worklet. Returns the best of the last `numStoredResults` frames.                            |
| `predictImage({ uri, ...options })` | `Promise<ResultForImage>`    | Predicts on an image file. With `mode: MODE.COMMON_ANCESTOR` the result has the top leaf taxa and their `commonAncestor`. |
| `predictLocation({ location })`     | `Promise<ResultForLocation>` | The taxa the geomodel expects at a location.                                                                              |
| `resetStoredResults()`              |                              | Forgets the frame results `predict` has stored.                                                                           |
| `dispose()`                         |                              | Releases the model files. Predicting afterwards throws or rejects.                                                        |

To combine the vision scores with the geomodel, create the model with a `geomodelPath` and pass `useGeomodel: true` and a `location`. It can be switched per call. A frame needs a location with an `elevation`, which `getCellLocation` looks up:

```ts
import { getCellLocation } from 'vision-camera-plugin-inatvision';

// On the JS thread, not in the frame worklet
const location = getCellLocation({ latitude, longitude });
// In the worklet
const result = model.predict(frame, { useGeomodel: true, location });
```

`predictImage` and `predictLocation` look up the cell and its elevation themselves.

Frames and images are answered with the taxa of the best branch that score above 70. With `mode: MODE.COMMON_ANCESTOR` the leaf taxa of an image are returned whatever their score.

Scores of frame and image predictions are scaled to 0 to 100. Those of `predictLocation` are fractions of 1. `geo_score` is `null` only when no geomodel was used.

Errors are plain `Error`s with the same message on Android and iOS, for example `Failed to load the vision model at <path>`. Creating a model and the two promise methods reject, `predict` throws.

On Android, `addLogListener(callback)` calls back with the lines the native side logs. It returns a subscription: call `remove()` to stop it.

## Migration

See [MIGRATION.md](./MIGRATION.md) when upgrading from an earlier version.

## Contributing

See the [contributing guide](CONTRIBUTING.md) to learn how to contribute to the repository and the development workflow.

## License

MIT

---

Made with [create-react-native-library](https://github.com/callstack/react-native-builder-bob)
