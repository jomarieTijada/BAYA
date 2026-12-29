import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { topics, order } from '../../../../content/wordLevel';
import { openPilot, type Pilot } from '../../../../application/wordLevel/progress';
import { unlocked } from '../../../../application/wordLevel/session';
import { Colors, FontFamily } from '../../../../constants/theme';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppIcon } from '../../ui/AppIcon';

export function WordLevelMap({ words }: { words: boolean }) {
  const [reload, setReload] = useState(0);
  return <MapContent key={reload} words={words} retry={() => setReload((v) => v + 1)} />;
}

function MapContent({ words, retry }: { words: boolean; retry: () => void }) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const router = useRouter();
  const [state, setState] = useState<Pilot | null>();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setState(undefined);
      openPilot()
        .then((value) => {
          if (active) setState(value);
        })
        .catch(() => {
          if (active) setState(null);
        });
      return () => {
        active = false;
      };
    }, [])
  );
  const { gap, inset, body, heading, chars, control } = useLayoutMetrics();
  const locked = words && state && !unlocked(state.runs, 's1');
  return (
    <View style={[styles.container, { gap }]}>
      <Text style={[styles.title, { fontSize: heading }]}>
        {words ? 'Salita' : 'Pantig'}
        {!tl && (words ? '  ·  Words' : '  ·  Syllables')}
      </Text>
      {state === undefined ? (
        <Text>{tl ? 'Sandali…' : 'Loading…'}</Text>
      ) : !state ? (
        <Pressable accessibilityRole="button" style={styles.card} onPress={retry}>
          <Text>
            {tl ? 'Hindi mabuksan ang pagsasanay. Subukan ulit.' : 'Practice unavailable. Tap to retry.'}
          </Text>
        </Pressable>
      ) : locked ? (
        <Text style={[styles.copy, { fontSize: body }]}>
          {tl
            ? 'Tapusin muna ang Pagsasanay sa Pantig. Magagamit mo pa rin ang kuwaderno.'
            : 'Finish the Pantig check to open these topics. The notebook is still available.'}
        </Text>
      ) : (
        <View style={[styles.grid, { gap }]}>
          {order
            .filter((id) => id.startsWith(words ? 's' : 'p'))
            .map((id) => {
              const run = state.runs[order.indexOf(id)];
              const enabled = unlocked(state.runs, id);
              const status = run.completed
                ? tl
                  ? 'Balikan'
                  : 'Review'
                : !enabled
                  ? tl
                    ? 'Naka-lock'
                    : 'Locked'
                  : run.cursor
                    ? tl
                      ? 'Ituloy'
                      : 'Resume'
                    : tl
                      ? 'Simulan'
                      : 'Start';
              return (
                <Pressable
                  key={id}
                  testID={'pilot-' + id}
                  disabled={!enabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !enabled }}
                  onPress={() => router.push({ pathname: '/learner/word-level', params: { topic: id } })}
                  style={({ pressed }) => [
                    styles.card,
                    { gap, padding: inset, flexBasis: chars(34), minHeight: control + 2 * inset },
                    !enabled && styles.locked,
                    enabled && !run.completed && styles.next,
                    pressed && styles.press,
                  ]}
                >
                  <Text style={[styles.num, run.completed && styles.done]}>{id.slice(1)}</Text>
                  <View style={styles.body}>
                    <Text style={[styles.name, { fontSize: body + 1 }]}>{topics[id][tl ? 1 : 0]}</Text>
                    <Text style={[styles.copy, { fontSize: body }]}>{status}</Text>
                  </View>
                  {enabled && (
                    <AppIcon
                      name={run.completed ? 'circleCheck' : 'arrowRight'}
                      size={22}
                      color={run.completed ? 'success' : 'accent'}
                    />
                  )}
                </Pressable>
              );
            })}
        </View>
      )}
      {words && <Text style={[styles.title, { fontSize: heading }]}>{tl ? 'Kuwaderno' : 'Writing notebook'}</Text>}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  title: { fontFamily: FontFamily.rounded, fontWeight: '800', fontSize: 22, color: Colors.textPrimary },
  card: {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: "100%",
    padding: 15,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    gap: 12,
    minHeight: 90,
  },
  next: { borderColor: Colors.accent },
  locked: { backgroundColor: '#FAF8F3' },
  press: { backgroundColor: Colors.roleSecondaryHover },
  num: {
    fontSize: 19,
    fontWeight: '800',
    color: '#744109',
    backgroundColor: Colors.progressTrack,
    borderRadius: 20,
    width: 40,
    lineHeight: 40,
    textAlign: 'center',
  },
  done: { backgroundColor: Colors.goalSurface, color: Colors.success },
  body: { flex: 1, gap: 4 },
  name: { fontFamily: FontFamily.rounded, fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  copy: { fontFamily: FontFamily.body, fontSize: 15, color: Colors.textSecondary },
});
