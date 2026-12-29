import React, { type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLayoutMetrics } from '../../hooks/useLayoutMetrics';

type Props = {
  children: ReactNode;
  maxWidth?: number;
  horizontalPadding?: number;
  verticalSpacing?: number;
  testID?: string;
  onViewportHeightChange?: (height: number) => void;
  alignTop?: boolean;
};

/** Centers content when it fits; allows vertical reading when space runs out. */
export function LearnerScreenContainer({ children, maxWidth = 1200, horizontalPadding, verticalSpacing, testID, onViewportHeightChange, alignTop = false }: Props) {
  const { inset, gap } = useLayoutMetrics();
  return (
    <ScrollView onLayout={event => onViewportHeightChange?.(Math.max(0, event.nativeEvent.layout.height - 2 * (verticalSpacing ?? gap)))} style={styles.scroll} contentContainerStyle={[styles.viewport, {
      paddingHorizontal: horizontalPadding ?? inset,
      paddingVertical: verticalSpacing ?? gap,
      justifyContent: alignTop ? 'flex-start' : 'center',
    }]} testID={testID}>
      <View style={[styles.content, { maxWidth }]}>{children}</View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0, width: '100%' },
  viewport: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', minWidth: 0, flexShrink: 0 },
});
