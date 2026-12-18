import { Platform } from 'react-native';
import type { Module } from '../../content/modules/catalog';

// Preview builds are separate from the ordinary learner release. No quiz/reward path.
export const previewEnabled = false;
export const developmentPreview =
  Platform.OS === 'web' && (__DEV__ || process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW === '1');
export function canPractice(modules: readonly Pick<Module, 'status'>[]) {
  return (
    developmentPreview ||
    (Platform.OS === 'web' &&
      previewEnabled &&
      modules.length > 0 &&
      modules.every((m) => m.status === 'completed'))
  );
}
