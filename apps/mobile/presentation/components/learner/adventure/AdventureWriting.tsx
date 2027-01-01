import { playCue } from '../../../../application/audio/effects';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { capture, inspect, keepMatched, type Fault, type Inspection, type Size } from '../../../../application/wordLevel/writing';
import { message } from '../../../../application/wordRecognition/feedback';
import { tokenizeBaybayin } from '../../../../application/wordRecognition/language';
import { wordGuide } from '../../../../application/wordRecognition/notebook';
import type { WordInput, FieldCache } from '../../../../application/wordRecognition/service';
import type { StrokeData } from '../../../../content/writingEngine';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppButton } from '../../ui/AppButton';
import { BackButton } from '../../ui/BackButton';
import { LearnerAppShell } from '../LearnerAppShell';
import { WritingFeedback } from '../writing/BayaWritingGuide';
import { WordPaper } from '../writing/WordPaper';
import { Tool, styles } from '../writing/WordControls';
import { WordGuide } from '../writing/WordPanels';
import { WordPopup } from '../writing/WordPopup';
import { WordReview } from '../writing/WordReview';
import { WordTarget } from '../writing/WordTarget';
import { WordTutorial, writingSteps } from '../writing/WordTutorial';
import { WritingToolbar } from '../writing/WritingToolbar';

type Props = { word: string; answer: string; nextLabel: string; onNext: () => void; onExit: () => void };
type Result = { inspection: Inspection; input: WordInput } | 'technical' | 'self-check';

