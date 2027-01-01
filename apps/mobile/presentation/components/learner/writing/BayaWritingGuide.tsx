import { Text } from '../../../localization/components';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { FontFamily, Spacing } from '../../../../constants/theme';
import { SpeechBubbleTail } from '../../ui/SpeechBubbleTail';
import { speechBubbleStyles, SpeechBubbleColors } from '../../ui/speechBubbleStyles';
import { BayaMascot } from '../../branding/BayaMascot';

import { resolveWritingFeedback, type RecognitionState, type TopPrediction } from './recognitionPresentation';
import { RecognitionMatchRow } from './RecognitionMatchRow';
import { useLoadingEllipsis } from './useLoadingEllipsis';

export function BayaWritingGuide({ hints, recognition, feedback, targetClass, mascotSize, dense = false, fillHeight = false, showMascot = true, showConfidence = true, guided = false, assessment = false }: { hints?: import('../../../../application/characterActivities/practiceInk').PracticeInk; recognition: RecognitionState; feedback?: string; targetClass: string; mascotSize: number; dense?: boolean; fillHeight?: boolean; showMascot?: boolean; showConfidence?: boolean; guided?: boolean; assessment?: boolean }) {
  const loadingDots = useLoadingEllipsis(recognition.status === 'analyzing');
  const { text } = useLocalization();
  const { message, prediction, target } = resolveWritingFeedback(recognition, { targetClass, guided, assessment, feedback, hints });
  let displayMessage = text(message);
  if (target) displayMessage = displayMessage.replace('{character}', target);
  if (recognition.status === 'analyzing') displayMessage += loadingDots;
  const checked = recognition.status === 'success' || (recognition.status === 'rejected' && recognition.reason === 'wrong-character');
  return <WritingFeedback {...{displayMessage, prediction, checked, mascotSize, dense, fillHeight, showMascot, showConfidence, assessment}} />;
}

// The word recognizer validates each crop separately. Share the presentation
// while leaving the recognition and grading rules with each activity.
export function WritingFeedback({ displayMessage, prediction, checked, mascotSize, dense = false, fillHeight = false, showMascot = true, showConfidence = true, assessment = false }: {
  displayMessage: string;
  prediction?: TopPrediction;
  checked: boolean;
  assessment?: boolean;
  mascotSize: number;
  dense?: boolean;
  fillHeight?: boolean;
  showMascot?: boolean; showConfidence?: boolean;
}) {
  const [guideHeight, setGuideHeight] = useState(0);
  const [bubbleHeight, setBubbleHeight] = useState(0);
  const fittedMascotSize = fillHeight && guideHeight > 0 ? Math.min(mascotSize, Math.max(0, guideHeight - bubbleHeight - 16) / .72) : mascotSize;
  const [bubbleWidth, setBubbleWidth] = useState(0);
  let density: 'regular' | 'tight' | 'compact';
  if (bubbleWidth > 0 && bubbleWidth < 170) {
    density = 'tight';
  } else {
    if (dense || (bubbleWidth > 0 && bubbleWidth < 240)) {
      density = 'compact';
    } else {
      density = 'regular';
    }
  }

  return <View style={[styles.root, dense && styles.denseRoot, fillHeight && styles.fillHeight]} testID="baya-writing-guide" onLayout={event => setGuideHeight(event.nativeEvent.layout.height)}>
    <View accessibilityLiveRegion="polite" onLayout={event => { const width = event.nativeEvent.layout.width; setBubbleHeight(event.nativeEvent.layout.height); if (Math.abs(width - bubbleWidth) > 1) setBubbleWidth(width); }} style={[styles.bubble, dense && styles.denseBubble, checked && styles.resultBubble, checked && density !== 'regular' && styles.compactResultBubble, checked && density === 'tight' && styles.tightResultBubble]} testID="baya-result-bubble">
      {prediction ? (
        <View style={[styles.resultContent, density !== 'regular' && styles.compactResultContent]}>
          {!assessment && <RecognitionMatchRow showGlyph={false} showConfidence={showConfidence} density={density} prediction={prediction} />}
          <Text verbatim style={[styles.status, density !== 'regular' && styles.compactStatus, styles.correctStatus]} testID="baya-correctness-message">
            {displayMessage}
          </Text>
        </View>
      ) : (
        <Text verbatim style={[styles.message, dense && styles.denseMessage, checked && styles.retryStatus]} testID={checked ? 'baya-correctness-message' : 'baya-status-message'}>
          {displayMessage}
        </Text>
      )}
      {showMascot && <SpeechBubbleTail position="bottom" size={(() => {
        if (dense) {
          return 'landscape';
        } else {
          return 'compact';
        }
      })()} />}
    </View>
    {showMascot && <View testID="baya-writing-mascot" style={[styles.mascot, fillHeight && [styles.fillMascot, { height: fittedMascotSize * .72 }]]}><BayaMascot crop="upperBody" decorative size={fittedMascotSize} state={prediction ? 'wave' : 'ambient'} /></View>}
  </View>;
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', flexDirection: 'column', gap: Spacing.sm, justifyContent: 'center', minWidth: 0, width: '100%' },
  denseRoot: { gap: Spacing.xs },
  fillHeight: { flex: 1, minHeight: 0, justifyContent: 'flex-end' },
  mascot: { alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  fillMascot: { flexShrink: 0, overflow: 'hidden', justifyContent: 'flex-start', paddingTop: 0, marginTop: 6 },
  bubble: { ...speechBubbleStyles.surface, alignSelf: 'stretch', flexShrink: 0, minWidth: 0, padding: Spacing.md },
  denseBubble: { ...speechBubbleStyles.landscape },
  resultBubble: { paddingHorizontal: 12, paddingVertical: 8 },
  compactResultBubble: { paddingHorizontal: 8, paddingVertical: 4 },
  tightResultBubble: { paddingHorizontal: 6, paddingVertical: 5 },
  message: { color: SpeechBubbleColors.text, fontFamily: FontFamily.rounded, fontSize: 15, fontWeight: '800', lineHeight: 20, minWidth: 0, textAlign: 'center' },
  denseMessage: { fontSize: 13, lineHeight: 16 },
  resultContent: { alignItems: 'stretch', gap: 2, minWidth: 0 },
  compactResultContent: { gap: 1 },
  status: { fontFamily: FontFamily.rounded, fontSize: 14, fontWeight: '800', lineHeight: 18, textAlign: 'center' },
  compactStatus: { fontSize: 12, lineHeight: 13 },
  correctStatus: { color: '#216E38' },
  retryStatus: { color: '#865600' },
});
