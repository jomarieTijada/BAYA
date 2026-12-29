// Offline, transient V6 renderer for V7 training. The app's source and selection stay unchanged.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { build } from 'esbuild';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = 'apps/mobile/ml/';
const active = JSON.parse(readFileSync(root + 'bayaActiveModel.json'));
if (active.id !== 'v6-final' || active.capture !== 'collector-train-medians-v1')
  throw Error('This preparation workflow expects the V6 collector capture contract.');

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `export {prepareBayaInputs, rasterPenWidth} from "./apps/mobile/ml/writingRecognition";
               export {validWritingCanvas} from "./apps/mobile/content/writingCanvasValidation";`,
  },
  // Instrument only the controlled pen factor in this disposable bundle.
  plugins: [{
    name: 'training-pen', setup(builder) {
      builder.onLoad({filter:/writingRecognition\.ts$/}, args => {
        const code = readFileSync(args.path, 'utf8');
        const marker = 'return isV6 ? V6_PEN_WIDTH :';
        if (code.split(marker).length !== 2 ||
            !code.includes('const V6_PATH_EXTENT = 123.4;')) throw Error('Check capture parity before training');
        return {loader:'ts', contents:code.replace(marker,'return isV6 ? V6_PEN_WIDTH * window.pen :')};
      });
    }
  }],
  define: { __DEV__: 'false' }, resolveExtensions:['.web.ts','.ts','.js','.json'],
  loader:{'.png':'empty'}, bundle:true, platform:'browser', format:'esm', write:false,
});
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const page = await browser.newPage();
  await page.route('**/*', route => route.abort());
  // Use a blob ESM import to retain the actual exported bindings.
  await page.evaluate(async source => {
    const url = URL.createObjectURL(new Blob([source], { type:'text/javascript' }));
    try { window.capture = await import(url); } finally { URL.revokeObjectURL(url); }
  }, outputFiles[0].text);
  const batches = createInterface({input:process.stdin, crlfDelay:Infinity});
  for await (const line of batches) {
    const rendered = await page.evaluate(rows => rows.map(({width,height,strokes,weight}) => {
      window.pen = weight;
      if (![.9, 1, 1.1].includes(weight)) throw Error('Unregistered pen factor');
      const paths = strokes.map(s => s.map(([x,y])=>({x,y})));
      if (window.capture.rasterPenWidth(paths, {width,height}) !== 7.2 * weight)
        throw Error('Expected frozen collector pen width');
      if (!window.capture.validWritingCanvas(paths, {width,height})) throw Error('Invalid input geometry');
      const {ink} = window.capture.prepareBayaInputs(paths, {width,height});
      return btoa(String.fromCharCode(...ink));
    }), JSON.parse(line));
    process.stdout.write(JSON.stringify(rendered) + '\n');
  }
} finally {
  await browser.close();
}
