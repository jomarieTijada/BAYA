import '../../test-utils/v6Selection';
import { compareReference, learnerFields } from '../handwritingShape';

const side = 160;
const embedding = Float32Array.of(1);
function rectangle(ink: Uint8Array, x: number, y: number, width: number, height: number) {
  for (let row = y; row < y + height; row++) {
    ink.fill(255, row * side + x, row * side + x + width);
  }
}

const reference = new Uint8Array(side * side);
rectangle(reference, 50, 36, 10, 85);

function compare(ink: Uint8Array) {
  return compareReference(learnerFields(ink), embedding, reference, [1], 0);
}

it('distinguishes an omitted or additional crossing from variation in arm length', () => {
  const single = reference.slice();
  rectangle(single, 30, 56, 50, 8);
  const double = single.slice();
  rectangle(double, 30, 87, 50, 8);
  const longer = double.slice();
  rectangle(longer, 78, 87, 18, 8);
  const assess = (ink: Uint8Array, ref: Uint8Array) =>
    compareReference(learnerFields(ink), embedding, ref, [1], 0);
  expect(assess(single, double).missingBranch).toBe(true);
  expect(assess(double, single).extraBranch).toBe(true);
  expect(assess(longer, double)).toMatchObject({passed: true, extraBranch: false, missingBranch: false});
});

it('does not infer an isolated extra mark from a connected change that exceeds the residual fraction', () => {
  const longer = reference.slice();
  rectangle(longer, 57, 78, 73, 9);
  expect(compare(longer)).toMatchObject({ passed: false, reason: 'shape', isolatedExtra: false });
});

it('identifies a wholly unmatched separate mark without counting a matching disconnected component as extra', () => {
  const marked = reference.slice();
  rectangle(marked, 106, 58, 15, 30);
  expect(compare(marked)).toMatchObject({ passed: false, isolatedExtra: true });
  expect(compareReference(learnerFields(marked), embedding, marked, [1], 0)).toMatchObject({
    passed: true,
    isolatedExtra: false,
    isolatedMissing: false,
  });
});

const local = (ink: Uint8Array, ref = reference) =>
  compareReference(learnerFields(ink, true, true), embedding, ref, [1], 0, 'ocr_snn_ssim_local').local;

it('looks for a significant break within the same reference body and allows a small gap', () => {
  const cut = (height: number) => {
    const ink = reference.slice();
    for (let row = 70; row < 70 + height; row++) ink.fill(0, row * side, (row + 1) * side);
    return ink;
  };
  expect(local(cut(6))?.broken).toBe(false);
  expect(local(cut(18))?.broken).toBe(true);
  expect(local(cut(18), cut(18))?.broken).toBe(false);
  expect(compare(cut(18)).local).toBeUndefined();
});

it('keeps a detached mark separate and tolerates a scaled band', () => {
  const marked = reference.slice();
  rectangle(marked, 52, 15, 6, 6);
  expect(local(marked, marked)?.broken).toBe(false);
  const band = new Uint8Array(side * side);
  rectangle(band, 20, 60, 120, 32);
  const smaller = new Uint8Array(side * side);
  rectangle(smaller, 35, 64, 90, 24);
  const flat = new Uint8Array(side * side);
  rectangle(flat, 20, 72, 120, 8);
  expect(local(smaller, band)?.depthLoss).toBe(0);
  expect(local(flat, band)?.depthLoss).toBe(24);
});
