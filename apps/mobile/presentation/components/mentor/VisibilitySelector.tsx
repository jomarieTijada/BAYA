import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { WorkspaceVisibility } from '../../cloud/services';
import { Colors } from '../../../constants/theme';
import { Pressable, Text } from '../../localization/components';
import { AppIcon } from '../ui/AppIcon';
import { ws } from './WorkspaceSection';

export const visibilityLabel = { private: 'Private', public: 'Public' };
const explanations = {
  private: 'Learners need the workspace ID to request membership.',
  public: 'Learners can discover this workspace and request to join.',
};

export function VisibilitySelector({ value, onChange, disabled }: {
  value: WorkspaceVisibility;
  onChange: (visibility: WorkspaceVisibility) => void;
  disabled: boolean;
}) {
  return <View style={styles.stack}>
    <Text style={ws.eyebrow}>Workspace visibility</Text>
    <View accessibilityRole="radiogroup" style={styles.stack}>
      {(['private', 'public'] as const).map(option => {
        const checked = option === value;
        return <Pressable key={option} accessibilityRole="radio" accessibilityLabel={visibilityLabel[option]}
          accessibilityHint={explanations[option]} accessibilityState={{ checked, disabled }}
          disabled={disabled} onPress={() => onChange(option)}
          style={[styles.choice, checked && styles.selected]}>
          <AppIcon name={checked ? 'circleDot' : 'circleEmpty'} color={checked ? 'accent' : 'secondaryText'} size={22} />
          <View style={{ flex: 1 }}>
            <Text style={ws.heading}>{visibilityLabel[option]}</Text>
            <Text style={ws.description}>{explanations[option]}</Text>
          </View>
        </Pressable>;
      })}
    </View>
    {value === 'public' && <Text style={ws.description}>Keep learner names and personal details out of the workspace name.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1,
    borderColor: Colors.border, borderRadius: 14, padding: 10 },
  selected: { borderColor: Colors.accent, backgroundColor: Colors.roleSecondaryHover },
});
