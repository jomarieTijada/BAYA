import { dashboardForEntry } from '../application/cloud/learnerEntry';
import React from 'react';
import { Redirect, Stack, useRouter, usePathname } from 'expo-router';
import { LandingHero } from '../presentation/components/landing/LandingHero';

export default function HomeScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const dashboard = dashboardForEntry();
  if (dashboard) return <Redirect href={dashboard} />;
  return (
    <>
      <Stack.Screen options={{ title: 'BAYA · Learn Baybayin' }} />
      <LandingHero
        introductionEligible={pathname === '/'}
        onLearnerPress={() => router.push('/learner/password')}
        onMentorPress={() => router.push('/mentor')}
      />
    </>
  );
}
