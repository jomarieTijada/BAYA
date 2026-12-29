import test from 'node:test';
import assert from 'node:assert/strict';
import {compose, score} from './words.mjs';

const sample = target => ({target, lines: [[[.2,.2],[.3,.6],[.5,.8]], [[.25,.1]]]});
const sources = ['ba','ta','la'].map(sample);
test('late marks change stroke order without changing character ownership or geometry', () => {
  const c = compose(sources,'late');
  assert.deepEqual(c.owners, [[0,3],[1,4],[2,5]]);
  assert.deepEqual(c.input.field.strokes[3], compose(sources,'freehand').input.field.strokes[1]);
  assert.deepEqual(compose(sources,'missing').expected, ['ba','ta','la']);
  assert.equal(compose(sources,'missing').owners.length,2);
  assert.equal(compose(sources,'extra').owners.length,4);
});

test('coverage, stroke membership, unresolved positions and actual grading stay independent', () => {
  const c = compose(sources,'late');
  const segments = c.owners.map((strokeIds,i)=>({strokeIds, validatedToken:c.expected[i]}));
  const r = {segments,grade:'uncertain'};
  assert.equal(score(c,r).exact,1);
  assert.equal(score(c,r).correct,0);
  segments[1].validatedToken=null;
  assert.equal(score(c,r).edits,1);
  assert.equal(score(c,r).exact,0);
  assert.equal(score(c,r).abstained,1);
  assert.equal(score(c,r).segmented,1);
  [segments[1].strokeIds,segments[2].strokeIds]=[segments[2].strokeIds,segments[1].strokeIds];
  assert.equal(score(c,r).segmented,0);
  assert.equal(score(c,r).covered,1);
  segments.push(segments[0]);
  assert.equal(score(c,r).covered,0);
  assert.equal(score(c,r).edits,2);
});
