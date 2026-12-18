import React, { useCallback } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/theme';
import { useLocalization } from '../../localization/LocalizationProvider';
import { localeFor } from '../../localization/core';
import { Text } from '../../localization/components';
import { useCloudServices, failureMessage } from '../../modules/cloud/services';
import type { LearnerProgressSummary, TopicProgress } from '../../modules/progress/contracts';
import { useCloudRead } from '../../modules/progress/useCloudRead';
import { syncTime } from '../../modules/progress/presentation';
import { ProgressPage, p } from './ProgressPage';
import { Notice } from '../mentor/FeatureScreen';
import { AppButton } from '../ui/AppButton';

export function LearnerProgressDetail({ workspaceId, profileId }: { workspaceId: string; profileId: string }) {
  const services = useCloudServices();
  const { result, refresh } = useCloudRead(useCallback(() => services.progress.learner(workspaceId, profileId), [services, workspaceId, profileId]));
  return <ProgressPage title="Learner Progress" subtitle="Synchronized topic completion" onBack={() => router.replace({ pathname: '/mentor/workspaces/[id]', params: { id: workspaceId } })}>
    {!result ? <Notice busy text="Loading learner progress…" />
      : !result.ok ? <View style={[p.card, styles.card]}>
        <Notice text={failureMessage[result.code]} />
        <AppButton label="TRY AGAIN" accessibilityLabel="Retry learner progress" onPress={refresh} />
      </View>
      : <ProgressBreakdown learner={result.data.learner} topics={result.data.topics} />}
  </ProgressPage>;
}

function ProgressBreakdown({ learner, topics }: { learner: LearnerProgressSummary; topics: TopicProgress[] }) {
  const { language } = useLocalization();
  const modules = new Map<string, TopicProgress[]>();
  for (const topic of topics) {
    const group = modules.get(topic.moduleTitle);
    if (group) group.push(topic);
    else modules.set(topic.moduleTitle, [topic]);
  }
  return <>
    <View style={[p.card, styles.card]}>
      <Text style={[p.title, styles.title]} verbatim>{learner.displayName}</Text>
      <Text style={[p.text, styles.detail]}>{learner.lastSyncedAt
        ? `${learner.completedTopics} of ${learner.totalTopics} topics completed · ${learner.percentage}%`
        : 'No synchronized progress yet'}</Text>
      <Text style={[p.text, styles.detail]}>Last synchronized: {syncTime(learner.lastSyncedAt, new Date(), language)}</Text>
    </View>
    {Array.from(modules, ([moduleTitle, rows]) => {
      const completed = rows.filter(topic => topic.completedAt).length;
      return <View key={moduleTitle} style={[p.card, styles.card]}>
        <View style={[p.row, styles.row]}>
          <Text accessibilityRole="header" style={[p.name, styles.heading]}>{moduleTitle}</Text>
          <Text style={[p.name, styles.detail]}>{learner.lastSyncedAt
            ? `${completed} of ${rows.length} topics completed · ${Math.round(100 * completed / rows.length)}%`
            : 'Not synchronized'}</Text>
        </View>
        {rows.map(topic => <View key={topic.topicKey} style={[p.row, styles.row, styles.topic]}>
          <Text style={[p.text, styles.topicTitle]}>{topic.title}</Text>
          <Text style={[p.text, styles.detail]}>{topic.completedAt
            ? `✓ Completed · ${new Date(topic.completedAt).toLocaleDateString(localeFor(language))}`
            : learner.lastSyncedAt ? 'Not completed' : 'Not synchronized'}</Text>
          {!!learner.lastSyncedAt && <Text style={[p.name, styles.amount]}>{topic.completedAt ? '100%' : '0%'}</Text>}
        </View>)}
      </View>;
    })}
  </>;
}

const styles = StyleSheet.create({
  card: { padding: 12, borderRadius: 18, gap: 4 },
  title: { fontSize: 20 },
  detail: { fontSize: 13 },
  row: { gap: 8, justifyContent: 'space-between' },
  heading: { flexGrow: 1, fontSize: 16 },
  topic: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, paddingTop: 6, marginTop: 3 },
  topicTitle: { flexGrow: 1, flexBasis: 160, fontSize: 14 },
  amount: { minWidth: 38, textAlign: 'right', fontSize: 13 },
});
