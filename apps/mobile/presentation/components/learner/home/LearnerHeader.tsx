import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import type { Avatar } from '../../../../application/profile/profileService';
import { AccessibilityView, Pressable, Text } from '../../../localization/components';
import { router } from 'expo-router';
import React from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';

import {
  Colors,
  FontFamily,
  LayoutTokens,
  Radius,
  Spacing,
} from '../../../../constants/theme';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { AppIcon } from '../../ui/AppIcon';
import { LearnerActionMenu } from '../LearnerActionMenu';
import { WalletButton } from '../rewards/WalletButton';
import type {Wallet} from '../../../../application/rewards/wallet';
import type { LearnerHomeViewModel } from './learnerHomeDemo';

const LearnerHeaderMetrics = LayoutTokens.headerMetrics;

type LearnerHeaderProps = {
  learner: LearnerHomeViewModel['learner'];
  avatar?: Avatar;
  wallet?:Wallet|null;
  onOpenSettings: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export function LearnerHeader({ learner, avatar = 'personFilled', wallet=null, onOpenSettings, onLayout }: LearnerHeaderProps) {
  const { inset, gap, width, chars } = useLayoutMetrics();
  const stacked = width < chars(69);
  const { isCompactHeight, isPhone, isPhoneLandscape } = useResponsiveLayout();
  const compact = isPhone || isCompactHeight;
  const landscapeCompact = isPhoneLandscape;
  let metrics;
  if (landscapeCompact) {
    metrics = LearnerHeaderMetrics.landscapeCompact;
  } else {
    if (compact) {
      metrics = LearnerHeaderMetrics.compact;
    } else {
      metrics = LearnerHeaderMetrics.regular;
    }
  }

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.header,
        { paddingHorizontal: inset, paddingVertical: Math.ceil(gap / 1.5), gap },
        stacked && styles.headerPhonePortrait,
      ]}
      testID="learner-header"
    >
      <View style={[styles.identityGroup, landscapeCompact && styles.identityGroupLandscape, stacked && { flexBasis: 'auto', flexGrow: 0, flexShrink: 0 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => router.push('/learner/profile')}
          style={[
            styles.avatar,
            compact && styles.avatarCompact,
            landscapeCompact && styles.avatarLandscapeCompact,
          ]}
        >
          <AppIcon
            color="avatarIcon"
            name={avatar}
            size={metrics.avatarIcon}
          />
        </Pressable>

        <View style={styles.identityText}>
          <View style={[styles.nameRow, stacked && { flexWrap: 'wrap', rowGap: 2 }]}>
            <Text
              ellipsizeMode="tail"
              numberOfLines={stacked ? 2 : 1}
              style={[
                styles.name,
                compact && styles.nameCompact,
                landscapeCompact && styles.nameLandscapeCompact,
              ]}
             verbatim>
              {learner.name || 'Learner'}
            </Text>
            {!!learner.mode && <View
              style={[
                styles.modeBadge,
                landscapeCompact && styles.modeBadgeLandscape,
              ]}
            >
              <Text
                style={[
                  styles.modeText,
                  compact && styles.modeTextCompact,
                  landscapeCompact && styles.modeTextLandscape,
                ]}
              >
                {learner.mode}
              </Text>
            </View>}
          </View>

        </View>
      </View>

      <View
        style={[
          styles.statusGroup,
          compact && styles.statusGroupCompact,
          landscapeCompact && styles.statusGroupLandscape,
          stacked && styles.statusGroupPhonePortrait,
        ]}
      >
        <WalletButton wallet={wallet} />
        <AccessibilityView
          accessibilityLabel={`Level ${learner.level}`}
          accessibilityRole="text"
          style={[
            styles.levelBadge,
            compact && styles.levelBadgeCompact,
            landscapeCompact && styles.levelBadgeLandscapeCompact,
          ]}
        >
          <Text
            style={[
              styles.levelText,
              compact && styles.levelTextCompact,
              landscapeCompact && styles.levelTextLandscapeCompact,
            ]}
          >
            LVL {learner.level}
          </Text>
        </AccessibilityView>
        <LearnerActionMenu groups={[
          { label: 'Workspace', actions: [
            { label: 'Explore Workspaces', icon: 'search', onPress: () => router.push('/learner/workspaces/lobby') },
            { label: 'Join Workspace', icon: 'workspace', onPress: () => router.push('/learner/workspaces') },
            { label: 'Workspace & Sync', icon: 'sync', onPress: onOpenSettings },
          ] },
        ]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: Colors.background,
    borderBottomColor: Colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    flexGrow: 0,
    flexShrink: 0,
    justifyContent: 'space-between',
    width: '100%',
  },
  headerPhonePortrait: { alignItems: 'stretch', flexDirection: 'column' },
  identityGroup: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexShrink: 1,
    gap: 12,
    minWidth: 0,
  },
  identityGroupLandscape: {
    gap: 8,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: '#F7C244',
    borderColor: '#E5A118',
    borderRadius: Radius.full,
    borderWidth: 3,
    height: LearnerHeaderMetrics.regular.avatar,
    justifyContent: 'center',
    width: LearnerHeaderMetrics.regular.avatar,
  },
  avatarCompact: {
    borderWidth: 2,
    height: LearnerHeaderMetrics.compact.avatar,
    width: LearnerHeaderMetrics.compact.avatar,
  },
  avatarLandscapeCompact: {
    borderWidth: 2,
    height: LearnerHeaderMetrics.landscapeCompact.avatar,
    width: LearnerHeaderMetrics.landscapeCompact.avatar,
  },
  identityText: {
    flex: 1,
    flexShrink: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    minWidth: 0,
    color: Colors.textPrimary,
    fontFamily: FontFamily.rounded,
    fontSize: LearnerHeaderMetrics.regular.title,
    fontWeight: '900',
  },
  nameCompact: {
    fontSize: LearnerHeaderMetrics.compact.title,
  },
  nameLandscapeCompact: {
    fontSize: LearnerHeaderMetrics.landscapeCompact.title,
    includeFontPadding: false,
  },
  modeBadge: {
    alignItems: 'center',
    backgroundColor: Colors.optionalBackground,
    borderColor: Colors.inputBorder,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    maxWidth: "62%",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  modeBadgeLandscape: {
    alignItems: 'center',
    backgroundColor: Colors.optionalBackground,
    borderColor: Colors.inputBorder,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: 3,

    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  modeText: {
    flexShrink: 1,
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 13,
    fontWeight: '700',
  },
  modeTextCompact: {
    fontSize: 11,
  },
  modeTextLandscape: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 9.5,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 12,
  },
  statusGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 14,
    marginLeft: Spacing.md,
  },
  statusGroupCompact: {
    flexShrink: 0,
    gap: 6,
    marginLeft: 6,
  },
  statusGroupLandscape: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: 6,
    marginLeft: 8,
  },
  statusGroupPhonePortrait: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginLeft: 0,
    width: '100%',
  },
  levelBadge: {
    alignItems: 'center',
    backgroundColor: Colors.levelSurface,
    borderRadius: Radius.full,
    justifyContent: 'center',
    minHeight: 42,
    minWidth: 84,
    paddingHorizontal: 16,
  },
  levelText: {
    color: Colors.level,
    fontFamily: FontFamily.rounded,
    fontSize: 17,
    fontWeight: '900',
  },
  levelBadgeCompact: {
    minHeight: 36,
    minWidth: 64,
    paddingHorizontal: 10,
  },
  levelTextCompact: {
    fontSize: 14,
  },
  levelBadgeLandscapeCompact: {
    alignItems: 'center',
    backgroundColor: Colors.levelSurface,
    borderRadius: Radius.full,
    flexShrink: 0,

    justifyContent: 'center',
    minHeight: 28,
    minWidth: 46,
    paddingHorizontal: 8,
  },
  levelTextLandscapeCompact: {
    color: Colors.level,
    fontFamily: FontFamily.rounded,
    fontSize: 11,
    fontWeight: '900',
    includeFontPadding: false,
  },

});
