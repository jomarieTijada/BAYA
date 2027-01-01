import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useState, type ComponentProps, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Colors, Radius, Spacing } from '../../../../constants/theme';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import type { WritingExercise } from '../../../../content/writingLessonData';
import { CharacterReferenceCard } from './CharacterReferenceCard';
import { WritingInstructions } from './WritingInstructions';
import { WritingToolbar } from './WritingToolbar';
import type { PracticeInk } from '../../../../application/characterActivities/practiceInk';
import { isV8 } from '../../../../ml/bayaModelConfig';
import { WritingCanvas } from './WritingCanvas';
import { ConfidenceCard } from './ConfidenceCard';
import { BayaWritingGuide } from './BayaWritingGuide';
import { getWritingLayout } from './writingLayout';
import type { RecognitionState } from './recognitionPresentation';
import type { WritingGuideTargets } from './WritingHelpGuide';
import type { WritingActionPhase } from './WritingNavigation';

type Density = {compact: boolean; dense: boolean};
type Props = {
 hints?: PracticeInk; exercise: WritingExercise; targetKey: string;
 instruction: ComponentProps<typeof WritingInstructions>;
 toolbar: ComponentProps<typeof WritingToolbar>;
 canvas: Omit<ComponentProps<typeof WritingCanvas>, 'compact' | 'dense' | 'fillHeight' | 'hintImage'>;
 recognition: RecognitionState; phase: WritingActionPhase;
 action: (density: Density) => ReactNode;
 progress?: (density: Density) => ReactNode;
 guideTargets?: WritingGuideTargets;
 completion?: ReactNode;
 showTracingGuide?: boolean; assessment?: boolean; context?: ReactNode; feedback?: string; status?: ReactNode; diagnostic?: ReactNode;
};
/** Canonical lesson presentation. Adapters own inference, persistence and progression. */
export function WritingPracticeLayout({hints, exercise, targetKey, completion, showTracingGuide = false, toolbar, canvas, recognition, phase, action, progress, guideTargets, assessment, context, feedback, status, diagnostic}: Props) {
 const {width,height} = useResponsiveLayout();
 const [available,setAvailable] = useState({width,height});
 const { gap, inset, scale, control } = useLayoutMetrics();
 const {columns,compact,dense} = getWritingLayout(available.width, available.height, scale);
 const panelHeight = Math.max(control * 5, available.height - gap * 2);
 const referenceTarget=guideTargets?.reference, canvasTarget=guideTargets?.canvas;
 const mascotSize=Math.min(190, available.width * .19, available.height * .43);
 return (
    <ScrollView testID="canonical-writing-layout" contentContainerStyle={[styles.scrollContent, { paddingHorizontal: inset, paddingVertical: gap }]} keyboardShouldPersistTaps="handled" onLayout={event => { const { width: measuredWidth, height: measuredHeight } = event.nativeEvent.layout; if (measuredWidth !== available.width || measuredHeight !== available.height) setAvailable({ width: measuredWidth, height: measuredHeight }); }} style={styles.scroll}>
      <View style={[styles.columns, { gap }, columns === 1 && styles.stack, columns === 3 && styles.desktopColumns, columns === 3 && { height: panelHeight }]}>
        <View ref={referenceTarget} collapsable={false} testID="writing-reference-panel" style={[styles.referenceColumn, columns === 1 && styles.stackColumn, columns === 2 && styles.twoColumn]}>
          <CharacterReferenceCard horizontal={columns === 1 && !assessment} prompt={context} compact={compact} dense={dense} exercise={exercise} fullHeight={columns === 3} />
        </View>
        <View style={[styles.canvasColumn, columns === 1 && styles.stackColumn, columns === 2 && styles.twoColumn]}>
          <View style={[styles.canvasCard, Boolean(completion) && styles.completedCard, dense && styles.denseCanvasCard, columns === 3 && styles.tallCard]}>
            {!completion && <WritingToolbar {...toolbar} dense />}
            <WritingCanvas practice={isV8 && !assessment && showTracingGuide && !completion ? hints : undefined} key={targetKey} {...canvas} targetRef={canvasTarget} compact={compact} dense={dense} fillHeight={columns === 3} hintImage={showTracingGuide && !completion ? getBaybayinTracingGuide(exercise.characterId) : undefined} />
            {completion}
          </View>
        </View>
        <View testID="writing-feedback-panel" style={[styles.feedbackColumn, dense && styles.denseFeedbackColumn, columns === 1 && styles.stackColumn, columns === 2 && styles.rowFullColumn, columns === 3 && { maxHeight: panelHeight }]}>
          <ConfidenceCard assessment={assessment} dense={dense} embedded guideTargets={guideTargets} phase={phase} action={action({ compact, dense })} progress={progress?.({ compact, dense })}>
          {status}
          <BayaWritingGuide hints={assessment ? undefined : hints} showConfidence={!completion} assessment={assessment} guided={showTracingGuide} feedback={feedback} fillHeight dense={dense} mascotSize={mascotSize} recognition={recognition} targetClass={exercise.characterId} />
          {diagnostic}
          </ConfidenceCard>
        </View>
      </View>
    </ScrollView>
 );
}

const styles = StyleSheet.create({

  scroll: { flex: 1, minHeight: 0, width: '100%' },
  scrollContent: { flexGrow: 1, width: '100%' },
  columns: { alignItems: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md, width: '100%' },
  desktopColumns: { flexWrap: 'nowrap' },
  stack: { flexDirection: 'column', flexWrap: 'nowrap' },
  referenceColumn: { flex: 0.75, minWidth: 0 },
  canvasColumn: { flex: 2.35, minWidth: 0 },
  feedbackColumn: { alignSelf: 'stretch', backgroundColor: Colors.surface, borderColor: Colors.border, borderRadius: Radius.xl, borderWidth: 1, flex: 1.05, gap: Spacing.sm, minWidth: 0, padding: Spacing.md },
  denseFeedbackColumn: { gap: Spacing.xs, padding: Spacing.sm },
  twoColumn: { flexBasis: '46%', flexGrow: 1 },
  stackColumn: { flexBasis: 'auto', flexGrow: 0, flexShrink: 0, width: '100%' },
  rowFullColumn: { flexBasis: '100%', flexGrow: 0, width: '100%' },
  canvasCard: { backgroundColor: Colors.surface, borderColor: Colors.border, borderRadius: Radius.xl, borderWidth: 1, gap: Spacing.sm, minWidth: 0, padding: Spacing.md, width: '100%' },
  completedCard: { overflow: 'hidden' },
  denseCanvasCard: { gap: Spacing.xs, padding: Spacing.sm },
  tallCard: { flex: 1 },
});
