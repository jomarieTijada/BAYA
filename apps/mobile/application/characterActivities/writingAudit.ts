import { inspectPracticeInk } from './practiceInk';
import type { StrokeData } from '../../content/writingEngine';
import { BAYA_MODEL_CONFIG as model, isV8 } from '../../ml/bayaModelConfig';
import { v8 } from '../../ml/bayaBundle';
import { fusion } from '../../ml/v8/decision';
import { renderVector } from '../../ml/shared/vector';
import type { BayaPrediction, WritingCanvasGeometry } from '../../ml/writingRecognition';
import { openAudit, storeWritingAudit } from '../../data/writingAudit';

// Explicit private preview action. Never activate on a hosted build.
export function configureWritingAudit() {
  if (!isV8 || typeof window === 'undefined' ||
      !['127.0.0.1', 'localhost'].includes(window.location?.hostname)) return;
  const url = new URL(window.location.href);
  const mode = url.searchParams.get('bayaAudit');
  if (!mode || !['0', '1', 'export'].includes(mode)) return;
  url.searchParams.delete('bayaAudit');
  window.history.replaceState(window.history.state, '', url);
  const prompt = mode === '1' ? 'Record handwriting and scores in this tab for local testing?'
    : mode === '0' ? 'Clear this tab’s test drawings and stop recording?'
    : 'Download this tab’s private handwriting test records?';
  if (window.confirm(prompt)) return openAudit(mode);
}

export function verificationDetail(top?: BayaPrediction) {
  const evidence = top?.shape?.v8;
  if (!v8 || !evidence) return { subtype: 'missing-evidence' };
  const rule = v8.rule;
  const { pairs, markIssue, geometry, bend, outcome } = evidence;
  const eligible = pairs.filter(p => Math.min(p.topology, p.curvature) >= rule.component);
  const local = eligible.filter(p => Math.min(p.local, p.centerline) >= rule.local_floor);
  const bestFusion = local.length ? Math.max(...local.map(p => fusion(p, rule))) : null;
  const subtype = markIssue === 'uncertain drawing' ? 'modifier-range' : markIssue ??
    (outcome === 'incomplete drawing' ? 'missing-ink'
      : geometry > rule.zlimit ? 'geometry-profile'
      : bend > rule.zlimit ? 'curvature-profile'
      : !eligible.length ? 'topology-or-curvature'
      : !local.length ? 'local-or-centerline'
      : outcome === 'accepted' ? 'rank-or-evidence' : 'fusion');
  // Preserve all four scores even when an earlier structural veto prevents fusion.
  const references = pairs.map(p => ({
    fusion: fusion(p, rule), topology: p.topology, curvature: p.curvature,
    local: p.local, centerline: p.centerline, missing: p.missing_fraction,
    belowFloor: [
      ...(p.topology < rule.component ? ['topology'] : []),
      ...(p.curvature < rule.component ? ['curvature'] : []),
      ...(p.local < rule.local_floor ? ['local'] : []),
      ...(p.centerline < rule.local_floor ? ['centerline'] : []),
    ],
  }));
  const similarity = references.length ? Math.max(...references.map(p => p.fusion)) : null;
  return { subtype, geometry, bend, bestFusion, similarity, references };
}

export function auditCheck(
  mode: 'practice' | 'quiz', target: string, guided: boolean,
  strokes: StrokeData, canvas: WritingCanvasGeometry, reason: string,
  ranked: BayaPrediction[] = [], questionId?: string
) {
  if (!isV8) return undefined;
  const top = ranked[0];
  const detail = reason === 'structure-retry' ? verificationDetail(top) : { subtype: reason };
  let extent = 0, points = 0, x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  for (const line of strokes) for (const p of line) {
    points++;
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  if (points) extent = Math.max((x1-x0)*canvas.width, (y1-y0)*canvas.height);
  let hints;
  if (mode === 'practice' && reason !== 'accepted' && strokes.length) {
    try { hints = inspectPracticeInk(target, strokes, canvas); }
    catch { /* Ineligible or partial input must not block a retry. */ }
  }
  const summary = {
    hints,
    ...detail, target, guided, canvas, points, strokes: strokes.length, extent,
    predicted: top?.label, raw: top?.probability, validity: top?.validityProbability ?? top?.shape?.validityProbability,
    bundle: model.cacheKey, at: new Date().toISOString(),
  };
  storeWritingAudit(() => {
    const prepared = top ? renderVector(strokes, canvas) : undefined;
    return {
      ...summary, mode, questionId, reason, ranked, paths: strokes,
      modelHash: model.sha256[model.model.split('/').pop() as keyof typeof model.sha256],
      normalizedWidth: prepared?.width, witness: prepared?.witness,
      foreground: prepared?.ink.reduce((n, x) => n + Number(x > 30), 0),
    };
  });
  return summary;
}

export type WritingCheck = NonNullable<ReturnType<typeof auditCheck>>;
