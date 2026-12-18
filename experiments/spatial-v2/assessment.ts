/** Local research runtime. This entry point has no grading or persistence dependency. */
import * as rt from '@litertjs/core';
import labels from '../../ml/models/resnet18-spatial-v2/labels.json';
import preprocessing from '../../ml/models/resnet18-spatial-v2/preprocessing.json';
import policy from '../../ml/models/resnet18-spatial-v2/geometry_policy.json';
import validity from '../../ml/models/resnet18-spatial-v2/evidence/validity_conversion_check.json';
import {decodeSpatialHeads, type SpatialHeads} from './outputs';
import {preprocessBayaImageWithTransform, type RgbaImage} from './preprocessing';
import {validWritingCanvas} from '../../apps/mobile/content/writingCanvasValidation';
import {captureWritingRgba, CAPTURE_SIZE, type WritingCanvasGeometry} from '../../apps/mobile/ml/writingRecognition';
import type {StrokeData} from '../../apps/mobile/content/writingEngine';
import lexicon from '../../ml/models/resnet18-spatial-v2/word_lexicon_provisional.json';
import {segment, cropGroup, previewMethod} from '../../apps/mobile/modules/wordRecognition/segmentation';
import {geometry, referenceFields} from './geometry';

const root = '/candidate/';
const size = preprocessing.input_size;
const shape = [1, preprocessing.input_channels, size, size];
const spatialWidths = [labels.classes.length, labels.bases.length, labels.modifiers.length, 2, 4];

async function compile(file: string, digest: string, widths: number[]) {
  const response = await fetch(root + file, {integrity:'sha256-' + digest});
  if (!response.ok) throw Error('Candidate model unavailable: ' + file);
  const model = await rt.loadAndCompile(new Uint8Array(await response.arrayBuffer()), {accelerator:'wasm'});
  const inputs = model.getInputDetails(), outputs = model.getOutputDetails();
  if (inputs.length !== 1 || inputs[0].name !== 'args_0' || inputs[0].dtype !== 'float32' ||
      String(inputs[0].shape) !== String(shape) || outputs.length !== widths.length ||
      !widths.every((w,i) => outputs.some(o => o.name === 'output_'+i && o.dtype === 'float32' && String(o.shape) === '1,'+w))) {
    model.delete();
    throw Error('Incompatible tensor contract: ' + file);
  }
  return model;
}

let runtime: ReturnType<typeof rt.loadLiteRt> | undefined;
async function load() {
  runtime ??= rt.getGlobalLiteRtPromise() ?? rt.loadLiteRt('/litert/2.6.0/').catch(error => { runtime = undefined; throw error; });
  await runtime;
  const spatial = await compile('BAYA_ResNet18_spatial.tflite','CI6rrWWmdRAiekRQXs9c2rtW2mwOOmTCuBOMtkTB6zk=',spatialWidths);
  try {
    const quality = await compile('BAYA_ResNet18_validity.tflite','it5J5doG4VbPgNeB0aRHocK8jaOkZryF/EEELk+aI04=',[1]);
    return {spatial,quality};
  } catch (error) { spatial.delete(); throw error; }
}

async function run(model: rt.CompiledModel, input: rt.Tensor) {
  const outputs = await model.run(input);
  try {
    const details = model.getOutputDetails();
    return await Promise.all(outputs.map(async (_,i) => {
      const tensor = outputs[details.findIndex(o => o.name === 'output_'+i)];
      const cpu = await tensor.moveTo('wasm');
      try {
        const data = new Float32Array(cpu.toTypedArray() as Float32Array);
        if (!data.every(Number.isFinite)) throw Error('Non-finite inference output');
        return data;
      } finally { if (!cpu.deleted) cpu.delete(); }
    }));
  } finally { outputs.forEach(t => { if (!t.deleted) t.delete(); }); }
}

