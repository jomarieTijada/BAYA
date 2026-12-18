import { AchievementNotice } from '../../components/learner/achievements/AchievementNotice';
import React from 'react';
import { dashboardForEntry } from '../../modules/cloud/learnerEntry';
import { Redirect, Stack, useGlobalSearchParams, usePathname } from 'expo-router';

import { Colors } from '../../constants/theme';

/**
 * Learner route boundary only.
 *
 * Onboarding screens such as `setup` own only onboarding navigation. Main
 * learner screens compose their dashboard chrome explicitly, so it can never
 * leak into onboarding through a shared layout wrapper.
 */
export default function LearnerLayout() {
  const path = usePathname();
  const { mode } = useGlobalSearchParams();
  const signIn = path === '/learner/password' && mode !== 'change' && mode !== 'setup';
  const recovery = path === '/learner/recovery' && mode !== 'create';
  const dashboard = dashboardForEntry();
  const onboarding = signIn || path === '/learner' || path === '/learner/welcome' || path === '/learner/setup';
  if (dashboard && (onboarding || dashboard === '/mentor/workspaces')) return <Redirect href={dashboard} />;
  if (!dashboard && !signIn && !recovery && path !== '/learner/setup') {
    return <Redirect href="/learner/password" />;
  }
  return (
    <><Stack
      screenOptions={{
        animation: 'fade',
        contentStyle: { backgroundColor: Colors.background, flex: 1 },
        headerShown: false,
      }}
    /><AchievementNotice /></>
  );
}
