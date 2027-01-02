import React, { useState } from 'react';
import { StyleSheet, View, type ImageProps, type StyleProp, type ViewStyle } from 'react-native';
import { guidePlacement } from '../../../content/baybayinTracingGuides';
import { Image } from '../../localization/components';

type Props = Pick<ImageProps, 'accessibilityLabel' | 'accessible' | 'testID' | 'onError' | 'tintColor'> & {
  source: number;
  style: StyleProp<ViewStyle>;
};

/** Shared display-only artwork. The writing surface captures learner paths separately. */
export function GavinoGlyph({ source, style, ...props }: Props) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const { x, y, width, height } = guidePlacement(source, frame.width, frame.height);
  return (
    <View pointerEvents="none" style={[style, styles.frame]} onLayout={({ nativeEvent: { layout } }) => {
      const { width, height } = layout;
      setFrame(old => old.width === width && old.height === height ? old : { width, height });
    }}>
      <Image {...props} source={source} resizeMode="contain" resizeMethod="scale" fadeDuration={0}
        style={{ position: 'absolute', left: x, top: y, width, height }} />
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden' } });
