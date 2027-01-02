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
import { AppButton } from '../../ui/AppButton';
import { Colors } from '../../../../constants/theme';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { Face, Model, s } from './Cards';

export function Notebook({ target, boxes, instruction, onBusyChange }: { target: Target; instruction: string; boxes: boolean; onBusyChange: (busy: boolean) => void }) {
  const { language } = useLocalization();
  const copy = (en: string, tl: string) => (language === 'tl' ? tl : en);
  const ids = units(target);
  const { width: screenWidth, height, gap, body, compact } = useLayoutMetrics();
  const stacked = screenWidth < 540 && screenWidth < height;
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  // Ink coordinates are normalized. Preserve the paper aspect ratio once writing starts.
  const [paperAspect, setPaperAspect] = useState(0);
  const width = paperAspect ? Math.round(paperAspect * viewport.height) : viewport.width;
  const overflow = width > viewport.width + 1;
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
  const scrollToEnd = useRef(false);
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
    if (!boxes && strokes.length && !paperAspect && viewport.height) setPaperAspect(width / viewport.height);
    if (faults.current[i]) setNotice(message(faults.current[i], language));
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
      x: Math.max(0, Math.min(width - viewport.width, offset.current + direction * viewport.width * 0.7)),
      animated: false,
    });
  function morePaper() {
    const next = Math.min(4800, width + Math.round(viewport.width * 0.7));
    change(0, extend(ink[0] ?? [], width, next));
    scrollToEnd.current = true;
    setPaperAspect(next / viewport.height);
  }
  function erase() {
    faults.current = [];
    setInk([]);
    setActive(0);
    setPan(false);
    setPaperAspect(0);
    reset();
  }
  const compare = busy ? copy('Reading…', 'Binabasa…') : copy('Compare', 'Ihambing');
  const retry = review && review.review.some(r => r.matched) && review.review.some(r => !r.matched);
  const sideTools = boxes && ids.length === 2 && screenWidth >= 640 && height < 440;
  const smallTools = !sideTools && (viewport.width < 540 || overflow);
  return (
    <View style={[styles.page, { padding: gap, gap }, stacked && styles.stacked]}>
      <View style={[styles.panel, { padding: gap, gap }, stacked && styles.top]}>
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.info, { gap: compact ? 3 : gap }]}>
          <Text style={[s.heading, styles.target]}>{target}</Text>
          <Text accessibilityLiveRegion="polite" style={[s.body, { fontSize: body, lineHeight: body + 4 }]}>
            {notice || (review ? review.reason === 'correct'
              ? copy('That matches!', 'Tugma ang sulat!')
              : message(review.reason, language) : instruction)}
          </Text>
          {!review && !notice && <Text style={styles.note}>
            {copy('Writing practice only. No points.', 'Pagsasanay lang sa pagsulat. Walang puntos.')}
          </Text>}
          {review && (compact
            ? <Face tile={{ glyphs: ids }} size={Math.min(40, Math.floor((screenWidth * (stacked ? .8 : .26) - 12) / ids.length))} />
            : <Model target={target} compact />)}
        </ScrollView>
        {retry ? (
          <Tool label={copy('Keep matches and retry', 'Ulitin ang hindi tugma')} disabled={disabled}
            onPress={() => {
              setInk(keepMatched(ink, boxes, review));
              faults.current = [];
              reset();
            }} />
        ) : (
          <AppButton compact pill label={compare} accessibilityLabel={compare} icon="check"
            disabled={disabled || !hasInk || confirm} onPress={analyze} />
        )}
      </View>
      <View style={[styles.panel, styles.workspace, { padding: gap, gap }, sideTools && styles.sideWorkspace]}>
        <View style={[styles.tools, sideTools && styles.sideTools]} testID="notebook-tools">
          {confirm ? <>
            <Tool label={copy('Keep ink', 'Huwag burahin')} style={styles.confirm} onPress={() => setConfirm(false)} />
            <Tool label={copy('Erase entire page', 'Burahin ang buong pahina')} style={styles.confirm} onPress={erase} />
          </> : <>
            <Tool icon="undo" hideText={smallTools} label={copy('Undo', 'Ibalik')}
              disabled={disabled || !ink[active]?.length} onPress={() => change(active, ink[active].slice(0, -1))} />
            <Tool icon="trash" hideText={smallTools} label={copy('Clear all', 'Burahin lahat')}
              disabled={disabled || !hasInk} onPress={() => setConfirm(true)} />
            {boxes ? (
              <Tool label={copy('Guide', 'Gabay')} icon={hint ? 'eye' : 'eyeOff'} selected={hint}
                disabled={disabled} onPress={() => setHint(!hint)} />
            ) : (
              <Tool label={copy('More paper', 'Haba pa')} icon="add" hideText={overflow}
                disabled={disabled || !width || width >= 4800} onPress={morePaper} />
            )}
            {overflow && <>
              <Tool label={copy('← Left', '← Kaliwa')} icon="chevronLeft" hideText disabled={disabled} onPress={() => move(-1)} />
              <Tool label={pan ? copy('Draw', 'Sumulat') : copy('Pan', 'Iusog')} icon={pan ? 'pencil' : 'swipeHand'}
                hideText={viewport.width < 380} disabled={disabled} selected={pan} onPress={() => setPan(!pan)} />
              <Tool label={copy('Right →', 'Kanan →')} icon="chevronRight" hideText disabled={disabled} onPress={() => move(1)} />
            </>}
          </>}
        </View>
        <ScrollView
          ref={scroller}
          horizontal
          scrollEnabled={overflow && pan && !disabled}
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          onLayout={({ nativeEvent: { layout } }) => {
            if (layout.width && layout.height) setViewport({ width: layout.width, height: layout.height });
          }}
          onContentSizeChange={() => {
            if (!scrollToEnd.current) return;
            scrollToEnd.current = false;
            scroller.current?.scrollToEnd({ animated: false });
          }}
          onScroll={e => { offset.current = e.nativeEvent.contentOffset.x; }}
          scrollEventThrottle={16}
        >
          <View pointerEvents={overflow && pan ? 'none' : 'auto'} style={{ width, height: viewport.height }}>
            <WordPaper
              mode={boxes ? 'guided' : 'freehand'}
              ids={ids}
              copy={copy}
              hint={hint}
              busy={busy || confirm || (overflow && pan)}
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
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1200, alignSelf: 'center', flexDirection: 'row' },
  stacked: { flexDirection: 'column' },
  panel: {
    width: '30%', maxWidth: 320, minHeight: 0,
  },
  top: { width: '100%', maxWidth: '100%', height: '40%' },
  workspace: { flex: 1, minWidth: 0, width: '100%', maxWidth: '100%' },
  info: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  target: { fontSize: 24, color: Colors.rolePrimary },
  note: { fontSize: 12, color: Colors.textSecondary, textAlign: 'center' },
  tools: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  sideWorkspace: { flexDirection: 'row-reverse' },
  sideTools: { flexDirection: 'column', width: 112 },
  confirm: { flexShrink: 1, paddingHorizontal: 6 },
  scroll: { flex: 1, minHeight: 0, minWidth: 0 },
  content: { flexGrow: 1, justifyContent: 'center' },
  baseline: { position: 'absolute', left: 4, right: 4, top: '70%', borderTopWidth: 1, borderColor: '#D4BDA6' },
});
