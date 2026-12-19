import type { BayaPrediction } from '../../../ml/writingRecognition';
import { BAYA_CLASS_LABELS } from '../../../ml/bayaClassLabels';
import { validPredictions, ocrRejection } from '../../../content/writingMastery';
import { getBaybayinTracingGuide } from '../../../content/baybayinTracingGuides';

export type TopPrediction = Readonly<BayaPrediction & { glyphSource: number }>;

/** Copy only the selected class into UI state; never carry candidate arrays. */
export function presentTopPrediction(top: BayaPrediction): TopPrediction {
  if (top.label === 'no_class' || !validPredictions([top])) throw new Error('Invalid top prediction.');
  const label = BAYA_CLASS_LABELS[top.classIndex];
  return { label, classIndex: top.classIndex, probability: top.probability, glyphSource: getBaybayinTracingGuide(label) };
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

/** Rank existing model probabilities without changing their values. */
export function rankPredictions(predictions: BayaPrediction[]): BayaPrediction[] {
  if (!validPredictions(predictions)) throw new Error('Invalid recognition predictions.');
  return [...predictions].sort((left, right) => right.probability - left.probability).slice(0, 3);
}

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
  return label.replace(/_/g, '/').toUpperCase();
}

export function resolveWritingFeedback(
  recognition: RecognitionState,
  { targetClass, guided, assessment, feedback }: {
    targetClass: string; guided: boolean; assessment: boolean; feedback?: string;
  },
): { message: string; prediction?: TopPrediction; target?: string } {
  switch (recognition.status) {
    case 'error': return { message: feedback || 'Hindi masuri ni BAYA ang sulat. Subukan muli.' };
    case 'empty': return { message: 'Magsulat muna sa kahon bago suriin.' };
    case 'too-small': return { message: 'Gawing mas malaki ang sulat. Subukan muli.' };
    case 'separate-ink': return { message: 'Check for a stray stroke. Write one character.' };
    case 'uncertain':
    case 'rejected':
      if (recognition.status === 'rejected' && recognition.reason === 'invalid-handwriting')
        return { message: 'Check the shape of your handwriting and try again.' };
      return { message: recognition.status === 'rejected' && recognition.reason === 'wrong-character'
        ? 'Try writing the requested character.' : 'Try writing the character more clearly.' };
    case 'analyzing': return { message: 'Sinusuri ang sulat' };
    case 'idle': return { message: 'Magsulat na!' };
    case 'success': {
      const reason = ocrRejection(recognition.prediction, targetClass);
      if (reason) return { message: reason === 'wrong-character'
        ? 'Try writing the requested character.' : 'Try writing the character more clearly.' };
      const shape = recognition.shapeReason;
      if (recognition.accepted && (!shape || (shape.passed && shape.reason === 'matched'))) {
        return { message: feedback || 'Mahusay!', prediction: recognition.prediction };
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
