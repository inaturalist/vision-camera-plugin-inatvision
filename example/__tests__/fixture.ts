import { Image } from 'react-native';
import { CachesDirectoryPath, downloadFile } from '@dr.pogodin/react-native-fs';

// Taxon the CV model (small_2) predicts for fixtures/fixture.jpg on both
// platforms: 58991, Portulaca oleracea. Update it when the model changes.
export const EXPECTED_TAXON_ID = 58991;

// Taxon the frame processor predicts when the Android emulator renders
// fixtures/fixture.jpg as its back camera (`-camera-back imagefile:`):
// 52764, Prunella vulgaris. It differs from EXPECTED_TAXON_ID because the
// emulator scales the portrait fixture up and center-crops it to the 4:3
// camera frame, so the model sees a different, blurrier part of the plant.
export const EXPECTED_CAMERA_TAXON_ID = 52764;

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
