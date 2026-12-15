import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = process.cwd();

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

(process.platform === 'darwin' ? describe : describe.skip)(
  'iOS prediction error propagation',
  () => {
    it('returns NSErrors for taxonomy, geomodel, and score failures', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcp-pipeline-'));
      const binary = path.join(dir, 'VCPPipelineTests');
      const classifier = path.join(root, 'ios/Classifier');
      try {
        run('clang', [
          '-fmodules',
          '-fobjc-arc',
          '-framework',
          'Foundation',
          '-framework',
          'Accelerate',
          '-framework',
          'CoreML',
          '-framework',
          'CoreGraphics',
          '-I',
          classifier,
          path.join(classifier, 'VCPNode.m'),
          path.join(classifier, 'VCPPrediction.m'),
          path.join(classifier, 'VCPTaxonomy.m'),
          path.join(classifier, 'VCPMLUtils.m'),
          path.join(classifier, 'VCPGeomodel.m'),
          path.join(root, 'src/__tests__/native/VCPPipelineTests.m'),
          '-o',
          binary,
        ]);
        run(binary, []);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  },
);
