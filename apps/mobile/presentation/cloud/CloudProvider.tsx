import { configuredServices, watchMentorSession, watchAppState } from '../../application/cloud/runtime';
import { MentorSessionRevisionContext } from './mentorSessionRevision';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppButton } from '../components/ui/AppButton';
import { Text } from '../localization/components';
import { CloudServicesContext } from './services';
import { restoreOnStartup } from '../../application/cloud/learnerEntry';

export function CloudProvider({ children }: React.PropsWithChildren) {
  const value = configuredServices();
  const [startup, setStartup] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void restoreOnStartup(value, signal).then(ready => {
      if (!signal.aborted) setStartup(ready ? 'ready' : 'error');
    });
    return () => controller.abort();
  }, [value, attempt]);
  const [mentorRevision, setMentorRevision] = useState(0);
  useEffect(() => watchMentorSession(() => setMentorRevision(n => n + 1)), []);
  useEffect(watchAppState, []);
  if (startup === 'error') return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 }}>
    <Text>Could not open your saved session on this device.</Text>
    <AppButton accessibilityLabel="Retry" label="Retry" fullWidth={false} onPress={() => {
      setStartup('loading');
      setAttempt(n => n + 1);
    }} />
  </View>;
  if (startup === 'loading') return null;
  return <CloudServicesContext.Provider value={value}><MentorSessionRevisionContext.Provider value={mentorRevision}>{children}</MentorSessionRevisionContext.Provider></CloudServicesContext.Provider>;
}
