import {strokeCases} from './stroke-cases.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const policy = JSON.parse(fs.readFileSync('apps/mobile/public/assets/models/baybayin/similarity_policy.json'));
const strict = policy.validation_metrics.ocr_snn_ssim_spatial;
const fusion = policy.validation_metrics.ocr_snn_ssim;

// Compare on identical captured ink. These counterfactuals never affect grading.
function comparePolicies({target, label, refs}) {
  const component = refs.every(r => r.extraComponent);
  const oldBranch = refs.every(r => r.extraBranch && r.attachedEnds >= r.referenceAttachedEnds + 2);
  const defect = component || refs.every(r => r.extraBranch) || refs.every(r => r.missingBranch);
  const passes = ({threshold, spatial_limits}, veto) => label === target && !veto &&
    refs.some(r => r.fusion >= threshold && Object.entries(spatial_limits ?? {}).every(([k,v]) => r[k] <= v));
  return {
    strictPrevious: passes(strict, component || oldBranch),
    calibratedPrevious: passes(policy.selected_policy, component || oldBranch),
    fusionPrevious: passes(fusion, component || oldBranch),
    strictRevised: passes(strict, defect),
    fusionRevised: passes(fusion, defect),
  };
}

// Coordinates are in the source screenshot crop, before capture and normalization.
// All derivatives of one base stay in the same split.
const groups = [
  ['development', 'mobile-variation-1', 'a', {
    'third bar': [[[96, 88], [128, 88]]],
    'right bar': [[[139, 63], [164, 64]]],
    'attached cross': [[[140, 71], [171, 72]], [[162, 65], [162, 80]]],
  }],
  ['development', 'historical-e_i', 'e_i'],
  ['development', 'historical-o_u', 'o_u'],
  ['development', 'mobile-a-clean', 'a', {
    'third bar': [[[99, 74], [125, 75]]],
    'right bar': [[[136, 57], [159, 56]]],
    'detached cross': [[[152, 80], [166, 81]], [[158, 73], [160, 88]]],
  }],
  ['development', 'historical-a', 'a'],
  ['development', 'mobile-variation-4', 'o_u'],
  ['development', 'historical-ba', 'ba', {
    'outer branch': [[[156, 99], [177, 88]]],
    'vertical branch': [[[138, 80], [140, 59]]],
    'attached loop': [[[100, 148], [103, 158], [111, 162], [117, 157], [111, 147], [100, 148]]],
  }],
  ['development', 'historical-be_bi', 'be_bi'],
  ['development', 'historical-b', 'b'],
  ['development', 'valid-kudlit', 'be_bi', {'duplicate dot': [[[94, 23], [96, 23]]]}],
  ['development', 'valid-virama', 'b'],
  ['development', 'phone-7', 'e_i', {}, false],
  ['development', 'missing-kudlit', 'be_bi', {}, false],
  ['development', 'wrong-kudlit', 'be_bi', {}, false],
  ['development', 'wrong-virama', 'b', {}, false],
  ['development', 'mobile-variation-3', 'a', {}, false],
];

export async function replayStructure(evaluate) {
  await evaluate(`window.submitStructure = async (target, strokes, geometry) => {
    const predictions = await api.recognizeWriting(strokes, geometry, 1, {expectedCharacter: target});
    const top = predictions[0];
    const guided = api.canAwardWritingMastery({strokes, geometry, target, decision: api.assessRecognition(predictions)});
    const quiz = api.isValidWritingResult(target, predictions);
    if (guided !== quiz) throw Error('Inconsistent guided and independent result');
    const baseline = top.label === target && lastComparison.references.some(ref => ref.passed);
    return {target, accepted: guided, baseline, label: top.label, probability: top.probability, reason: top.shape.reason,
      refs: lastComparison.references.map(({referenceIndex, fusion, extra_fraction, missing_fraction, extra_span, missing_span,
        passed, extraBranch, extraComponent, missingBranch, attachedEnds, referenceAttachedEnds}) =>
        ({referenceIndex, fusion, extra_fraction, missing_fraction, extra_span, missing_span, passed,
          extraBranch, extraComponent, missingBranch, attachedEnds, referenceAttachedEnds}))};
  }`);
  const results = [];
  for (const [split, file, target, defects = {}, valid = true] of groups) {
    await evaluate(`(async () => {
      const image = await mask('/fixture/${file}.png');
      window.side = image.width;
      window.base = strokesFrom(skeleton(image.ink, side), side, {width:side,height:side});
    })()`);
    const variants = {original: [], ...defects};
    if (file === 'mobile-a-clean') {
      const {left,right,top,bottom} = await evaluate('strokeBox(base, side)');
      for (const [amplitude,dy] of [[4,0],[6,-8],[6,8]]) {
        const line = [];
        const y = Math.round((top+bottom)/2) + dy;
        for (let x = left - 6; x <= right + 6; x += 2) line.push([x,y + amplitude * Math.sin(x/12)]);
        variants['wave ' + dy] = [line];
      }
    }
    for (const [variant, marks] of Object.entries(variants)) {
      const result = await evaluate(`submitStructure('${target}', [...base, ...${JSON.stringify(marks)}.map(line =>
        line.map(([x,y]) => ({x,y})))].map(line => line.map(({x,y}) => ({x:x/side,y:y/side}))), {width:side,height:side})`);
      results.push({split, file, variant, valid: valid && variant === 'original', ...result});
    }
  }
  // Two separate recording sessions. Variants are paired with their own original.
  for (const {sample,target,variant,strokes} of strokeCases()) {
      const result = await evaluate(`submitStructure('${target}', ${JSON.stringify(strokes)}, {width:256,height:256})`);
      results.push({split:'legacy', file:target + '-' + sample, variant, valid:variant === 'original', ...result});
  }
  if (process.env.BAYA_REPLAY_STROKES) {
    const corpus = JSON.parse(fs.readFileSync(process.env.BAYA_REPLAY_STROKES, 'utf8'));
    for (const {target, strokes, geometry} of corpus) {
      const result = await evaluate(`submitStructure(${JSON.stringify(target)}, ${JSON.stringify(strokes)}, ${JSON.stringify(geometry)})`);
      results.push({split:'additional', file:target, variant:'original', ...result});
    }
  }
  for (const row of results) Object.assign(row, comparePolicies(row));
  if (process.env.BAYA_REPLAY_REPORT) fs.writeFileSync(process.env.BAYA_REPLAY_REPORT, JSON.stringify(results, null, 2));
  const cases = results.filter(r => r.split !== 'additional');
  const connected = cases.filter(r => /^(third bar|right bar|attached |outer |vertical |diagonal |wave )/.test(r.variant));
  const missing = cases.filter(r => r.file === 'missing-kudlit' || r.variant.startsWith('missing '));
  const valid = cases.filter(r => r.valid), malformed = cases.filter(r => !r.valid);
  console.table([...Object.keys(comparePolicies(cases[0])), 'accepted'].map(method => {
    const rate = (rows, pass) => rows.filter(r => r[method] === pass).length + '/' + rows.length;
    return {method, validAccepted:rate(valid,true), validRejected:rate(valid,false),
      malformedAccepted:rate(malformed,true), connectedRejected:rate(connected,false), missingRejected:rate(missing,false)};
  }));
  assert.deepEqual(cases.filter(r => r.valid !== r.accepted).map(r => [r.file, r.variant]), [],
    'Unexpected result on a development or previously examined recording');
  return results;
}
