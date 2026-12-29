// Use private V6 replay strokes in memory. Only report counts, never learner ink.
import assert from 'node:assert/strict';
import fs from 'node:fs';

export async function verifyForms(evaluate) {
  const labels = JSON.parse(fs.readFileSync('apps/mobile/public/assets/models/baybayin/v6-final/labels.json'));
  const mapping = labels.base_modifier_mapping;
  const source = fs.readFileSync(process.env.BAYA_CHARACTER_FORMS, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const samples = Object.groupBy(source.filter(x => x.variant === 'original'), x => x.target);
  const cases = [];
  for (const target of labels.classes.filter(id => id !== 'no_class')) {
    const [base, modifier] = mapping[target];
    const emit = (variant, lines) => cases.push({target, variant, lines});
    for (const sample of samples[target]) emit('original', sample.lines);
    if (modifier === 'none' || modifier === 'not_applicable') continue;
    for (const [other, [family, mark]] of Object.entries(mapping)) {
      if (family === base && other !== target) emit(mark === 'none' ? 'missing' : 'wrong', samples[other][0].lines);
    }
    // Select a drawing ending with a separate dot/dash or two cross strokes.
    const n = modifier === 'virama' ? 2 : 1;
    const lines = samples[target].map(s => s.lines).find(paths => paths.length > n &&
      paths.slice(-n).flat().every(([,y]) => modifier === 'above' ? y < .36 : y > .62));
    assert.ok(lines, 'No detachable mark for ' + target);
    const marks = lines.slice(-n);
    const dx = marks[0][0][0] > .5 ? -.23 : .23;
    emit('duplicate', [...lines, ...marks.map(l => l.map(([x,y]) => [x+dx,y]))]);
    emit('misplaced', [...lines.slice(0,-n), ...marks.map(l => l.map(([x,y]) => [x,1-y]))]);
  }
  assert.equal(cases.filter(c => c.variant !== 'original').length, 210);
  const results = [];
  for (let i=0; i<cases.length; i+=10) {
    results.push(...await evaluate('(' + assess.toString() + ')(' + JSON.stringify(cases.slice(i,i+10)) + ')'));
  }
  for (const [variant, rows] of Object.entries(Object.groupBy(results, r => r.variant))) {
    console.log(variant, rows.length, 'practice accepted', rows.filter(r=>r.practice).length,
      'quiz accepted', rows.filter(r=>r.quiz).length);
  }
  const valid = results.filter(r => r.variant === 'original');
  for (const mode of ['practice', 'quiz']) {
    const accepted = new Set(valid.filter(r => r[mode]).map(r => r.target));
    console.log(mode, accepted.size, 'classes recognized, retries', valid.filter(r => !r[mode]).map(r => r.target + ':' + r.reason));
    assert.equal(accepted.size, 59);
  }
  assert.deepEqual(results.filter(r => r.variant !== 'original' && (r.practice || r.quiz)), []);
}

async function assess(inputs) {
  const {api} = window;
  const geometry = {width:512,height:512};
  const results = [];
  for (const {target,variant,lines} of inputs) {
    const strokes = lines.map(line => line.map(([x,y]) => ({x,y})));
    const practice = await api.assessPracticeWriting(strokes,geometry,target);
    const quiz = await api.recognizeQuizWriting(strokes,geometry,target);
    results.push({target,variant,reason:typeof quiz === 'string' ? quiz : 'recognition',practice:practice.attempt?.result === 'valid',
      quiz:typeof quiz !== 'string' && !!api.assessQuizWriting(quiz,target).answer});
  }
  return results;
}
