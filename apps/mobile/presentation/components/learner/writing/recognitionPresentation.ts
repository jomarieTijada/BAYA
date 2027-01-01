import { characterLabel } from '../../../../content/traditionalCharacters';
import type { BayaPrediction } from '../../../../ml/writingRecognition';
import { BAYA_CLASS_LABELS, expectedAuxiliary } from '../../../../ml/bayaClassLabels';
import { validPredictions, ocrRejection } from '../../../../content/writingMastery';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';

export type TopPrediction = Readonly<BayaPrediction & { glyphSource: number }>;

/** Copy only the selected class into UI state; never carry candidate arrays. */
export function presentTopPrediction(top: BayaPrediction): TopPrediction {
  if (top.label === 'no_class' || !validPredictions([top])) throw new Error('Invalid top prediction.');
  const label = BAYA_CLASS_LABELS[top.classIndex];
  return { label, classIndex: top.classIndex, probability: top.probability, calibratedConfidence:top.calibratedConfidence, glyphSource: getBaybayinTracingGuide(label) };
}

/** Learner-facing state for the existing BAYA recognition request. */
export type RecognitionState =
  | { status: 'idle' }
  | { status: 'analyzing' }
  | { status: 'success'; prediction: TopPrediction; accepted: boolean; shapeReason?: BayaPrediction['shape'] }
  | { status: 'empty' }
  | { status: 'uncertain' }
  | { status: 'rejected'; reason?: 'invalid-handwriting' | 'wrong-character' | 'low-confidence' | 'validated-non-baybayin' }
  | { status: 'too-small' }
  | { status: 'separate-ink' }
  | { status: 'error' };

export type ConfidenceLevel = 'high' | 'moderate' | 'low';

export function getConfidencePresentation(confidence: number) {
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new Error('Model confidence must be finite and between 0 and 1.');
  }

  // Truncate at one decimal so a value below a threshold never displays as that threshold.
  const percentage = `${(Math.floor(confidence * 1000) / 10).toFixed(1)}%`;
  if (confidence >= 0.9) {
    return {
      level: 'high' as const,
      percentage,
      message: 'Mataas ang kumpiyansa ng BAYA!',
      accent: '#216E38',
      badgeBackground: '#E8F6EB',
      border: '#9ACFAA',
    };
  }
  if (confidence >= 0.7) {
    return {
      level: 'moderate' as const,
      percentage,
      message: 'Medyo sigurado ang BAYA.',
      accent: '#865600',
      badgeBackground: '#FFF3D8',
      border: '#E2BF76',
    };
  }
  return {
    level: 'low' as const,
    percentage,
    message: 'Subukan nating tingnan muli ang sulat.',
    accent: '#9B432B',
    badgeBackground: '#FFF0E9',
    border: '#E7B4A3',
  };
}

export function displayPredictedClass(label: string): string {
  return characterLabel(label);
}

export function resolveWritingFeedback(
  recognition: RecognitionState,
  { targetClass, guided, assessment, feedback, hints }: {
    hints?: import('../../../../application/characterActivities/practiceInk').PracticeInk;
    targetClass: string; guided: boolean; assessment: boolean; feedback?: string;
  },
): { message: string; prediction?: TopPrediction; target?: string } {
  const wrong = assessment ? 'Try writing the requested character.' : 'Look at the guide. Start with the main shape.';
  const shapeHint = assessment || !guided ? 'Check the height, width and curves. Try again.'
    : 'Follow the curves. Match the height and width of the guide.';
  const unreadable = 'Finish each line. Keep the whole character inside the box.';
  const placement = () => {
    if (!assessment) {
      switch (expectedAuxiliary(targetClass).modifier) {
        case 'above': return 'Put the kudlit above the main shape.';
        case 'below': return 'Put the kudlit below the main shape.';
        case 'virama': return 'Draw the krus-kudlit at the bottom right.';
      }
    }
    return 'Check the marks and their positions.';
  };
  const retry = recognition.status === 'rejected' || recognition.status === 'uncertain' ||
    recognition.status === 'separate-ink' || (recognition.status === 'success' && !recognition.accepted);
  if (retry && !assessment && hints?.extras.length)
    return { message: 'Check the circled marks. Draw only the ones you need.' };
  switch (recognition.status) {
    case 'error': return { message: feedback || 'Hindi masuri ni BAYA ang sulat. Subukan muli.' };
    case 'empty': return { message: 'Magsulat muna sa kahon bago suriin.' };
    case 'too-small': return { message: 'Gawing mas malaki ang sulat. Subukan muli.' };
    case 'separate-ink': return { message: 'Check for a stray stroke. Write one character.' };
    case 'uncertain':
    case 'rejected':
      if (recognition.status === 'rejected' && recognition.reason === 'validated-non-baybayin')
        return { message: 'Try drawing one whole character in the box.' };
      if (recognition.status === 'rejected' && recognition.reason === 'low-confidence')
        return { message: unreadable };
      if (hints?.placement) return { message: placement() };
      if (recognition.status === 'rejected' && recognition.reason === 'invalid-handwriting')
        return { message: shapeHint };
      return { message: recognition.status === 'rejected' && recognition.reason === 'wrong-character' ? wrong : unreadable };
    case 'analyzing': return { message: 'Sinusuri ang sulat' };
    case 'idle': return { message: feedback || 'Magsulat na!' };
    case 'success': {
      const reason = ocrRejection(recognition.prediction, targetClass, !assessment);
      if (reason) return { message: reason === 'wrong-character'
        ? wrong : unreadable };
      const shape = recognition.shapeReason;
      if (recognition.accepted && (!shape || (shape.passed && shape.reason === 'matched'))) {
        return { message: feedback || 'Mahusay!', prediction: recognition.prediction };
      }
      if (shape?.v8 && shape.v8.outcome !== 'accepted') {
        if (shape.v8.markIssue === 'uncertain drawing') return { message: placement() };
        switch (shape.v8.outcome) {
          case 'missing modifier': return { message: placement() };
          case 'additional modifier': return { message: 'Check for an extra mark.' };
          case 'incorrect modifier': return { message: placement() };
          case 'incomplete drawing': return { message: 'Check if a part is missing.' };
          default: return { message: shapeHint };
        }
      }
      if (guided && !assessment) {
        switch (recognition.shapeReason?.vowelIssue) {
          case 'lower-wave': return { message: 'Make two waves in the lower stroke.' };
          case 'upper-curve': return { message: 'Curve the upper stroke like the guide.' };
          case 'separation': return { message: 'Keep the upper and lower strokes separate.' };
        }
      }
      switch (recognition.shapeReason?.reason) {
        case 'extra-ink': return { message: 'Check your strokes and try again.' };
        case 'missing-ink': return { message: 'Check if a part is missing.' };
        default: return { message: guided ? 'Check the shape against the guide.' : 'Check the overall shape and try again.' };
      }
    }
  }
}
