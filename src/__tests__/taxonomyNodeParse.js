import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = process.cwd();

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

describe('taxonomy CSV node parsers', () => {
  it('reads the createTaxonomy CSV on Android', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taxonomy-node-'));
    try {
      run('javac', [
        '-d',
        dir,
        path.join(
          root,
          'android/src/main/java/com/visioncameraplugininatvision/Node.java',
        ),
        path.join(root, 'src/__tests__/native/NodeTest.java'),
      ]);
      run('java', ['-cp', dir, 'com.visioncameraplugininatvision.NodeTest']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  (process.platform === 'darwin' ? it : it.skip)(
    'reads the createTaxonomy CSV on iOS',
    () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taxonomy-node-'));
      const binary = path.join(dir, 'VCPNodeTests');
      try {
        run('clang', [
          '-fmodules',
          '-fobjc-arc',
          '-framework',
          'Foundation',
          '-I',
          path.join(root, 'ios/Classifier'),
          path.join(root, 'ios/Classifier/VCPNode.m'),
          path.join(root, 'src/__tests__/native/VCPNodeTests.m'),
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
