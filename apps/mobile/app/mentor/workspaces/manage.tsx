import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { MentorBoundary } from '../../../presentation/components/mentor/WorkspaceScreens';
import { WorkspaceManageScreen } from '../../../presentation/components/mentor/WorkspaceManageScreen';
export default function ManageWorkspace() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MentorBoundary><WorkspaceManageScreen key={id} id={id || ''} /></MentorBoundary>;
}
