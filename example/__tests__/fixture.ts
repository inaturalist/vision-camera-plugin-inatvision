import { Image } from 'react-native';
import { CachesDirectoryPath, downloadFile } from '@dr.pogodin/react-native-fs';

// Taxon the CV model (small_2) predicts for fixtures/fixture.jpg:
// 50333, Lantana camara. Same for the image API on iOS and Android and for
// the frame processor when the Android emulator renders the fixture as its
// back camera. Update it when the model or the fixture changes.
export const EXPECTED_TAXON_ID = 50333;

/**
 * Copies the fixture image from the Metro dev server onto the device and
 * returns its `file://` URI, the format the native image loaders expect.
 *
 * In a debug build `Image.resolveAssetSource` resolves bundled assets to an
 * http URL on the Metro server, so no native project changes are needed.
 */
export async function stageFixture(): Promise<string> {
  const source = Image.resolveAssetSource(require('./fixtures/fixture.jpg'));
  const toFile = `${CachesDirectoryPath}/harness-fixture.jpg`;
  const { statusCode } = await downloadFile({
    fromUrl: source.uri,
    toFile,
  }).promise;
  if (statusCode !== 200) {
    throw new Error(
      `Downloading fixture from ${source.uri} failed with status ${statusCode}`,
    );
  }
  return `file://${toFile}`;
}
