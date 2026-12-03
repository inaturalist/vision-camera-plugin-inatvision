import { Image } from 'react-native';
import { CachesDirectoryPath, downloadFile } from '@dr.pogodin/react-native-fs';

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
