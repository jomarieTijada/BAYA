import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { strokePath } from '../../../../content/writingEngine';
import { Colors } from '../../../../constants/theme';
import { message, type CharacterReview } from '../../../../application/wordRecognition/feedback';
import type { WordInput, Field } from '../../../../application/wordRecognition/service';
import type { wordGuide } from '../../../../application/wordRecognition/notebook';
import { AppButton } from '../../ui/AppButton';
import { AppIcon } from '../../ui/AppIcon';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { WritingFeedback } from './BayaWritingGuide';
import { presentTopPrediction } from './recognitionPresentation';
import { WordTutorial, reviewSteps } from './WordTutorial';
import { styles, type Copy } from './WordControls';

function Handwriting({ field, ids, missing }: { field: Field; ids?: number[]; missing: string }) {
  const strokes = ids ? ids.map((i) => field.strokes[i]).filter(line => line?.length) : field.strokes;
  if (!strokes.length) return <Text style={styles.caption}>{missing}</Text>;
  // Use the original canvas aspect ratio, including detached dots and crosses.
  const aspect = field.geometry.width / field.geometry.height;
  const paths = strokes.map((line) => line.map((p) => ({ x: p.x * aspect, y: p.y })));
  const points = paths.flat();
  const xs = points.map((p) => p.x * 1000),
    ys = points.map((p) => p.y * 1000);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const pad = Math.max(45, Math.max(w, h) * 0.12);
  return (
    <Svg
      testID="review-ink"
      width="100%"
      height="100%"
      viewBox={[x - pad, y - pad, w + pad * 2, h + pad * 2].join(' ')}
      preserveAspectRatio="xMidYMid meet"
    >
      {paths.map((line, i) => (
        <Path
          key={i}
          d={strokePath(line) + (line.length === 1 ? ' l0.01,0' : '')}
          stroke={Colors.textPrimary}
          strokeWidth={Math.max(12, Math.max(w, h) * 0.04)}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}

type Props = {
  target: string;
  guide: ReturnType<typeof wordGuide>;
  review: CharacterReview;
  input: WordInput;
  copy: Copy;
  language: string;
  width: number;
  height: number;
  success: boolean;
  onAction: () => void;
  tutorial?: boolean;
  actionLabel?: string;
  summary?: React.ReactNode;
  successMessage?: string;
};

export function WordReview({
  target,
  guide,
  review,
  input,
  copy,
  language,
  width,
  height,
  success,
  onAction,
  tutorial = false,
  actionLabel,
  summary,
  successMessage,
}: Props) {
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      review.findIndex((r) => !r.matched)
    )
  );
  const tabs = useRef<View>(null);
  const canvas = useRef<View>(null);
  const feedbackTarget = useRef<View>(null);
  const action = useRef<View>(null);
  const item = review[selected];
  const field = input.mode === 'guided' ? input.fields[selected] : input.field;
  const { chars, control, scale } = useLayoutMetrics();
  const stacked = width < chars(63);
  const dense = height < control * 11 * scale;
  const side = Math.max(80, Math.min(170, (height - 178) * 0.7, width * (stacked ? 0.34 : 0.22)));
  const glyphSize = Math.min(side, width * (stacked ? 0.38 : 0.25) - 12);
  const label = actionLabel ?? (success ? copy('Next word', 'Susunod na salita') : copy('Retry', 'Ulitin'));
  const actionButton = <View ref={action} collapsable={false}>
    <AppButton compact label={label} accessibilityLabel={label} onPress={onAction} style={s.action} />
  </View>;
  const feedback = item.matched
    ? success
      ? successMessage ?? copy('Great work!', 'Magaling!')
      : copy('You got it!', 'Tama!')
    : message(item.reason, language);
  return (
    <ScrollView testID="word-review" contentContainerStyle={{ gap: dense ? 10 : 16 }}>
      <View style={s.header}>
        <Text style={[styles.heading, { fontSize: dense ? 22 : 28, color: '#843D08' }]}>{success ? target : copy('Try again', 'Subukang muli')}</Text>
        {tutorial && <WordTutorial title={copy('How to review your word', 'Gabay sa pagsusuri')}
          targets={{ tabs, canvas, feedback: feedbackTarget, action }}
          steps={reviewSteps(copy, item.whole, success, review.some(unit => unit.matched))} />}
        {!item.whole && (
          <View ref={tabs} collapsable={false} style={s.tabs}>
            {review.map((unit, i) => {
              const name = success ? guide.units[i].sound.toUpperCase() : String(i + 1);
              const active = selected === i;
              const status = unit.matched ? copy('Correct', 'Tama') : copy('Try again', 'Subukang muli');
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${copy("Character", "Simbolo")} ${i + 1}, ${success ? name + ", " : ""}${status}`}
                  testID={`review-character-${i}`}
                  onPress={() => setSelected(i)}
                  style={({ pressed }) => [
                    s.tab,
                    {
                      backgroundColor: unit.matched ? '#DDF8EA' : '#FFF0CB',
                      borderColor: active ? (unit.matched ? '#09845C' : '#DB7010') : 'transparent',
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <AppIcon
                    name={unit.matched ? 'circleCheck' : 'help'}
                    color={unit.matched ? 'success' : 'accent'}
                    size={18}
                  />
                  <Text
                    style={[
                      styles.caption,
                      {
                        color: unit.matched ? '#116445' : '#914507',
                        fontSize: 17,
                      },
                    ]}
                  >
                    {name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      {summary}
      <View
        style={{
          flexDirection: stacked ? 'column' : 'row',
          alignItems: 'center',
          gap: dense ? 12 : 20,
        }}
      >
        <View
          style={{
            flex: stacked ? undefined : 1.65,
            width: stacked ? '100%' : undefined,
            gap: 12,
          }}
        >
          <View ref={canvas} collapsable={false} style={styles.row}>
            {success && (
              <View style={[s.sample, { backgroundColor: '#FFF3D5' }]} testID="review-guide">
                <Text style={[styles.caption, { color: '#8C490C' }]}>
                  {copy('Guide', 'Gabay') + ' · ' + guide.units[selected].sound.toUpperCase()}
                </Text>
                <View style={[styles.row, { height: side }]}>
                  <GavinoGlyph source={getBaybayinTracingGuide(item.id)} style={{ width: glyphSize, height: glyphSize }} />
                </View>
              </View>
            )}
            <View style={[s.sample, { backgroundColor: item.matched ? '#E5FAF0' : '#F3F6FB' }]}>
              <Text style={styles.caption}>{copy('Your writing', 'Iyong sulat')}</Text>
              <View
                style={{
                  height: side,
                  width: '100%',
                  justifyContent: 'center',
                }}
              >
                <Handwriting
                  field={field}
                  ids={input.mode === 'guided' || item.whole ? undefined : item.strokeIds}
                  missing={copy('Not yet written', 'Wala pang sulat')}
                />
              </View>
            </View>
          </View>
          {!stacked && actionButton}
        </View>
        <View ref={feedbackTarget} collapsable={false}
          style={{
            flex: stacked ? undefined : 1,
            width: stacked ? '100%' : undefined,
          }}
        >
          <WritingFeedback
            dense={dense}
            mascotSize={Math.min(190, side * 1.24)}
            checked
            displayMessage={feedback}
            prediction={success && item.prediction ? presentTopPrediction(item.prediction) : undefined}
          />
        </View>
        {stacked && actionButton}
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    paddingRight: 52,
    minHeight: 44,
  },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: {
    minHeight: 44,
    minWidth: 56,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderRadius: 15,
  },
  sample: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 18,
    padding: 8,
    gap: 5,
  },
  action: { minHeight: 44 },
});
