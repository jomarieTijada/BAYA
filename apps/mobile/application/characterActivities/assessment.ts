import { matchingPair, matchingBoards, modifierAlternatives } from '../../content/characterActivities/matching';
import { glyphClass, questionRecording, type CharacterQuestion } from '../../content/characterActivities';
import { getAssessmentSet } from '../../content/characterActivities/checkpoints';
import { assessRecognition } from '../../ml/recognitionReliability';
import {validV8} from '../../ml/v8/decision';
import {validStandard} from '../../ml/v7a/score';
import history from '../../ml/bayaQuizHistory.json';
import { MIN_OCR_CONFIDENCE, validShape } from '../../content/writingMastery';
import type { BayaPrediction } from '../../ml/writingRecognition';

export type Answer = { kind: 'mascot-match-v3'; alternativeGlyph?: string; targetQuestionId: string; boardId: string; boardStart: number; audioPlayed?: boolean } | { kind: 'matching-v2'; targetQuestionId: string; boardId: string; boardStart: number; audioPlayed?: boolean } | { kind: 'choice'; optionId: string; audioPlayed?: boolean } | { kind: 'writing'; prediction: BayaPrediction; rubric?: 'v8-review-1' | 'v8-fixed02-F' | 'v7a-standard-v1' | 'ocr-floor-v1' | 'v6-validity-v1' } | { kind: 'unavailable'; reason: 'recording-pending-validation' };
export type Response = { questionId: string; answer: Answer; correct: boolean | null; answeredAt: string };
export type SetAttempt = {
  version: 1; id: string; profileId: string; activityId: string; setId: string;
  startedAt: string; updatedAt: string; cursor: number; responses: Response[];
  failures: { questionId: string; reason: string; at: string; subtype?: string; check?: import('./writingAudit').WritingCheck }[]; syncState: 'local-only';
};
function getAssessmentSetForQuestion(boardId: string) {
  if (!boardId.startsWith('matching-v2:')) throw Error('Invalid board');
  return boardId.slice('matching-v2:'.length, boardId.lastIndexOf(':'));
}

//evaluates an answer dependinG on the type
export function evaluateAnswer(q: CharacterQuestion, answer: Answer): boolean | null {
  if (answer.kind === 'unavailable') {
    if (q.id.startsWith('character-1-') && !questionRecording(q) && answer.reason === 'recording-pending-validation') return null;
    throw new Error('Available questions cannot be deferred.');
  }
  if (q.type === 'multiple-choice' && (answer.kind === 'matching-v2' || answer.kind === 'mascot-match-v3')) {
    const source = matchingPair(q.id), target = matchingPair(answer.targetQuestionId);
    if (source.pending || target.pending || source.topicId !== target.topicId || source.interaction !== target.interaction || (source.interaction === 1 && !answer.audioPlayed)) throw Error('Invalid matching response');
    if (answer.kind === 'mascot-match-v3') {
      const board = matchingBoards(getAssessmentSetForQuestion(answer.boardId), answer.boardStart)[0];
      if (!board || board.id !== answer.boardId || !board.pairs.some(p => p.id === q.id) || !board.pairs.some(p => p.id === target.id)) throw Error('Invalid card provenance');
      if (answer.alternativeGlyph !== undefined) {
        if (target.id !== source.id || board.pairs.at(-1)?.id !== source.id ||
            !modifierAlternatives(source).some(c => c.unicodeSymbol === answer.alternativeGlyph)) {
          throw Error('Invalid modifier alternative');
        }
        return false;
      }
    }
    return glyphClass(source.glyph) === glyphClass(target.glyph);
  }
  if (q.type === 'multiple-choice' && answer.kind === 'choice') {
    const option = q.options.find(o => o.id === answer.optionId);
    if (!option || (q.id.startsWith('character-1-') && !answer.audioPlayed)) throw new Error('A valid selection and played audio are required.');
    return option.letter === q.correctLetter;
  }
  if (q.type === 'handwriting' && answer.kind === 'writing') {
    const decision = assessRecognition([answer.prediction], glyphClass(q.expectedGlyph));
    if (decision.status === 'rejected' && decision.reason === 'wrong-character') return false;
    if (decision.status !== 'recognized') throw new Error('Recognition needs another try.');
    return decision.accepted;
  }
  throw new Error('Answer type does not match question.');
}
export const score = (a: SetAttempt) => a.responses.filter(r => r.correct).length;
export const attemptedCount = (a: SetAttempt) => a.responses.filter(r => r.correct !== null).length;
export const complete = (a: SetAttempt) => attemptedCount(a) === getAssessmentSet(a.setId).set.questions.length;
function savedWritingScore({ prediction: p, rubric }: Extract<Answer, {kind:'writing'}>, target: string) {
  const v6 = rubric === 'v6-validity-v1';
  const v7 = rubric === 'v7a-standard-v1';
  const review = rubric === 'v8-review-1';
  const v8 = review || rubric === 'v8-fixed02-F';
  const labels = v6 || v7 || v8 ? history.v6 : history.legacy;
  if ((rubric !== undefined && !v8 && !v7 && !v6 && rubric !== 'ocr-floor-v1') ||
      !Number.isInteger(p.classIndex) || labels[p.classIndex] !== p.label || !p.label ||
      !Number.isFinite(p.probability) || p.probability < 0 || p.probability > 1)
    throw Error('Invalid saved writing prediction');
  if (p.rejection || p.label !== target) return false;
  if (!rubric && !p.shape) return p.probability >= MIN_OCR_CONFIDENCE;
  if (rubric && p.probability < MIN_OCR_CONFIDENCE) return false;
  if (v8) return p.probability >= history.v8Policy.raw_floor && validV8(p.shape, history.v8Policy, review ? p.probability : undefined) &&
    (p.validityProbability===undefined || p.validityProbability===p.shape?.validityProbability);
  if (v7) return (p.validityProbability===undefined || p.validityProbability===p.shape?.validityProbability) && validStandard(p.shape,history.v7aPolicy);
  if (v6 && p.validityProbability !== undefined && p.validityProbability !== p.shape?.validityProbability) return false;
  return validShape(p.shape, history.v6Policy, v6);
}

