import React from 'react';
import { LearnerAppShell } from '../LearnerAppShell';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import { ActivityHeader, type ActivityHeaderProps } from './ActivityHeader';

type Props = ActivityHeaderProps & {
  children: React.ReactNode;
  testID?: string;
  footer?: React.ReactNode;
  floatingFooter?: boolean;
};

export function TopicLayout({ children, testID, footer, floatingFooter, ...header }: Props) {
  return (
    <LearnerAppShell
      activeRoute="/learner/lessons"
      backgroundColor="#FFFDF7"
      showBottomNavigation={false}
      header={<ActivityHeader onOpenSettings={() => openLearnerSettings()} {...header} />}
      floatingFooter={floatingFooter}
      footer={footer}
      testID={testID}
    >
      {children}
    </LearnerAppShell>
  );
}
