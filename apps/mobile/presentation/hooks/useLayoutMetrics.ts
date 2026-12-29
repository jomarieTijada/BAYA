import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useResponsiveLayout } from './useResponsiveLayout';

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/** The available space includes the gaps between items, never the outer gutters. */
export function fitColumns(space: number, minimum: number, gap: number, count: number) {
  const columns = clamp(Math.floor((space + gap) / (minimum + gap)), 1, Math.max(1, count));
  return { columns, itemWidth: Math.max(0, (space - (columns - 1) * gap) / columns) };
}

/** Logical units. Leave font scaling to the OS and budget more room for large text. */
export function layoutMetrics(width: number, height: number, fontScale = 1) {
  const scale = Math.max(1, fontScale || 1);
  const unit = Math.min(width, height) / scale;
  const gap = Math.round(clamp(unit / 55, 5, 14));
  const inset = Math.round(clamp(unit / 40, 6, 20));
  const body = Math.round(clamp(unit / 34, 13, 16));
  const heading = body + Math.round(clamp(unit / 135, 2, 5));
  const control = Math.round(clamp(unit / 9, 36, 48));
  const chars = (length: number) => Math.ceil(length * body * scale * 0.55);
  const short = height < control * 13 * scale;
  const compact = short || width < chars(80);
  return { width, height, scale, gap, inset, body, heading, control, short, compact, chars };
}

export function useLayoutMetrics() {
  const { width, height, fontScale } = useResponsiveLayout();
  return layoutMetrics(width, height, fontScale);
}

/** Measure the actual container after safe areas, scrollbars and parent padding. */
export function useContentWidth(estimate: number) {
  const [measured, setMeasured] = useState(0);
  const measure = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const width = Math.floor(nativeEvent.layout.width);
    if (width > 0) setMeasured(width);
  }, []);
  return [measured || Math.max(1, estimate), measure] as const;
}
