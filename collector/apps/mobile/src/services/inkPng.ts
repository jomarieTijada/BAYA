import { Skia, ImageFormat, PaintStyle, StrokeCap, StrokeJoin } from '@shopify/react-native-skia';
import type { InkGeometry } from './geometry';

// Both raw and normalized rasters come from the same recorded ink. This renderer
// has no access to the visible surface, glyph assets, crosshairs or labels.
export function inkPng({ strokes, width, height, strokeWidth }: InkGeometry): Uint8Array {
  const pixelWidth = Math.max(1, Math.round(width));
  const pixelHeight = Math.max(1, Math.round(height));
  const surface = Skia.Surface.Make(pixelWidth, pixelHeight);
  if (!surface) throw Error('Could not allocate handwriting surface');
  const paint = Skia.Paint();
  const path = Skia.Path.Make();
  try {
    const canvas = surface.getCanvas();
    canvas.clear(Skia.Color('white'));
    canvas.scale(pixelWidth / width, pixelHeight / height);
    paint.setColor(Skia.Color('black'));
    paint.setAntiAlias(true);
    paint.setStrokeWidth(strokeWidth);
    paint.setStrokeCap(StrokeCap.Round);
    paint.setStrokeJoin(StrokeJoin.Round);
    paint.setStyle(PaintStyle.Fill);
    for (const { points } of strokes) {
      if (!points.length) throw Error('Missing stroke coordinates');
      const { x, y } = points[0];
      if (points.every(p => p.x === x && p.y === y)) {
        canvas.drawCircle(x, y, strokeWidth / 2, paint);
        continue;
      }
      path.moveTo(x, y);
      for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y);
    }
    paint.setStyle(PaintStyle.Stroke);
    canvas.drawPath(path, paint);
    surface.flush();
    const image = surface.makeImageSnapshot();
    try {
      const bytes = image.encodeToBytes(ImageFormat.PNG);
      if (!bytes?.length) throw Error('PNG encoding failed');
      return bytes;
    } finally {
      image.dispose();
    }
  } finally {
    path.dispose();
    paint.dispose();
    surface.dispose();
  }
}