export function AdventureWriting({ word, answer, nextLabel, onNext, onExit }: Props) {
  const { language } = useLocalization();
  const copy = (en: string, tl: string) => language === 'tl' ? tl : en;
  const { width, short, gap } = useLayoutMetrics();
  const stacked = width < 630;
  const reference = useRef<View>(null);
  const canvas = useRef<View>(null);
  const hintButton = useRef<View>(null);
  const editButtons = useRef<View>(null);
  const checkButton = useRef<View>(null);
  const results = useRef<View>(null);
  const ids = useMemo(() => tokenizeBaybayin(answer), [answer]);
  const guide = useMemo(() => wordGuide({ word, unicode: answer, tokens: ids }), [word, answer, ids]);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [drawing, setDrawing] = useState(false);
  const [hint, setHint] = useState(false);
  const [fault, setFault] = useState<Fault>();
  const [result, setResult] = useState<Result>();
  const [panel, setPanel] = useState<'guide' | 'results'>();
  const [busy, setBusy] = useState(false);
  const cache = useRef<FieldCache>(new Map());
  const size = useRef<Size | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const web = Platform.OS === 'web';
  const checked = typeof result === 'object' ? result : undefined;
  const inspection = checked?.inspection;
  const review = inspection?.review;
  const retry = review?.flatMap((unit, i) => unit.matched ? [] : [i + 1]) ?? [];
  const partial = retry.length > 0 && !!review?.some(unit => unit.matched);
  const done = inspection?.reason === 'correct' || result === 'self-check';
  const locked = busy || drawing || done;
  const close = () => setPanel(undefined);
  function change(ink: StrokeData) {
    setStrokes(ink);
    setResult(undefined);
    close();
    if (!ink.length) setFault(undefined);
  }

  function show(value: Result) {
    if (typeof value === 'object') playCue(value.inspection.reason === 'correct' ? 'canvas' : 'incorrect');
    setResult(value);
    setPanel('results');
  }

  async function check() {
    if (locked || request.current || fault || !strokes.length) return;
    if (!web) return show('self-check');
    if (!size.current) return show('technical');
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setResult(undefined);
    close();
    try {
      const input = capture(false, [strokes], [size.current], [], ids.length);
      const inspection = await inspect(input, ids, controller.signal, cache.current);
      if (!controller.signal.aborted) show(inspection.reason === 'technical' ? 'technical' : { input, inspection });
    } catch {
      if (!controller.signal.aborted) show('technical');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const action = done ? nextLabel : busy ? copy('Checking…', 'Sinusuri…') : web
    ? copy('Check word', 'Suriin ang salita') : copy('Compare with answer', 'Ihambing sa sagot');
  const tools = <>
    <View ref={editButtons} collapsable={false}>
      <WritingToolbar largeTouch canEdit={!locked && strokes.length > 0}
        onClear={() => change([])} onUndo={() => change(strokes.slice(0, -1))} />
    </View>
    <View ref={checkButton} collapsable={false}>
      <AppButton compact pill label={action} accessibilityLabel={action} busy={busy}
        disabled={drawing || !strokes.length || !!fault} onPress={done ? onNext : check}
        fullWidth={false} style={local.action} />
    </View>
  </>;
  const title = word.toUpperCase();
  const noticeAction = done ? nextLabel : copy('Try again', 'Subukang muli');
  return (
    <LearnerAppShell showBottomNavigation={false} backgroundColor="#FFFDF7" testID="adventure-writing">
      <View style={{ flex: 1, padding: gap, gap }}>
        <View style={[styles.row, { gap }]}>
          <View style={[styles.row, local.side, { gap }]}>
            <BackButton size="compact" accessibilityLabel={copy('Back', 'Bumalik')} onPress={onExit} />
            <WordTutorial title={copy('How to write a word', 'Gabay sa pagsulat ng salita')}
              disabled={busy || drawing} steps={writingSteps(copy, web, done, !!result)}
              targets={{ reference, canvas, hint: hintButton, tools: editButtons, action: checkButton, results }} />
            <View ref={hintButton} collapsable={false}>
              <Tool label={copy('Show tracing hint', 'Ipakita ang gabay sa pagbakat')} icon={hint ? 'eyeOff' : 'eye'}
                selected={hint} hideText disabled={locked} onPress={() => setHint(!hint)} />
            </View>
            {!!result && <View ref={results} collapsable={false}>
              <Tool label={copy('Results', 'Resulta')} testID="word-feedback" icon="circleCheck"
                hideText disabled={busy || drawing} onPress={() => setPanel('results')} />
            </View>}
          </View>
          <View ref={reference} collapsable={false}>
            <WordTarget title={title} label={copy('Word guide', 'Gabay')} compact={short || stacked}
              maxWidth={Math.max(100, width - (stacked ? 220 : 510))} disabled={busy || drawing}
              onPress={() => setPanel('guide')} />
          </View>
          {!stacked && <View style={[styles.row, local.side, { justifyContent: 'flex-end', gap }]}>{tools}</View>}
        </View>
        {stacked && <View style={[styles.row, { justifyContent: 'center' }]}>{tools}</View>}
        {fault && <Text accessibilityLiveRegion="polite" style={styles.caption}>{message(fault, language)}</Text>}
        <View ref={canvas} collapsable={false} style={local.side}>
          <WordPaper mode="freehand" ids={ids} copy={copy} hint={hint && !done}
            busy={busy || done || !!panel} drawing={drawing} active={0} select={() => {}}
            ink={[strokes]} issues={[]} matched={[]}
            change={(_, ink) => change(ink)} resize={(_, geometry) => { size.current = geometry; }}
            setDrawing={setDrawing} fault={(_, issue) => setFault(issue)} />
        </View>
      </View>
      {panel === 'guide' && <WordPopup copy={copy} maxWidth={Math.max(510, ids.length * 138)} onClose={close}>
        {(_, height) => <WordGuide dense={height < 490} title={title} guide={guide} copy={copy}
          matched={review?.flatMap((unit, i) => unit.matched ? [i] : []) ?? []}
          issues={retry.map(i => i - 1)} />}
      </WordPopup>}
      {panel === 'results' && result && <WordPopup copy={copy} maxWidth={checked ? 740 : 460} onClose={close}>
        {(panelWidth, height) => checked && inspection && review ? (
          <WordReview tutorial target={title} guide={guide} copy={copy} language={language}
            review={review} input={checked.input} width={panelWidth} height={height} success={done}
            summary={done ? <Text style={local.answer}>{answer}</Text> : partial ?
              <Text style={styles.caption}>{copy('Check character positions', 'Suriin ang mga puwesto')} {retry.join(', ')}</Text>
              : null}
            successMessage={message('correct', language)}
            actionLabel={done ? nextLabel : partial ? copy('Keep matches and retry', 'Ulitin ang hindi tugma') : undefined}
            onAction={done ? onNext : () => change(partial ? keepMatched([strokes], false, inspection)[0] : [])} />
        ) : (
          <ScrollView contentContainerStyle={local.notice}>
            <WritingFeedback checked={!done} mascotSize={90} showMascot={height > 420}
              displayMessage={done ? copy(
                'Compare your writing with the answer. Automatic checking is available in the web app.',
                'Ihambing ang sulat mo sa sagot. Sa web app lang awtomatikong nasusuri ang sulat.'
              ) : message('technical', language)} />
            {done && <Text style={local.answer}>{answer}</Text>}
            <AppButton compact label={noticeAction} accessibilityLabel={noticeAction} onPress={done ? onNext : check} />
          </ScrollView>
        )}
      </WordPopup>}
    </LearnerAppShell>
  );
}

const local = StyleSheet.create({
  side: { flex: 1, minWidth: 0 },
  action: { minHeight: 44, maxWidth: 145, paddingHorizontal: 10 },
  answer: { ...styles.heading, fontSize: 28, textAlign: 'center' },
  notice: { gap: 10, paddingTop: 46 },
});
