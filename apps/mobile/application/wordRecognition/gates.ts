import { Platform } from 'react-native';
import { approvedCurriculum } from '../../content/approvedCurriculum';
import type { Module } from '../../content/modules/catalog';

export const developmentPreview =
  Platform.OS === 'web' && (__DEV__ || process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW === '1');

//
export function canPractice(modules: readonly Pick<Module, 'id' | 'status'>[]) {
  if (Platform.OS !== 'web') return false;
  if (developmentPreview) return true;
  return approvedCurriculum.length > 0 && approvedCurriculum.every(({ id }) =>
    modules.some(module => module.id === id && module.status === 'completed')
  );
}