async function loadReferences(label: string) {
  const index: Record<string,string[]> = await (await fetch(root+'references.json')).json();
  if (!Object.hasOwn(index,label) || !index[label].length) throw Error('Missing reference templates');
  const masks = await Promise.all(index[label].map(async name => {
    const res = await fetch(root+'reference_templates/'+label+'/'+name);
    if (!res.ok) throw Error('Reference unavailable');
    const bitmap = await createImageBitmap(await res.blob());
    try {
      if (bitmap.width !== size || bitmap.height !== size) throw Error('Unexpected reference dimensions');
      const canvas = new OffscreenCanvas(size,size);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap,0,0);
      const {data} = ctx.getImageData(0,0,size,size);
      return Uint8Array.from({length:size*size},(_,i) => Number(data[4*i] === 0));
    } finally { bitmap.close(); }
  }));
  return referenceFields(masks,size,policy.alignment_shift_px);
}

let sessions: ReturnType<typeof load> | undefined;
let cached: {label:string; fields:Awaited<ReturnType<typeof loadReferences>>} | undefined;
let queue: Promise<unknown> = Promise.resolve();

export function assessImage(image: RgbaImage, expected?: string) {
  const {imageData,mask} = preprocessBayaImageWithTransform(image,preprocessing,policy.mask_ink_threshold);
  const task = queue.then(async () => {
    sessions ??= load().catch(error => { sessions = undefined; throw error; });
    const {spatial,quality} = await sessions;
    const input = new rt.Tensor(imageData,shape);
    try {
      const values = await run(spatial,input);
      const heads = Object.fromEntries(labels.output_order.map((name,i) => [name,values[i]])) as SpatialHeads;
      const prediction = decodeSpatialHeads(heads,labels);
      const [logit] = await run(quality,input);
      const validityScore = 1/(1+Math.exp(-logit[0]));
      const result = {prediction,validityScore};
      if (expected === undefined) return {...result, decision:'recognition-only' as const};
      if (!labels.classes.includes(expected)) throw Error('Unknown target');
      if (validityScore < validity.threshold) return {...result,decision:'retry' as const};
      if (prediction.primary.label !== expected) return {...result,decision:'different-character' as const};
      if (cached?.label !== expected) cached = {label:expected,fields:await loadReferences(expected)};
      const g = geometry(mask!,size,cached.fields,policy.tolerance_px);
      const passed = g.precision >= policy.min_precision && g.coverage >= policy.min_coverage &&
        g.extra_component_fraction <= policy.max_extra_component_fraction && g.chamfer_px <= policy.max_chamfer_px;
      return {...result,geometry:g,decision:passed ? 'accepted' as const : 'retry' as const};
    } finally { input.delete(); }
  });
  queue = task.catch(() => {});
  return task;
}

export function assessCanvas(strokes: StrokeData, canvas: WritingCanvasGeometry, expected?: string) {
  if (!validWritingCanvas(strokes,canvas)) throw Error('Write a visible character and try again.');
  return assessImage({width:CAPTURE_SIZE,height:CAPTURE_SIZE,data:captureWritingRgba(strokes,canvas)},expected);
}

/** Segment freely written words before decoding. The lexicon never changes raw predictions. */
export async function recognizeWordImage(image: RgbaImage, strokes: StrokeData = []) {
  const parts = segment(image,previewMethod,strokes);
  const tokens = [];
  for (let i = 0; i < parts.groups.length; i++) {
    const group = parts.groups[i];
    if (group.kind === 'degenerate-crop' || group.kind === 'possible-noise') {
      tokens.push(null);
      continue;
    }
    const result = await assessImage(cropGroup(image,parts,i));
    tokens.push(result.validityScore >= validity.threshold ? result.prediction.primary.label : null);
  }
  const glyphs: Record<string,string | null> = lexicon.glyphs;
  return {tokens, glyphs:tokens.map(token => token === null ? '?' : glyphs[token] ?? '[' + token + ']').join(''), reasons:parts.reasons};
}