//validates a saved attempt, throws if invalid, returns the parsed attempt
export function parseAttempt(value: string, profileId: string): SetAttempt {
  const a: SetAttempt = JSON.parse(value);
  const { set, activity } = getAssessmentSet(a.setId);
  if (a.version !== 1 || a.profileId !== profileId || a.activityId !== activity.id || !a.id || !Array.isArray(a.responses)
      || a.responses.length > set.questions.length || !Number.isInteger(a.cursor) || a.cursor < 0 || a.cursor > set.questions.length
      || a.cursor > a.responses.length || (a.cursor < a.responses.length - 1 && a.responses[a.cursor]?.answer.kind !== 'matching-v2')
      || !Number.isFinite(Date.parse(a.startedAt)) || !Number.isFinite(Date.parse(a.updatedAt))) throw new Error('Invalid saved attempt');
  a.responses.forEach((r, i) => {
    const historicalDeferral = ['character-1-q-06', 'character-1-q-10'].includes(r.questionId)
      && r.answer.kind === 'unavailable' && r.answer.reason === 'recording-pending-validation' && r.correct === null;
    const question = set.questions[i];
    const correct = historicalDeferral ? null :
      question.type === 'handwriting' && r.answer.kind === 'writing'
        ? savedWritingScore(r.answer, glyphClass(question.expectedGlyph))
        : evaluateAnswer(question, r.answer);
    if (r.questionId !== question.id || r.correct !== correct
        || !Number.isFinite(Date.parse(r.answeredAt))) throw new Error('Invalid saved response');
  });
  const current = a.responses[a.cursor]?.answer;
  if (current?.kind === 'matching-v2') {
    const board = matchingBoards(a.setId, current.boardStart)[0];
    if (!board || board.id !== current.boardId || board.start !== a.cursor || a.responses.length !== a.cursor + board.pairs.length) throw Error('Invalid saved matching board');
  }
  for (const r of a.responses) {
    if (r.answer.kind !== 'matching-v2') continue;
    const answer = r.answer, board = matchingBoards(a.setId, answer.boardStart)[0];
    if (!board || board.id !== answer.boardId || !board.pairs.some(p => p.id === r.questionId) || !board.pairs.some(p => p.id === answer.targetQuestionId)) throw Error('Invalid matching provenance');
    const responses = a.responses.filter(r => r.answer.kind === 'matching-v2' && r.answer.boardId === answer.boardId);
    if (responses.length !== board.pairs.length || new Set(responses.map(r => r.answer.kind === 'matching-v2' && r.answer.targetQuestionId)).size !== board.pairs.length) throw Error('Invalid matching ownership');
  }
  return a;
}
