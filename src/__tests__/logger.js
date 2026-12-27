import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = process.cwd();

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

// The logger of Android is compiled and run outside of the app. The cases are in
// src/__tests__/native/LoggerTest.java.
describe('logger', () => {
  it('passes the log lines to the listeners on Android', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logger-'));
    try {
      run('javac', [
        '-d',
        dir,
        path.join(
          root,
          'android/src/main/java/com/visioncameraplugininatvision/Logger.java',
        ),
        path.join(root, 'src/__tests__/native/LoggerTest.java'),
      ]);
      run('java', ['-cp', dir, 'com.visioncameraplugininatvision.LoggerTest']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
