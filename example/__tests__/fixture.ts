import { Image } from 'react-native';
import { CachesDirectoryPath, downloadFile } from '@dr.pogodin/react-native-fs';

// Taxon the CV model (small_2) predicts for fixtures/fixture.jpg, an iris:
// 82816, Viola sororia. The model misidentifies the flower, but consistently:
// the image API on iOS and Android and the frame processor with the fixture
// as Android emulator camera all predict it. Update it when the model or the
// fixture changes.
export const EXPECTED_TAXON_ID = 82816;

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
