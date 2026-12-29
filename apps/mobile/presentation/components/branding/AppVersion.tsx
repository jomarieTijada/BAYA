import React from 'react';
import { StyleSheet } from 'react-native';
import { expo } from '../../../app.json';
import { Colors, FontFamily } from '../../../constants/theme';
import { Text } from '../../localization/components';

// Read the running shell, including when it was loaded from the offline cache.
export function AppVersion() {
  const build = typeof document !== 'undefined'
    ? document.querySelector<HTMLMetaElement>('meta[name="baya-build"]')?.content
    : undefined;

  return (
    <Text verbatim testID="app-version" style={styles.label}>
      {build ? `v${expo.version}+${build}` : `v${expo.version}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    alignSelf: 'flex-end',
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 4,
  },
});
