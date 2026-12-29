import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { capture, inspect, keepMatched, type Fault, type Inspection, type Size } from '../../../../application/wordLevel/writing';
import { message } from '../../../../application/wordRecognition/feedback';
import { tokenizeBaybayin } from '../../../../application/wordRecognition/language';
import { Colors, Radius, Spacing } from '../../../../constants/theme';
import type { StrokeData } from '../../../../content/writingEngine';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppButton } from '../../ui/AppButton';
import { WritingFeedback } from '../writing/BayaWritingGuide';
import { WordPaper } from '../writing/WordPaper';
import { Tool } from '../writing/WordControls';
import { WritingToolbar } from '../writing/WritingToolbar';

type Props = { word: string; answer: string; nextLabel: string; onNext: () => void };

export function AdventureWriting({ word, answer, nextLabel, onNext }: Props) {
  const { language } = useLocalization();
  const copy = (en: string, tl: string) => language === 'tl' ? tl : en;
  const { width, height } = useWindowDimensions();
  const ids = tokenizeBaybayin(answer);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [drawing, setDrawing] = useState(false);
  const [hint, setHint] = useState(false);
  const [fault, setFault] = useState<Fault>();
  const [inspection, setInspection] = useState<Inspection | 'self-check'>();
  const [busy, setBusy] = useState(false);
  const size = useRef<Size | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const web = Platform.OS === 'web';
  const result = inspection === 'self-check' ? inspection : inspection?.reason;
  const graded = inspection && inspection !== 'self-check' && result !== 'technical' ? inspection : undefined;
  const retry = graded?.review.flatMap((unit, i) => unit.matched ? [] : [i + 1]) ?? [];
  const partial = retry.length > 0 && retry.length < ids.length;
  const done = result === 'correct' || result === 'self-check';
  const locked = busy || drawing || done;
  function change(ink: StrokeData) {
    setStrokes(ink);
    setInspection(undefined);
    if (!ink.length) setFault(undefined);
  }

  async function check() {
    if (locked || request.current || fault || !strokes.length) return;
    if (!web) {
      setInspection('self-check');
      return;
    }
    if (!size.current) {
      setInspection({ reason: 'technical', review: [] });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setInspection(undefined);
    try {
      const input = capture(false, [strokes], [size.current], [], ids.length);
      const checked = await inspect(input, ids, controller.signal);
      if (!controller.signal.aborted) setInspection(checked);
    } catch {
      if (!controller.signal.aborted) setInspection({ reason: 'technical', review: [] });
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const reading = copy('Checking…', 'Sinusuri…');
  const action = done ? nextLabel : busy ? reading : web
    ? copy('Check word', 'Suriin ang salita')
    : copy('Compare with answer', 'Ihambing sa sagot');
  let guidance = copy('Write the whole word from left to right.', 'Isulat ang buong salita mula kaliwa pakanan.');
  if (busy) guidance = reading;
  else if (fault) guidance = message(fault, language);
  else if (result === 'self-check') guidance = copy(
    'Compare your writing with the answer. Automatic checking is available in the web app.',
    'Ihambing ang sulat mo sa sagot. Sa web app lang awtomatikong nasusuri ang sulat.'
  );
  else if (result) guidance = message(result, language);

  return (
    <>
      <View style={[styles.row, width < 700 && styles.stacked]}>
        <View style={[styles.card, width >= 700 && { flex: 3 }]}>
          <View style={styles.header}>
            <Text style={styles.prompt}>Isulat sa Baybayin: {word}</Text>
            <WritingToolbar
              canEdit={!locked && strokes.length > 0}
              onClear={() => change([])}
              onUndo={() => change(strokes.slice(0, -1))}
              onTracingHint={() => setHint(!hint)}
              hintActive={hint}
              hintDisabled={locked}
            />
          </View>
          <View style={{ height: height < 500 ? 155 : 214 }}>
            <WordPaper
              mode="freehand" ids={ids} copy={copy} hint={hint && !done}
              busy={busy || done} drawing={drawing} active={0} select={() => {}}
              ink={[strokes]} issues={[]} matched={[]}
              change={(_, ink) => change(ink)}
              resize={(_, geometry) => { size.current = geometry; }}
              setDrawing={setDrawing} fault={(_, issue) => setFault(issue)}
            />
          </View>
        </View>
        <View style={[styles.card, styles.feedback, width >= 700 && { flex: 1 }]}>
          <WritingFeedback checked={!!fault || (!!result && !done)} mascotSize={100}
            showMascot={height >= 500} displayMessage={guidance} />
          {result === 'unclear' && !partial && (
            <Text style={styles.tip}>
              {copy('Leave space between characters. Keep each mark close to its character.',
                'Mag-iwan ng puwang sa pagitan ng mga simbolo. Ilapit ang bawat marka sa simbolo nito.')}
            </Text>
          )}
          {partial && graded && (
            <>
              <Text style={styles.positions}>
                {copy('Check character positions', 'Suriin ang mga puwesto')} {retry.join(', ')}
              </Text>
              <Tool label={copy('Keep matches and retry', 'Ulitin ang hindi tugma')}
                disabled={locked} onPress={() => change(keepMatched([strokes], false, graded)[0])} />
            </>
          )}
          {done && <Text style={styles.answer}>{answer}</Text>}
        </View>
      </View>
      <AppButton label={action} accessibilityLabel={action} busy={busy}
        disabled={drawing || !strokes.length || !!fault}
        onPress={done ? onNext : check} fullWidth pill />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.md },
  stacked: { flexDirection: 'column' },
  card: {
    backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1,
    borderRadius: Radius.xl, padding: Spacing.md, gap: Spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.sm },
  prompt: { fontSize: 18, fontWeight: 'bold', color: Colors.textPrimary },
  feedback: { justifyContent: 'center' },
  tip: { textAlign: 'center', color: Colors.textSecondary, lineHeight: 20 },
  positions: { textAlign: 'center', color: Colors.textPrimary, fontWeight: 'bold' },
  answer: { fontSize: 36, textAlign: 'center', color: Colors.textPrimary },
});
