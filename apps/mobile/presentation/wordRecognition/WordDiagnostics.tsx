import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { AppButton } from '../components/ui/AppButton';
import { Colors, FontFamily } from '../../constants/theme';
import { strokePath } from '../../content/writingEngine';
import { recognitionReport } from '../../ml/recognitionDiagnostics';
import model from '../../ml/bayaActiveModel.json';
import { developmentPreview } from '../../application/wordRecognition/gates';
import { token } from '../../application/wordRecognition/language';
import type { evaluateWord } from '../../application/wordRecognition/alignment';
import type { Field, WordInput, WordResult } from '../../application/wordRecognition/service';

export type WordCheck = {
  input: WordInput;
  result: WordResult;
  assessment: ReturnType<typeof evaluateWord> | null;
  prompt: string | null;
  viewport: { width: number; height: number };
};

// Preserve order and timing for replay without learner IDs or absolute touch times.
function replayField({ geometry, fault, strokes }: Field) {
  const start = strokes[0]?.[0]?.t ?? 0;
  return {
    geometry,
    fault,
    strokes: strokes.map((line) =>
      line.map(({ x, y, t }) => ({ x, y, t: t === undefined ? undefined : t - start }))
    ),
  };
}

export function wordReport({ input, result, assessment, prompt, viewport }: WordCheck) {
  const segments = result.segments.map((s) => {
    const prediction = s.predictionIndex === null ? null : result.raw[s.predictionIndex];
    const id = prediction?.primary.label;
    return {
      ...s,
      token: id ?? null,
      recognition: prediction ? recognitionReport(prediction.ranked) : null,
      accepted: !!s.validatedToken,
      modifier: id && id !== 'no_class' ? token(id).modifier : null,
      topK: prediction?.ranked.map(({ label, probability }) => ({ label, probability })) ?? [],
      shape: prediction?.shape ?? null,
    };
  });
  return {
    model: model.modelVersion,
    profile: model.profile,
    bundle: model.cacheKey,
    viewport,
    prompt,
    mode: prompt === null ? 'open' : input.mode,
    input:
      input.mode === 'guided'
        ? { mode: input.mode, fields: input.fields.map(replayField) }
        : { mode: input.mode, field: replayField(input.field) },
    method: result.method,
    segmentationMs: result.segmentationMs,
    processingTimeMs: result.processingTimeMs,
    reasons: result.reasons,
    segments,
    rawTokens: segments.map((s) => s.token),
    validatedTokens: segments.map((s) => s.validatedToken ?? null),
    reliableTokens: result.tokens,
    recognition: result.status,
    assessment,
    candidates: result.candidates,
  };
}

