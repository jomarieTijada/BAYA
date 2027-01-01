import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useDialogBack } from '../../../hooks/useDialogBack';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { Tool, styles, type Copy } from './WordControls';

type Props = {
  copy: Copy;
  maxWidth: number;
  onClose: () => void;
  children: (width: number, height: number) => React.ReactNode;
};

export function WordPopup({ copy, maxWidth, onClose, children }: Props) {
  const insets = React.useContext(SafeAreaInsetsContext);
  const viewport = useResponsiveLayout();
  const side = Math.max(insets?.left ?? 0, insets?.right ?? 0);
  const width = Math.min(maxWidth, viewport.width - 2 * side - 20);
  const height = viewport.height - (insets?.top ?? 0) - (insets?.bottom ?? 0);
  useDialogBack(true, onClose, false);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={[local.shade, { paddingTop: insets?.top, paddingBottom: insets?.bottom }]}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        <View testID="word-popup" accessibilityViewIsModal role="dialog" style={[
          styles.panel, { width, maxHeight: height - 20, gap: 8 },
          (height < 510 || width < 360) && { padding: 10 },
        ]}>
          <Tool label={copy('Close', 'Isara')} icon="close" hideText
            style={{ position: 'absolute', right: 10, top: 8, zIndex: 1 }} onPress={onClose} />
          {children(width, height)}
        </View>
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(41,30,18,.38)', justifyContent: 'center', alignItems: 'center' },
});
