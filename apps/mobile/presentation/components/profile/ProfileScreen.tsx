import { useContentWidth, useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import React, { useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { dashboardForEntry, enteredRole } from '../../../application/cloud/learnerEntry';
import { avatarNames, editLearner, loadProfile, type Avatar, type ProfileView, type Role } from '../../../application/profile/profileService';
import { Colors, FontFamily } from '../../../constants/theme';
import { useCloudServices } from '../../cloud/services';
import { MentorSessionRevisionContext } from '../../cloud/mentorSessionRevision';
import { Pressable, Text } from '../../localization/components';
import { useLocalization } from '../../localization/LocalizationProvider';
import { formatDate } from '../../localization/core';
import { ProgressPage, p } from '../progress/ProgressPage';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppTextInput } from '../ui/AppTextInput';
import { BayaDialog } from '../ui/BayaDialog';
import { PendingScreen } from '../ui/PendingIndicator';
import { WalletButton } from '../learner/rewards/WalletButton';
import { openLearnerSettings } from '../learner/settings/LearnerSettingsOverlay';
import { LearnerActionMenu } from '../learner/LearnerActionMenu';
import { MentorActionMenu } from '../mentor/MentorActionMenu';

function EditProfile({ profile, onClose, onSaved }: {
  profile: ProfileView; onClose: () => void; onSaved: () => void;
}) {
  const services = useCloudServices();
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState<Avatar>(profile.learning!.avatar);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const save = async () => {
    if (lock.current) return;
    if (!name.trim()) { setError('Please enter your name.'); return; }
    lock.current = true;
    setBusy(true);
    try {
      await editLearner(services, profile.id, name, avatar);
      onSaved();
    } catch {
      setError('Could not save your profile. Please try again.');
      setBusy(false);
      lock.current = false;
    }
  };
  return <BayaDialog visible variant="form" title="Edit profile" onDismiss={onClose}
    primaryAction={{ label: 'Save', loading: busy, onPress: save }}
    secondaryAction={{ label: 'Cancel', onPress: onClose }}>
    <AppTextInput label="Your Name" density="compact" maxLength={100} editable={!busy} value={name} error={error}
      onChangeText={value => { setName(value); setError(''); }} />
    <Text style={styles.label}>Choose an avatar</Text>
    <View style={styles.choices}>
      {(Object.keys(avatarNames) as Avatar[]).map(icon =>
        <Pressable key={icon} accessibilityRole="radio" accessibilityLabel={avatarNames[icon]}
          accessibilityState={{ checked: avatar === icon }} onPress={() => setAvatar(icon)} disabled={busy}
          style={[styles.choice, avatar === icon && styles.selected]}>
          <AppIcon name={icon} size={25} color="avatarIcon" />
        </Pressable>)}
    </View>
  </BayaDialog>;
}

function useProfileStyles() {
  const { gap, inset, body, heading, control } = useLayoutMetrics();
  return {
    panel: { padding: inset, gap, borderRadius: inset + 8 },
    title: { fontSize: heading, lineHeight: heading + 4 },
    label: { fontSize: body, lineHeight: body + 3 },
    detail: { fontSize: body, lineHeight: body + 3 },
    avatar: { width: control + gap, height: control + gap },
  };
}

function LearningCard({ learning }: { learning: NonNullable<ProfileView['learning']> }) {
  const { language } = useLocalization();
  const sizes = useProfileStyles();
  const { gap } = useLayoutMetrics();
  const { progress, achievements, current, wallet } = learning;
  return <View style={[p.card, styles.card, sizes.panel]}>
    <View style={styles.row}>
      <Text style={[styles.heading, sizes.title]}>Learning progress</Text>
      <WalletButton wallet={wallet} />
    </View>
    {current && <Text style={[p.text, sizes.detail]}>{current}</Text>}
    <View style={[styles.track, { height: gap }]} accessibilityRole="progressbar" accessibilityValue={{ now: progress.percentage, min: 0, max: 100 }}>
      <View style={[styles.fill, { width: `${progress.percentage}%` }]} />
    </View>
    <View style={[styles.row, { gap }]}>
      <Text style={[styles.label, sizes.label]}>Topics completed · {progress.completedTopicsCount} / {progress.totalTopicsCount} ({progress.percentage}%)</Text>
      <Text style={[styles.label, sizes.label]}>Completed lessons · {progress.completedCount} / {progress.totalLessons}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Achievements" onPress={() => router.push('/learner/achievements')}
      style={[styles.row, styles.earned, { padding: gap }]}>
      <AppIcon name="achievement" size={24} color="accent" />
      <View style={styles.flex}>
        <Text style={[styles.label, sizes.label]}>Achievements · {achievements.length}</Text>
        {achievements.slice(0, 2).map((title, i) => <Text verbatim key={i} style={[styles.detail, sizes.detail]}>{title[language]}</Text>)}
      </View>
      <AppIcon name="chevronRight" size={22} color="primaryText" />
    </Pressable>
  </View>;
}

export function ProfileScreen({ role }: { role: Role }) {
  const services = useCloudServices();
  const revision = useContext(MentorSessionRevisionContext);
  const { width, gap, inset, chars, heading } = useLayoutMetrics();
  const [available, measure] = useContentWidth(width - 2 * inset);
  const sizes = useProfileStyles();
  const paired = available >= chars(68) + 4 * inset + gap;
  const { language } = useLocalization();
  const [profile, setProfile] = useState<ProfileView>();
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const learner = role === 'learner';
  const retry = () => setRefresh(value => value + 1);
  useFocusEffect(useCallback(() => {
    void revision;
    void refresh;
    let active = true;
    setProfile(undefined);
    setError(false);
    setEditing(false);
    const show = (value: ProfileView) => { if (active) setProfile(value); };
    if (enteredRole() === role) {
      void loadProfile(role, services, show).then(show).catch(() => {
        if (active) { setProfile(undefined); setError(true); }
      });
    }
    return () => { active = false; };
  }, [role, services, refresh, revision]));
  if (enteredRole() !== role) return <Redirect href={dashboardForEntry() ?? (learner ? '/learner/password' : '/mentor')} />;
  const back = () => router.dismissTo(learner ? '/learner/home' : '/mentor/workspaces');
  const account = profile?.account;
  return <ProgressPage title="Profile" onBack={back}>
    {error ? <View style={styles.card}>
      <Text accessibilityRole="alert">Could not open your profile.</Text>
      <AppButton label="Try again" accessibilityLabel="Try again" compact onPress={retry} />
    </View> : !profile || !account ? <PendingScreen label="Loading…" /> :
      <View onLayout={measure} style={[styles.columns, { gap }, paired && styles.wide]} testID="profile-content">
        <View style={[p.card, styles.card, sizes.panel, paired && styles.flex]}>
          <View style={[styles.row, { flexWrap: "nowrap" }]}>
            <View style={[styles.avatar, sizes.avatar]}>
            {profile.learning ? <AppIcon name={profile.learning.avatar} color="avatarIcon" size={heading + 6} /> :
              <Text verbatim style={p.name}>{profile.name.trim().slice(0, 1).toLocaleUpperCase()}</Text>}
          </View>
            <View style={styles.flex}>
              <Text style={[p.name, sizes.title]} verbatim>{profile.name}</Text>
              <Text style={[styles.label, sizes.label]}>{learner ? 'Learner' : 'Mentor'}</Text>
            </View>
          </View>
          {!!account.email && <Text selectable verbatim style={[styles.detail, sizes.detail]}>{account.email}</Text>}
          {!!account.publicId && <Text selectable style={[styles.detail, sizes.detail]}>BAYA Learner ID · <Text verbatim>{account.publicId}</Text></Text>}
          {!!profile.created && <Text style={[styles.detail, sizes.detail]}>Account created · {formatDate(language, profile.created)}</Text>}
          {learner && <AppButton compact icon="pencil" label="Edit profile" accessibilityLabel="Edit profile" onPress={() => setEditing(true)} />}
          <AppButton compact tone="muted" label="Account settings" accessibilityLabel="Account settings" icon="settings"
            onPress={learner ? openLearnerSettings : () => router.push('/mentor/settings')} />
          {learner ? <LearnerActionMenu logoutOnly /> : <MentorActionMenu logoutOnly />}
        </View>
        <View style={[styles.details, { gap }, paired && { flex: 1.4 }]}>
          {profile.learning && <LearningCard learning={profile.learning} />}
          <View style={[p.card, styles.card, sizes.panel]}>
            <View style={styles.row}>
              <AppIcon name="workspace" color="accent" size={24} />
              <Text style={[styles.heading, sizes.title]}>Workspaces</Text>
            </View>
            {!account.workspaces ? <Text style={[styles.detail, sizes.detail]}>Workspace information unavailable.</Text> :
              !account.workspaces.length ? <Text style={[styles.detail, sizes.detail]}>{learner ? 'No active workspaces' : 'No workspaces yet'}</Text> :
              account.workspaces.map((name, index) => <Text key={index} verbatim style={[p.text, sizes.detail]}>{name}</Text>)}
            {profile.saved && account.workspaces && <Text style={[styles.detail, sizes.detail]}>Saved on this device</Text>}
          </View>
        </View>
        {editing && <EditProfile profile={profile} onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); retry(); }} />}
      </View>}
  </ProgressPage>;
}

const styles = StyleSheet.create({
  columns: { alignSelf: 'center', width: '100%', maxWidth: 1120 },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1, minWidth: 0 },
  card: { gap: 12, padding: 18 },
  details: { minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  avatar: { borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.avatarSurface, borderColor: Colors.border, borderWidth: 2 },
  heading: { flexShrink: 1, fontFamily: FontFamily.rounded, fontWeight: '800', color: Colors.textPrimary, flexGrow: 1 },
  label: { fontFamily: FontFamily.body, fontWeight: '700', color: Colors.textPrimary },
  detail: { fontFamily: FontFamily.body, color: Colors.textSecondary },
  track: { borderRadius: 10, backgroundColor: Colors.background, overflow: 'hidden' },
  fill: { backgroundColor: Colors.bayaGreen, height: '100%', borderRadius: 10 },
  earned: { backgroundColor: Colors.achievementSurface, borderRadius: 12, flexWrap: "nowrap" },
  choices: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  choice: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.border },
  selected: { backgroundColor: Colors.avatarSurface, borderColor: Colors.focus },
});
