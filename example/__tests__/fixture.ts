import { Image } from 'react-native';
import { CachesDirectoryPath, downloadFile } from '@dr.pogodin/react-native-fs';

// Taxon the CV model (small_2) predicts for fixtures/fixture.jpg, two
// mallards: 6930, Anas platyrhynchos. The image API on iOS and Android and
// the frame processor with the fixture as Android emulator camera all
// predict it with ~96% confidence. Update it when the model or the fixture
// changes.
export const EXPECTED_TAXON_ID = 6930;

/**
 * Copies an image in the fixtures folder, by default the fixture image, from
 * the Metro dev server onto the device and returns its `file://` URI, the
 * format the native image loaders expect.
 *
 * In a debug build `Image.resolveAssetSource` resolves bundled assets to an
 * http URL on the Metro server, so no native project changes are needed.
 * Metro serves the other files in the folder too, so an image that is not in
 * git does not need a `require`, which would break the bundle without it.
 */
export async function stageFixture(name = 'fixture.jpg'): Promise<string> {
  const source = Image.resolveAssetSource(require('./fixtures/fixture.jpg'));
  if (source == null) {
    throw new Error('Could not resolve the fixture image');
  }
  const fromUrl = source.uri.replace('fixture.jpg', name);
  const toFile = `${CachesDirectoryPath}/harness-${name.replace('/', '-')}`;
  const { statusCode } = await downloadFile({
    fromUrl,
    toFile,
  }).promise;
  if (statusCode !== 200) {
    throw new Error(
      `Downloading fixture from ${fromUrl} failed with status ${statusCode}`,
    );
  }
  return `file://${toFile}`;
}
