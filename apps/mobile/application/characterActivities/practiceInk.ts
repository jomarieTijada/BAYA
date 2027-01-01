import type { StrokeData } from '../../content/writingEngine';
import { v8 } from '../../ml/bayaBundle';
import { canonicalTarget } from '../../ml/bayaClassLabels';
import { orderedParts } from '../../ml/shared/features';
import { pixelsOf, N } from '../../ml/shared/masks';
import { renderVector } from '../../ml/shared/vector';
import type { WritingCanvasGeometry } from '../../ml/writingRecognition';

export type HintBox = { x: number; y: number; width: number; height: number };
export type PracticeInk = { extras: HintBox[]; tinyEdge: boolean; placement?: string };

// Diagnostic only. Never delete ink, feed a crop back or change a grade.
export function inspectPracticeInk(target: string, strokes: StrokeData, size: WritingCanvasGeometry): PracticeInk | undefined {
  if (!v8) return;
  const expected = v8.modifiers[canonicalTarget(target)]?.expected;
  // Scale with the short side. This records contact, never an inferred palm or an exemption.
  const side = Math.min(size.width, size.height);
  const tinyEdge = strokes.some(line => line.length && line.every(p =>
    Math.hypot((p.x-line[0].x)*size.width,(p.y-line[0].y)*size.height) <= .05 * side) &&
    line.some(p => Math.min(p.x*size.width,(1-p.x)*size.width,p.y*size.height,(1-p.y)*size.height) <= .02 * side));
  if (!expected || expected === 'not_applicable') return { extras: [], tinyEdge };
  const { ink, bbox } = renderVector(strokes, size);
  const [body, ...rest] = orderedParts(pixelsOf(ink, 30));
  if (!body) return;
  const scale = Math.max(body.w, body.h);
  const unit = Math.max(bbox[2]-bbox[0], bbox[3]-bbox[1]) / v8.raster.span;
  const cx = (bbox[2]+bbox[0])/2, cy = (bbox[3]+bbox[1])/2;
  const marks = rest.filter(p => p.area >= 3 && Math.max(p.w,p.h) <= .61*scale &&
    p.area <= .63*body.area && Math.abs(p.y-body.y) >= .13*scale);
  // Reserve the most plausible expected component, even if it was drawn last.
  const fit = (p: typeof body) => expected === 'virama'
    ? Math.hypot(p.x-body.x-.45*scale, p.y-body.y-.48*scale)
    : Math.hypot(p.x-body.x, p.y-body.y+(expected==='above' ? .6 : -.6)*scale);
  const needed = expected !== 'none';
  marks.sort((a,b) => fit(a)-fit(b));
  const extras = marks.slice(needed ? 1 : 0).map(p => {
    const xs = p.pixels.map(n => n%N), ys = p.pixels.map(n => Math.floor(n/N));
    return {
      x: (cx + (Math.min(...xs)-N/2)*unit)/size.width,
      y: (cy + (Math.min(...ys)-N/2)*unit)/size.height,
      width: p.w*unit/size.width, height: p.h*unit/size.height,
    };
  });
  return { extras, tinyEdge, placement: needed && marks.length === 1 &&
    (marks[0].y < body.y) !== (expected === 'above') ? expected : undefined };
}
