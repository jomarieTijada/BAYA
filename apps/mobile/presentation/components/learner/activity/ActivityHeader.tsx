import React from 'react';

import { LearnerPageHeader } from '../LearnerPageHeader';

export type ActivityHeaderProps = {
  action?: React.ReactNode;
  currentStep?: number;
  onBack: () => void;
  onOpenSettings?: () => void;
  subtitle: string;
  title: string;
  totalSteps?: number;
};

/** Backwards-compatible activity API backed by the shared learner page header. */
export function ActivityHeader({
  action,
  currentStep,
  onBack,
  onOpenSettings,
  subtitle,
  title,
  totalSteps,
}: ActivityHeaderProps) {
  return (
    <LearnerPageHeader
      action={action}
      onBack={onBack}
      onOpenSettings={onOpenSettings}
      progress={(() => {
        if (totalSteps) {
          return { current: currentStep ?? 1, total: totalSteps };
        } else {
          return undefined;
        }
      })()}
      subtitle={subtitle}
      testID="activity-header"
      title={title}
    />
  );
}
