import { Platform } from 'react-native';
import {
  copyFileAssets,
  DocumentDirectoryPath,
  MainBundlePath,
  readDir,
} from '@dr.pogodin/react-native-fs';

// Model files are downloaded by `yarn add-example-model` (scripts/add-example-model.js).
const modelFilenameAndroid = 'INatVision_Small_2_fact256_8bit.tflite';
const taxonomyFilenameAndroid = 'taxonomy.csv';
const geomodelFilenameAndroid = 'INatGeomodel_Small_2_8bit.tflite';
// On iOS, Xcode compiles the bundled .mlmodel files into .mlmodelc directories
const modelFilenameIOS = 'INatVision_Small_2_fact256_8bit.mlmodelc';
const taxonomyFilenameIOS = 'taxonomy.json';
const geomodelFilenameIOS = 'INatGeomodel_Small_2_8bit.mlmodelc';

export const modelVersion = 'small_2';

export const modelPath =
  Platform.OS === 'ios'
    ? `${MainBundlePath}/${modelFilenameIOS}`
    : `${DocumentDirectoryPath}/${modelFilenameAndroid}`;
export const geomodelPath =
  Platform.OS === 'ios'
    ? `${MainBundlePath}/${geomodelFilenameIOS}`
    : `${DocumentDirectoryPath}/${geomodelFilenameAndroid}`;
export const taxonomyPath =
  Platform.OS === 'ios'
    ? `${MainBundlePath}/${taxonomyFilenameIOS}`
    : `${DocumentDirectoryPath}/${taxonomyFilenameAndroid}`;

export const testLocationEurope = {
  latitude: 54.29,
  longitude: 18.95,
  elevation: 15,
};

export const testLocationEuropeNoElevation = {
  latitude: 54.29,
  longitude: 18.95,
};

export const testLocationAmerica = {
  latitude: 37.87,
  longitude: -122.25,
  elevation: 15,
};

/**
 * Makes the model files available at modelPath, geomodelPath and taxonomyPath.
 *
 * Android: copies the files from the APK assets into the document directory.
 * iOS: the files are part of the main bundle, only checks that they are there.
 */
export async function ensureModelFiles(): Promise<void> {
  if (Platform.OS === 'ios') {
    if (MainBundlePath === undefined) {
      throw new Error('MainBundlePath is undefined');
    }
    const files = await readDir(MainBundlePath);
    const missing = [
      modelFilenameIOS,
      taxonomyFilenameIOS,
      geomodelFilenameIOS,
    ].filter((name) => !files.some((file) => file.name === name));
    if (missing.length > 0) {
      throw new Error(
        `Model files missing from the app bundle: ${missing.join(', ')}. Run \`yarn add-example-model\` and rebuild the app.`,
      );
    }
    return;
  }

  for (const filename of [
    modelFilenameAndroid,
    taxonomyFilenameAndroid,
    geomodelFilenameAndroid,
  ]) {
    await copyFileAssets(filename, `${DocumentDirectoryPath}/${filename}`);
  }
}
