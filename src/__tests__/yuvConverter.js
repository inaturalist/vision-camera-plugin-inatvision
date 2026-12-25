import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = process.cwd();

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

// The conversion of camera frames on Android is compiled and run outside of
// the app. The cases are in src/__tests__/native/YuvConverterTest.java.
describe('YUV to RGB conversion of frames', () => {
  it('converts every part of planar and semi-planar images on Android', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yuv-converter-'));
    try {
      run('javac', [
        '-d',
        dir,
        path.join(
          root,
          'android/src/main/java/com/visioncameraplugininatvision/YuvConverter.java',
        ),
        path.join(root, 'src/__tests__/native/YuvConverterTest.java'),
      ]);
      run('java', [
        '-cp',
        dir,
        'com.visioncameraplugininatvision.YuvConverterTest',
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
