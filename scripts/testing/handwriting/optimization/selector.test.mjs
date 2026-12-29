import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const snapshot=(...args)=>JSON.parse(JSON.parse(execFileSync(process.execPath,
  ['apps/mobile/scripts/select-model.mjs','--snapshot',...args],{stdio:['ignore','pipe','pipe']}))['ml/bayaActiveModel.json']);
const topology='ocr_validity_snn_ssim_spatial_topology';
test('versioned normalization has a distinct cache identity without changing shipped weights or active selection',()=>{
  const path='apps/mobile/ml/bayaActiveModel.json',before=readFileSync(path);
  const normal=snapshot('v6-final',topology);
  const trial=snapshot('v6-final',topology,'relative-pen-v2');
  assert.notEqual(trial.cacheKey,normal.cacheKey);
  assert.deepEqual(trial.sha256,normal.sha256);
  assert.equal(trial.capture,'relative-pen-v2');
  assert.deepEqual(readFileSync(path),before);
});
test('unsupported capture and baseline combinations fail closed',()=>{
  assert.throws(()=>snapshot('v6-final',topology,'unknown'));
  assert.throws(()=>snapshot('v6-final','ocr_validity_snn_ssim_spatial','relative-pen-v2'));
  assert.throws(()=>snapshot('v4','v4','relative-pen-v2'));
});