const palette = [Colors.focus, Colors.success, Colors.error, Colors.textSecondary];
export function WordDiagnostics({ check, language }: { check: WordCheck; language: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const report = useMemo(() => (developmentPreview && open ? wordReport(check) : null), [check, open]);
  if (!developmentPreview) return null;
  const copy = (en: string, tl: string) => (language === 'tl' ? tl : en);
  const title = open
    ? copy('Hide diagnostics', 'Itago ang pagsusuri')
    : copy('Test diagnostics', 'Pagsusuri sa pagsubok');
  const save = async (clipboard: boolean) => {
    if (!report) return;
    try {
      const json = JSON.stringify(report);
      if (clipboard) {
        await navigator.clipboard.writeText(json);
        setStatus(copy('Copied.', 'Nakopya.'));
      } else {
        const link = document.createElement('a');
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        link.href = url;
        link.download = 'baya-word-' + Date.now() + '.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        setStatus(copy('Download requested.', 'Hiniling ang pag-download.'));
      }
    } catch {
      setStatus(copy('Try the other save option.', 'Subukan ang ibang paraan ng pag-save.'));
    }
  };
  const download = copy('Save JSON', 'I-save ang JSON'),
    duplicate = copy('Copy JSON', 'Kopyahin ang JSON');
  return (
    <View style={styles.panel}>
      <AppButton
        compact
        tone="outlinePrimary"
        label={title}
        accessibilityLabel={title}
        onPress={() => setOpen(!open)}
      />
      {report && (
        <>
          <Text style={styles.text}>
            {copy(
              'Raw test data includes handwriting. Save locally only with permission.',
              'Kasama ang sulat sa datos. I-save lamang sa device nang may pahintulot.'
            )}
          </Text>
          <View style={styles.actions}>
            <AppButton
              compact
              fullWidth={false}
              label={download}
              accessibilityLabel={download}
              onPress={() => save(false)}
            />
            <AppButton
              compact
              fullWidth={false}
              tone="outlinePrimary"
              label={duplicate}
              accessibilityLabel={duplicate}
              onPress={() => save(true)}
            />
          </View>
          {!!status && (
            <Text accessibilityLiveRegion="polite" style={styles.text}>
              {status}
            </Text>
          )}
          <Text selectable style={styles.text}>
            {report.method} · {Math.round(report.processingTimeMs)} ms · {report.recognition} ·{' '}
            {report.assessment?.status ?? copy('ungraded', 'walang marka')}
            {'\n'}
            {report.reasons.join(' · ')}
            {'\n'}
            {copy('Validated', 'Napatunayan')} · {report.validatedTokens.map((id) => id ?? '—').join(' / ')}
            {'\n'}
            {copy('Complete sequence', 'Buong pagkakasunod')} · {report.reliableTokens.join(' / ') || '—'}
          </Text>
          {report.input.mode === 'freehand' && report.input.field.geometry && (
            <View
              style={{
                width: '100%',
                aspectRatio: report.input.field.geometry.width / report.input.field.geometry.height,
              }}
            >
              <Svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
                {report.segments.map(({ box }, i) => {
                  if (!box || !report.input.field) return null;
                  const { width, height } = report.input.field.geometry;
                  const sx = 1000 / Math.ceil(width),
                    sy = 1000 / Math.ceil(height);
                  return (
                    <Rect
                      key={'box' + i}
                      x={box.left * sx}
                      y={box.top * sy}
                      width={(box.right - box.left + 1) * sx}
                      height={(box.bottom - box.top + 1) * sy}
                      stroke={palette[i % palette.length]}
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                      fill="none"
                    />
                  );
                })}
                {report.input.field.strokes.map((line, i) => {
                  const owner = report.segments.findIndex((s) => s.strokeIds.includes(i));
                  return (
                    <Path
                      key={i}
                      d={strokePath(line) + ' l0.01,0'}
                      fill="none"
                      strokeLinecap="round"
                      strokeWidth={3}
                      vectorEffect="non-scaling-stroke"
                      stroke={owner < 0 ? Colors.textMuted : palette[owner % palette.length]}
                    />
                  );
                })}
              </Svg>
            </View>
          )}
          {report.segments.map(({ kind, strokeIds, reason, shape, validatedToken: id, modifier, box, parts }, i) => (
            <Text
              key={i}
              selectable
              style={[
                styles.text,
                { borderLeftWidth: 4, paddingLeft: 8, borderLeftColor: palette[i % palette.length] },
              ]}
            >
              {i + 1} · {kind} · {id ?? '—'} · {copy('predicted', 'hula')} {id ? modifier : '—'} ·{' '}
              {reason ?? shape?.reason ?? kind}
              {'\n'}
              {copy('Stroke IDs', 'Mga ID ng guhit')} {strokeIds.join(', ') || '—'}
              {box && ' · [' + [box.left, box.top, box.right, box.bottom].join(', ') + ']'}
              {!!parts?.length &&
                '\n' + parts.map((p) => p.role + ' [' + p.strokeIds.join(', ') + ']').join(' · ')}
              {shape &&
                '\nSNN ' +
                  shape.snn.toFixed(3) +
                  ' · SSIM ' +
                  shape.foregroundSSIM.toFixed(3) +
                  ' · Fusion ' +
                  shape.fusion.toFixed(3)}
              {shape?.extraBranch && ' · extraBranch'}
              {shape?.missingBranch && ' · missingBranch'}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  text: { fontFamily: FontFamily.body, color: Colors.textPrimary, fontSize: 14, lineHeight: 20 },
});
