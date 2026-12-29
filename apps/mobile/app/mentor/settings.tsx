import { StorybookSettings } from '../../presentation/components/landing/StorybookSettings';
import React from 'react';
import { router } from 'expo-router';
import { FeatureScreen } from '../../presentation/components/mentor/FeatureScreen';
import { LanguageSelector } from '../../presentation/localization/LanguageSelector';
/** Device preference is available offline and does not require authentication. */
export default function Settings() {
  return <FeatureScreen title="Settings" subtitle="" onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/mentor/workspaces'); }}><LanguageSelector compact /><StorybookSettings compact /></FeatureScreen>;
}
