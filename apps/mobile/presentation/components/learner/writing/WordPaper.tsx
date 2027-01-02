import { AppIcon } from '../../ui/AppIcon';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WritingCanvas, type WritingCanvasSize } from './WritingCanvas';
import { type Copy, styles } from './WordControls';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { type StrokeData } from '../../../../content/writingEngine';
import { lineLayout } from '../../../../application/wordRecognition/notebook';
import type { PracticeMode } from '../../../../application/wordRecognition/practiceModes';
import { Colors } from '../../../../constants/theme';

type Props = {
  mode: PracticeMode;
  ids: string[];
  copy: Copy;
  hint: boolean;
  busy: boolean;
  drawing: boolean;
  active: number;
  select: (i: number) => void;
  ink: StrokeData[];
  issues: number[];
  matched: number[];
  change: (i: number, value: StrokeData) => void;
  resize: (i: number, size: WritingCanvasSize) => void;
  setDrawing: (value: boolean) => void;
  fault: (i: number, issue: 'overflow' | 'interrupted') => void;
};
const empty: StrokeData = [];

// Keep the page, guide and feedback out of the animation-frame update path.
function FieldCanvas({
  strokes,
  commit,
  ...props
}: Omit<React.ComponentProps<typeof WritingCanvas>, 'onChange'> & {
  commit: (ink: StrokeData) => void;
}) {
  const [draft, setDraft] = useState<StrokeData | null>(null);
  return (
    <WritingCanvas
      {...props}
      strokes={draft ?? strokes}
      onChange={setDraft}
      onStrokeEnd={(value) => {
        setDraft(null);
        commit(value);
      }}
    />
  );
}

export function WordPaper({
  mode,
  ids,
  copy,
  hint,
  busy,
  drawing,
  active,
  select,
  ink,
  issues,
  matched,
  change,
  resize,
  setDrawing,
  fault,
}: Props) {
  const boxes = mode === 'guided';
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const { step, side, start } = lineLayout(width, height, ids.length);
  // Keep a pair of signs side by side even on tall, narrow paper.
  const across = Math.max(1, width >= height || ids.length <= 2 ? ids.length : Math.ceil(ids.length / 2));
  const rows = Math.ceil(ids.length / Math.max(1, across));
  const boxSize = Math.max(
    1,
    Math.floor(Math.min((height + 12) / Math.max(1, rows) - 44, (width + 12) / Math.max(1, across) - 12))
  );
  return (
    <View
      testID="word-viewport"
      style={paper.viewport}
      onLayout={({ nativeEvent: { layout } }) => {
        if (boxes && layout.width > 0 && layout.height > 0)
          setSize({ width: layout.width, height: layout.height });
      }}
    >
      {boxes ? (
        <View style={paper.strip}>
          {ids.map((id, i) => {
            const marked = issues.includes(i);
            const done = matched.includes(i);
            const selected = active === i;
            const color = marked
              ? Colors.error
              : done
                ? Colors.success
                : selected
                  ? '#B3480D'
                  : Colors.textSecondary;
            const label = copy('Character ', 'Simbolo ') + (i + 1);
            return (
              <View key={i} style={{ width: boxSize, gap: 6 }}>
                <View style={[styles.row, { height: 26, justifyContent: 'center' }]}>
                  <Text style={[styles.caption, { color }]}>{boxSize < 100 ? i + 1 : label}</Text>
                  {(done || marked) && (
                    <AppIcon
                      name={done ? 'circleCheck' : 'help'}
                      color={done ? 'success' : 'error'}
                      size={18}
                    />
                  )}
                </View>
                <View style={{ height: boxSize }}>
                  <FieldCanvas
                    compact
                    dense
                    fillHeight
                    label={label}
                    disabled={busy || done || (drawing && !selected)}
                    strokes={ink[i] ?? empty}
                    commit={(v) => change(i, v)}
                    onSizeChange={(s) => resize(i, s)}
                    onStrokeActive={(value) => {
                      if (value) select(i);
                      setDrawing(value);
                    }}
                    onInputFault={(issue) => fault(i, issue)}
                    hintImage={hint ? getBaybayinTracingGuide(id) : undefined}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <FieldCanvas
            compact
            dense
            fillHeight
            uniformInk
            aspectAwareInput
            disabled={busy}
            label={copy('Baybayin writing area', 'Lugar ng pagsusulat ng Baybayin')}
            strokes={ink[0] ?? empty}
            commit={(v) => change(0, v)}
            onSizeChange={(size) => {
              setSize(size);
              resize(0, size);
            }}
            onStrokeActive={setDrawing}
            onInputFault={(issue) => fault(0, issue)}
          >
            {hint &&
              ids.map((id, i) => {
                const x = start + i * step + (step - side) / 2;
                return (
                  <GavinoGlyph
                    key={i}
                    source={getBaybayinTracingGuide(id)}
                    testID="writing-trace-guide"
                    style={{
                      position: 'absolute',
                      opacity: 0.16,
                      width: side,
                      height: side,
                      top: (height - side) / 2,
                      left: x,
                    }}
                  />
                );
              })}
          </FieldCanvas>
        </View>
      )}
    </View>
  );
}
const paper = StyleSheet.create({
  viewport: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
