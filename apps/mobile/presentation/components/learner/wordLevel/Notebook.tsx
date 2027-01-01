import type { FieldCache } from '../../../../application/wordRecognition/service';
import { playCue } from '../../../../application/audio/effects';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StrokeData } from '../../../../content/writingEngine';
import type { Target } from '../../../../content/wordLevel';
import { units } from '../../../../application/wordLevel/items';
import {
  capture,
  extend,
  inspect,
  keepMatched,
  type Fault,
  type Inspection,
  type Size,
} from '../../../../application/wordLevel/writing';
import { message } from '../../../../application/wordRecognition/feedback';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { WordPaper } from '../writing/WordPaper';
import { Tool } from '../writing/WordControls';
import { Model, s } from './Cards';

export function Notebook({ target, boxes, onBusyChange }: { target: Target; boxes: boolean; onBusyChange: (busy: boolean) => void }) {
  const { language } = useLocalization();
  const copy = (en: string, tl: string) => (language === 'tl' ? tl : en);
  const ids = units(target);
  const [width, setWidth] = useState(boxes ? Math.max(242, ids.length * 148) : 860);
  const [ink, setInk] = useState<StrokeData[]>([]);
  const [active, setActive] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [hint, setHint] = useState(boxes);
  const [pan, setPan] = useState(false);
  const [review, setReview] = useState<Inspection>();
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const cache = useRef<FieldCache>(new Map());
  const sizes = useRef<Size[]>([]);
  const faults = useRef<Fault[]>([]);
  const request = useRef<AbortController | null>(null);
  const scroller = useRef<ScrollView>(null);
  const offset = useRef(0);
  const visible = useRef(0);
  const disabled = busy || drawing;
  useEffect(() => { onBusyChange(disabled); }, [disabled, onBusyChange]);
  const hasInk = ink.some((strokes) => strokes?.length);
  useEffect(() => () => request.current?.abort(), []);
  function reset() {
    setConfirm(false);
    setReview(undefined);
    setNotice('');
  }
  function change(i: number, strokes: StrokeData) {
    reset();
    if (!strokes.length) faults.current[i] = undefined;
    setInk((prev) => {
      const next = prev.slice();
      next[i] = strokes;
      return next;
    });
  }
  async function analyze() {
    if (request.current || disabled || !hasInk) return;
    reset();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const input = capture(boxes, ink, sizes.current, faults.current, ids.length);
      const result = await inspect(input, target, controller.signal, cache.current);
      if (!controller.signal.aborted && result.reason !== 'technical') playCue(result.reason === 'correct' ? 'canvas' : 'incorrect');
      if (!controller.signal.aborted) setReview(result);
    } catch {
      if (!controller.signal.aborted) setNotice(message('technical', language));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const move = (direction: number) =>
    scroller.current?.scrollTo({
      x: Math.max(0, Math.min(width - visible.current, offset.current + direction * visible.current * 0.7)),
      animated: false,
    });
  return (
    <View style={[s.stack, styles.tools]}>
      <View style={s.row}>
        <Tool
          label={copy('Undo', 'Ibalik')}
          disabled={disabled || !ink[active]?.length}
          onPress={() => change(active, ink[active].slice(0, -1))}
        />
        <Tool
          label={copy('Clear all', 'Burahin lahat')}
          disabled={disabled || !hasInk}
          onPress={() => setConfirm(true)}
        />
        {boxes && (
          <Tool
            label={copy('Guide', 'Gabay')}
            disabled={disabled}
            selected={hint}
            onPress={() => setHint(!hint)}
          />
        )}
        <Tool
          label={copy('Draw', 'Sumulat')}
          selected={!pan}
          disabled={disabled}
          onPress={() => setPan(false)}
        />
        <Tool label={copy('Pan', 'Iusog')} selected={pan} disabled={disabled} onPress={() => setPan(true)} />
      </View>
      {confirm && (
        <View style={s.row}>
          <Tool label={copy('Keep ink', 'Huwag burahin')} onPress={() => setConfirm(false)} />
          <Tool
            label={copy('Erase entire page', 'Burahin ang buong pahina')}
            disabled={disabled}
            onPress={() => {
              faults.current = [];
              setInk([]);
              reset();
            }}
          />
        </View>
      )}
      <View style={styles.window}>
        <ScrollView
          ref={scroller}
          horizontal
          scrollEnabled={pan && !disabled}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          onLayout={(e) => {
            visible.current = e.nativeEvent.layout.width;
          }}
          onScroll={(e) => {
            offset.current = e.nativeEvent.contentOffset.x;
          }}
          scrollEventThrottle={16}
        >
          <View pointerEvents={pan ? 'none' : 'auto'} style={{ width, height: 214 }}>
            <WordPaper
              mode={boxes ? 'guided' : 'freehand'}
              ids={ids}
              copy={copy}
              hint={hint}
              busy={busy || pan}
              drawing={drawing}
              active={active}
              select={setActive}
              ink={ink}
              issues={[]}
              matched={[]}
              change={change}
              resize={(i, size) => {
                sizes.current[i] = size;
              }}
              setDrawing={setDrawing}
              fault={(i, issue) => {
                faults.current[i] = issue;
                setNotice(message(issue, language));
              }}
            />
            {!boxes && <View pointerEvents="none" style={styles.baseline} />}
          </View>
        </ScrollView>
      </View>
      <View style={s.row}>
        <Tool label={copy('← Left', '← Kaliwa')} disabled={disabled} onPress={() => move(-1)} />
        {!boxes && (
          <Tool
            label={copy('More paper', 'Haba pa')}
            disabled={disabled || width >= 4800}
            onPress={() => {
              const next = width + 340;
              change(0, extend(ink[0] ?? [], width, next));
              setWidth(next);
              requestAnimationFrame(() => scroller.current?.scrollToEnd({ animated: false }));
            }}
          />
        )}
        <Tool label={copy('Right →', 'Kanan →')} disabled={disabled} onPress={() => move(1)} />
        <Tool
          label={busy ? copy('Reading…', 'Binabasa…') : copy('Compare', 'Ihambing')}
          disabled={disabled || !hasInk}
          onPress={analyze}
        />
      </View>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {notice}
        </Text>
      )}
      {review && (
        <View style={s.stack}>
          <Text accessibilityLiveRegion="polite" style={s.heading}>
            {review.reason === 'correct'
              ? copy('That matches!', 'Tugma ang sulat!')
              : message(review.reason, language)}
          </Text>
          <Model target={target} />
          {review.review.some((r) => r.matched) && review.review.some((r) => !r.matched) && (
            <Tool
              label={copy('Keep matches and retry', 'Ulitin ang hindi tugma')}
              disabled={disabled}
              onPress={() => {
                setInk(keepMatched(ink, boxes, review));
                faults.current = [];
                reset();
              }}
            />
          )}
        </View>
      )}
      <Text style={s.body}>
        {copy('Writing practice only. No points.', 'Pagsasanay lang sa pagsulat. Walang puntos.')}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  tools: { gap: 5 },
  window: { width: '100%', height: 216 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
  baseline: { position: 'absolute', left: 4, right: 4, top: 148, borderTopWidth: 1, borderColor: '#D4BDA6' },
});
