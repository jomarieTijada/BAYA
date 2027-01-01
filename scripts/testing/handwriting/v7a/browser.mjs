import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const id = process.argv[2] ?? 'v7a-standard';
const tag = process.env.BAYA_REPLAY_TAG ?? id;
const model = JSON.parse(
  execFileSync(process.execPath, [
    'apps/mobile/scripts/select-model.mjs',
    '--snapshot',
    id,
    ...process.argv.slice(3),
  ]),
);
writeFileSync('tmp/v7a-check/' + tag + '.json', model['ml/bayaActiveModel.json']);
await build({
  plugins: [
    {
      name: 'snapshot',
      setup(builder) {
        builder.onLoad({ filter: /baya(Bundle\.ts|ActiveModel\.json)$/ }, ({ path: file }) => ({
          contents: model['ml/' + path.basename(file)],
          loader: file.endsWith('.ts') ? 'ts' : 'json',
        }));
      },
    },
  ],
  stdin: {
    contents: `export * from './apps/mobile/ml/writingRecognition';
export * from './apps/mobile/ml/bayaPreprocessing';
export * from './apps/mobile/ml/bayaModel';
export * from './apps/mobile/ml/bayaClassLabels';
export {renderVector} from './apps/mobile/ml/shared/vector';
export {compareStandard} from './apps/mobile/ml/v7a/score';
export {reference} from './apps/mobile/ml/modelAssets';
export {reference_embeddings} from './apps/mobile/ml/bayaBundle';
export {assessRecognition} from './apps/mobile/ml/recognitionReliability';
export {recognizeWord} from './apps/mobile/application/wordRecognition/service';
export {assessPracticeWriting} from './apps/mobile/application/characterActivities/writingAssessment';
${id === 'v8' ? "export { compareV8 } from './apps/mobile/ml/v8/score'; export { modifier } from './apps/mobile/ml/v8/modifier';" : ''}
export {recognizeQuizWriting} from './apps/mobile/application/characterActivities/quizWriting';`,
    resolveDir: process.cwd(),
  },
  resolveExtensions: ['.web.ts', '.ts', '.js', '.json'],
  bundle: true,
  format: 'iife',
  globalName: 'app',
  loader: { '.png': 'empty' },
  platform: 'browser',
  target: 'es2022',
  define: {
    __DEV__: 'false',
    'process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER': JSON.stringify(process.env.BAYA_WORKER ?? '0'),
  },
  outfile: 'tmp/v7a-check/' + tag + '.js',
});
