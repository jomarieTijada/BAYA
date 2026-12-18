import React, { useEffect, useRef, type ComponentProps } from 'react';
import { Platform, Text, View } from 'react-native';
import { glyphAsset, glyphClass, type WritingQuestion } from '../../../content/characterActivities';
import { traditionalGroupForGlyph } from '../../../content/traditionalCharacters';
import type { WritingExercise } from '../../../content/writingLessonData';
import { WritingPracticeLayout } from '../writing/WritingPracticeLayout';
import { WritingNavigation } from '../writing/WritingNavigation';
import type { RecognitionState } from '../writing/recognitionPresentation';
import { useCharacterCopy } from './copy';
import { s } from './QuestionParts';

/** Context adapter only: the entire writing presentation belongs to the lesson component. */
export function WritingActivityPresentation({ question: q, hint, showTracingGuide, position, total = 5, context: topicContext, canvas, recognition, busy, submitted, result, error, onCheck, onNext, onClear, onUndo }: {
  question: WritingQuestion; hint: React.ReactNode; showTracingGuide: boolean; position?: number; total?: number; context?: string; canvas: ComponentProps<typeof WritingPracticeLayout>['canvas'];
  recognition: RecognitionState; busy: boolean; submitted: boolean; result?: boolean | null;
  error: string; onCheck: () => void; onNext: () => void; onClear: () => void; onUndo: () => void;
}) {
  const copy = useCharacterCopy();
  const context = useRef<View>(null);
  useEffect(() => { if (Platform.OS === 'web') context.current?.focus(); }, [q.id]);
  const id = glyphClass(q.expectedGlyph);
  const label = traditionalGroupForGlyph(q.expectedGlyph)?.label ?? id.replace(/_/g, '/').toUpperCase();
  const exercise: WritingExercise = {
    id: q.id, characterId: id, character: q.expectedGlyph, romanization: label, sound: `/${label.toLowerCase()}/`, referenceImage: glyphAsset(q.expectedGlyph),
    pronunciation: { id, category: ['a','e_i','o_u'].includes(id) ? 'patinig' : 'katinig', latinEquivalent: label, unicodeSymbol: q.expectedGlyph, imageAsset: glyphAsset(q.expectedGlyph), audioSrc: null,
      example: { word: q.prompt, baybayinWord: q.expectedGlyph, highlightedSyllable: q.target, highlightIndex: 0 } },
  };
  const phase = submitted ? 'complete' : busy ? 'checking' : (recognition.status === 'success' && !recognition.accepted) || ['rejected','uncertain','separate-ink','too-small'].includes(recognition.status) ? 'retry' : 'ready';
  return <View style={{ flex: 1, minHeight: 0 }}><WritingPracticeLayout showTracingGuide={showTracingGuide} assessment exercise={exercise} targetKey={q.id} recognition={error ? {status:'error'} : recognition} phase={phase}
    instruction={{ message: copy.instructions[3] }}
    toolbar={{ hint, canEdit: !busy && !submitted && canvas.strokes.length > 0, onClear, onUndo }} canvas={canvas}
    context={<View ref={context} tabIndex={-1} accessibilityRole="header" accessibilityLabel={`${copy.question} ${position ?? (q.number - 1) % 5 + 1} ${copy.of} ${total}. ${q.prompt}`} style={{ gap: 4, paddingBottom: 4, outlineWidth: 0 }}>
      <Text style={[s.word, { fontSize: 26 }]}>{q.prefix}<Text testID="underlined-syllable" style={s.underlined}>{q.target}</Text>{q.suffix}</Text></View>}
    feedback={error || (submitted ? (result ? copy.correct : copy.incorrect) : undefined)}
    action={({ compact }) => <WritingNavigation phase={phase} compact={compact} busy={busy}
      canCheck={canvas.strokes.length > 0} canAdvance={submitted} canEdit={!busy} isLast={false}
      onCheck={onCheck} onNext={onNext} onRetry={onClear}
      labels={{ check: copy.checkWriting, next: copy.next, checking: copy.checking, retry: copy.retry }} />}
  /></View>;
}
