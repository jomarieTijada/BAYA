import { useContentWidth, useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AccessibilityView, Text } from '../../../localization/components';
import React from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';

import { Colors, FontFamily, Radius, Spacing } from '../../../../constants/theme';
import { AppIcon } from '../../ui/AppIcon';
import { DashboardCard } from './DashboardCard';
import type { LearnerHomeViewModel } from './learnerHomeDemo';

type DashboardCardsProps = {
  adventure: LearnerHomeViewModel['adventure'];
  dailyGoal: LearnerHomeViewModel['dailyGoal'];
  onStartAdventure: () => void;
  onGoToLessons: () => void;
  onViewRewards: () => void;
  recentAchievement: LearnerHomeViewModel['recentAchievement'];
  onLayout?: (event: LayoutChangeEvent) => void;
};

export function DashboardCards({
  adventure,
  dailyGoal,
  onStartAdventure,
  onGoToLessons,
  onViewRewards,
  recentAchievement,
  onLayout,
}: DashboardCardsProps) {
  const { chars, gap, width, inset, short } = useLayoutMetrics();
  const [available, measure] = useContentWidth(width - inset * 2);
  const singleColumn = available < chars(20) * 3 + gap * 2;
  const landscapeCompact = short || available < chars(105);
  const completed = Math.min(Math.max(dailyGoal.completed, 0), dailyGoal.target);
  const remaining = Math.max(dailyGoal.target - completed, 0);
  let goalMessage;
  if (dailyGoal.target === 0) {
    goalMessage = 'All approved topics complete!';
  } else {
    if (remaining === 0) {
      goalMessage = 'Daily goal complete!';
    } else {
      if (completed === 0) {
        goalMessage = `Complete ${dailyGoal.target} ${(() => {
        if (dailyGoal.target === 1) {
          return 'activity';
        } else {
          return 'activities';
        }
      })()}`;
      } else {
        goalMessage = `Complete ${remaining} more ${(() => {
        if (remaining === 1) {
          return 'activity';
        } else {
          return 'activities';
        }
      })()}`;
      }
    }
  }

  const hasAchievement = Boolean(recentAchievement);
  const achievementTitle = recentAchievement?.title ?? 'No achievements yet';
  const achievementDescription =
    recentAchievement?.description ?? 'Complete lessons to earn your first achievement.';

  let cardLayoutStyle;
  if (singleColumn) {
    cardLayoutStyle = styles.cardSingle;
  } else {
    if (landscapeCompact) {
      cardLayoutStyle = styles.cardThirdCompact;
    } else {
      cardLayoutStyle = styles.cardThird;
    }
  }

  return (
    <View
      onLayout={event => { measure(event); onLayout?.(event); }}
      style={[
        styles.grid,
        singleColumn && styles.gridSingle,
        { gap },
      ]}
      testID="dashboard-cards-wrapper"
    >
      <DashboardCard
        onPress={onGoToLessons} accessibilityLabel="Go to lessons"
        compact={landscapeCompact}
        label="TODAY'S GOAL"
        style={cardLayoutStyle}
        tone="goal"
      >
        <Text style={[styles.title, landscapeCompact && styles.titleCompact]}>Daily Progress</Text>
        <Text
          style={[styles.description, styles.goalDescription, landscapeCompact && styles.descriptionCompact]}
        >
          {goalMessage}
        </Text>
        {(() => {
          if (dailyGoal.target > 0) {
            return (
          <AccessibilityView
            accessibilityLabel={`${completed} of ${dailyGoal.target} daily goal activities completed`}
            accessibilityRole="progressbar"
            accessibilityValue={{ max: dailyGoal.target, min: 0, now: completed }}
            style={[styles.goalStars, landscapeCompact && styles.goalStarsCompact]}
          >
            {Array.from({ length: dailyGoal.target }, (_, index) => (
              <AppIcon
                color={(() => {
                  if (index < completed) {
                    return 'achievement';
                  } else {
                    return 'starMuted';
                  }
                })()}
                key={index}
                name="star"
                size={(() => {
                  if (landscapeCompact) {
                    return 23;
                  } else {
                    return 40;
                  }
                })()}
              />
            ))}
          </AccessibilityView>
        );
          } else {
            return null;
          }
        })()}
      </DashboardCard>

      <DashboardCard
        compact={landscapeCompact}
        onPress={onStartAdventure} accessibilityLabel={adventure.title}
        label="VALUES ADVENTURE"
        style={cardLayoutStyle}
        tone="adventure"
      >
        <View style={(() => {
          if (landscapeCompact) {
            return styles.horizontalHeader;
          } else {
            return styles.verticalHeader;
          }
        })()}>
          <View
            style={[
              styles.featureIcon,
              styles.adventureIcon,
              landscapeCompact && styles.featureIconCompact,
            ]}
          >
            <AppIcon color="adventure" name="play" size={(() => {
              if (landscapeCompact) {
                return 21;
              } else {
                return 32;
              }
            })()} />
          </View>
          <Text style={[styles.title, landscapeCompact && styles.titleCompact]}>{adventure.title}</Text>
        </View>
        <Text
          style={[styles.description, styles.adventureDescription, landscapeCompact && styles.descriptionCompact]}
        >
          {adventure.description}
        </Text>
      </DashboardCard>

      <DashboardCard
        onPress={onViewRewards} accessibilityLabel="View achievements"
        compact={landscapeCompact}
        label="RECENT ACHIEVEMENT"
        style={cardLayoutStyle}
        tone="achievement"
      >
        <View style={(() => {
          if (landscapeCompact) {
            return styles.horizontalHeader;
          } else {
            return styles.verticalHeader;
          }
        })()}>
          <View
            style={[
              styles.featureIcon,
              (() => {
                if (hasAchievement) {
                  return styles.achievementIcon;
                } else {
                  return styles.achievementIconEmpty;
                }
              })(),
              landscapeCompact && styles.featureIconCompact,
            ]}
          >
            {recentAchievement?.iconKey ? <Ionicons name={recentAchievement.iconKey as keyof typeof Ionicons.glyphMap} size={landscapeCompact ? 22 : 34} color="#B96300" /> : (            <AppIcon
              color={(() => {
                if (hasAchievement) {
                  return 'achievement';
                } else {
                  return 'starMuted';
                }
              })()}
              name={(() => {
                if (hasAchievement) {
                  return 'star';
                } else {
                  return 'starOutline';
                }
              })()}
              size={(() => {
                if (landscapeCompact) {
                  return 22;
                } else {
                  return 34;
                }
              })()}
            />)}
          </View>
          <Text style={[styles.title, landscapeCompact && styles.titleCompact]}>{achievementTitle}</Text>
        </View>
        <Text
          style={[
            styles.description,
            (() => {
              if (hasAchievement) {
                return styles.achievementDescription;
              } else {
                return styles.achievementDescriptionEmpty;
              }
            })(),
            landscapeCompact && styles.descriptionCompact,
          ]}
        >
          {achievementDescription}
        </Text>
      </DashboardCard>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    alignItems: 'stretch',
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: Spacing.lg,
    minWidth: 0,
    width: '100%',
  },
  gridSingle: {
    flexDirection: 'column',
  },
  cardSingle: {
    width: '100%',
  },
  cardThird: {
    flex: 1,
    minWidth: 0,
  },
  cardThirdCompact: {
    flex: 1,
    minWidth: 0,
  },
  horizontalHeader: {
    maxWidth: '100%',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
  },
  verticalHeader: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  cardContentCompact: {
    alignItems: 'center',
    flex: 1,
    gap: 1,
    justifyContent: 'center',
    width: '100%',
  },
  title: {
    flexShrink: 1,
    minWidth: 0,
    color: Colors.textPrimary,
    fontFamily: FontFamily.rounded,
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 22,
    textAlign: 'center',
  },
  titleCompact: {
    fontSize: 12,
    includeFontPadding: false,
    lineHeight: 14,
  },
  description: {
    fontFamily: FontFamily.body,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    marginTop: 6,
    textAlign: 'center',
  },
  descriptionCompact: {
    fontSize: 12,
    includeFontPadding: false,
    lineHeight: 14,
    marginTop: 1,
    textAlign: 'center',
  },
  goalDescription: {
    color: Colors.goalText,
  },
  adventureDescription: {
    color: Colors.adventureText,
  },
  achievementDescription: {
    color: Colors.achievementText,
  },
  goalStars: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    marginTop: 14,
  },
  goalStarsCompact: {
    gap: 3,
    marginTop: 1,
  },
  featureIcon: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    borderWidth: 2,
    height: 52,
    justifyContent: 'center',
    marginBottom: 8,
    width: 52,
  },
  featureIconCompact: {
    alignItems: 'center',
    borderWidth: 1.5,
    height: 32,
    justifyContent: 'center',
    marginBottom: 0,
    width: 32,
  },
  adventureIcon: {
    borderColor: Colors.adventure,
  },
  achievementIcon: {
    borderColor: Colors.achievement,
  },
  achievementIconEmpty: {
    borderColor: '#DED0B9',
  },
  achievementDescriptionEmpty: {
    color: Colors.textMuted,
  },
});
