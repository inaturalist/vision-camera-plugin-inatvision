import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = process.cwd();

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

describe('native score utils', () => {
  it('finds the top combined leaf score on Android', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-utils-'));
    try {
      run('javac', [
        '-d',
        dir,
        path.join(
          root,
          'android/src/main/java/com/visioncameraplugininatvision/MLUtils.java',
        ),
        path.join(root, 'src/__tests__/native/MLUtilsTest.java'),
      ]);
      run('java', ['-cp', dir, 'com.visioncameraplugininatvision.MLUtilsTest']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  (process.platform === 'darwin' ? it : it.skip)(
    'finds the top combined leaf score on iOS',
    () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-utils-'));
      const binary = path.join(dir, 'VCPMLUtilsTests');
      try {
        run('clang', [
          '-fmodules',
          '-fobjc-arc',
          '-framework',
          'Foundation',
          '-framework',
          'CoreML',
          '-framework',
          'Accelerate',
          '-I',
          path.join(root, 'ios/Classifier'),
          path.join(root, 'ios/Classifier/VCPMLUtils.m'),
          path.join(root, 'src/__tests__/native/VCPMLUtilsTests.m'),
          '-o',
          binary,
        ]);
        run(binary, []);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});
