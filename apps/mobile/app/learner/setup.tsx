import React from 'react';
import { router } from 'expo-router';
import { FeatureScreen } from '../../components/mentor/FeatureScreen';
import { LearnerPasswordForm } from '../../components/learner/LearnerPasswordForm';

export default function LearnerSetupScreen() {
  return (
    <FeatureScreen wide title="CREATE LEARNER ACCOUNT" subtitle="Create an account to save your learning progress." onBack={() => router.replace('/learner/password')}>
      <LearnerPasswordForm mode="create" />
    </FeatureScreen>
  );
}
