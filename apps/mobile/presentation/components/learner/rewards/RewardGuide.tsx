import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontFamily, Radius, Spacing } from '../../../../constants/theme';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { questionHintCost, rewardPolicy, writingPoints } from '../../../../application/rewards/policy';
import { AppIcon } from '../../ui/AppIcon';
import { BayaDialog } from '../../ui/BayaDialog';
import { CoinIcon } from './CoinIcon';

function Section({ title, children }: React.PropsWithChildren<{ title: string }>) {
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
    {children}
  </View>;
}

function CoinRow({ label, amount, earned = false }: { label: string; amount: number; earned?: boolean }) {
  return <View style={styles.row}>
    <Text style={[styles.body, styles.label]}>{label}</Text>
    <CoinIcon /><Text style={styles.value}>{earned ? '+' : ''}{amount}</Text>
  </View>;
}

export function RewardGuide({ visible, onDismiss, children }: React.PropsWithChildren<{ visible: boolean; onDismiss: () => void }>) {
  const tl = useLocalization().language === 'tl';
  const two = rewardPolicy.twoStarMinimum * 100;
  const three = rewardPolicy.threeStarMinimum * 100;
  const close = tl ? 'Isara' : 'Close';
  const ratings = [
    tl ? `${three}% pataas` : `${three}% or more`,
    tl ? `${two}% hanggang mas mababa sa ${three}%` : `${two}% to below ${three}%`,
    tl ? `Natapos na may mas mababa sa ${two}%` : `Finished with less than ${two}%`,
  ];

  return <BayaDialog visible={visible} variant="information" icon="help"
    title={tl ? 'Paano makakuha ng barya' : 'How to Earn Coins'}
    closeLabel={tl ? 'Isara ang gabay' : 'Close reward guide'} onDismiss={onDismiss}
    primaryAction={{ label: close, onPress: onDismiss }}>
    <Section title={tl ? 'Kumita ng barya' : 'Earn coins'}>
      <CoinRow earned label={tl ? 'Unang pagtatapos ng paksa o checkpoint quiz' : 'First time finishing a topic or checkpoint quiz'} amount={rewardPolicy.completionCoins} />
      <CoinRow earned label={tl ? 'Bawat bagong bituin sa gawaing iyon' : 'Each new star in that activity'} amount={rewardPolicy.starCoins} />
      <Text style={styles.body}>{tl ? `Halimbawa, ang unang pagtatapos na may dalawang bituin ay may ${rewardPolicy.completionCoins + 2 * rewardPolicy.starCoins} barya.` : `Finish with two stars on your first try and earn ${rewardPolicy.completionCoins + 2 * rewardPolicy.starCoins} coins.`}</Text>
    </Section>
    <Section title={tl ? 'Makakuha ng bituin' : 'Earn stars'}>
      <Text style={styles.body}>{tl ? 'Isang bituin ang makukuha sa pagtatapos ng pagbabasa o paggalugad. Sa mga paksa ng pagsulat at checkpoint quiz, nakabatay ito sa marka.' : 'Finish a reading or exploration topic for one star. In writing topics and checkpoint quizzes, your score sets your rating.'}</Text>
      {ratings.map((label, index) => <View key={index} accessible accessibilityRole="text" accessibilityLabel={`${3-index} ${tl ? 'bituin' : index === 2 ? 'star' : 'stars'}, ${label}`} style={styles.row}>
        <View style={styles.stars}>{Array.from({ length: 3-index }, (_, i) => <AppIcon key={i} name="star" size={16} color="achievement" />)}</View>
        <Text style={[styles.body, styles.label]}>{label}</Text>
      </View>)}
    </Section>
    <Section title={tl ? 'Paano binibilang ang puntos' : 'How points work'}>
      <Text style={styles.body}>{tl ? 'Sa paksa ng pagsulat, bawat tamang sulat ay may puntos.' : 'In writing topics, each accepted character earns points.'}</Text>
      <View style={styles.row}>{[tl ? 'Unang subok' : 'First try', tl ? 'Ikalawa' : 'Second', tl ? 'Ikatlo o higit' : 'Third or later'].map((label, misses) =>
        <View key={label} style={styles.point}><Text style={styles.value}>{writingPoints(misses)}</Text><Text style={styles.body}>{label}</Text></View>)}</View>
      <Text style={styles.body}>{tl ? 'Sa checkpoint quiz, bilangin ang mga tamang sagot sa mga tanong na minarkahan. Halimbawa, 4 sa 5 ang tama = 80%.' : 'In a checkpoint quiz, count your correct answers out of the graded questions. For example, 4 out of 5 correct = 80%.'}</Text>
    </Section>
    <Section title={tl ? 'Saan magagamit ang barya?' : 'What can coins buy?'}>
      {rewardPolicy.hintsEnabled ? <>
        <Text style={styles.body}>{tl ? 'Sa mga tanong na may pahiwatig sa checkpoint quiz' : 'On checkpoint questions that offer help'}</Text>
        <CoinRow label={tl ? 'Pahiwatig sa pagsulat' : 'Handwriting hint'} amount={questionHintCost('handwriting')} />
        <CoinRow label={tl ? 'Ipakita ang tamang pares' : 'Reveal the matching pair'} amount={questionHintCost('multiple-choice')} />
      </> : <Text style={styles.body}>{tl ? 'Naka-off ang pagbili ng pahiwatig sa mode na ito.' : 'Hint purchases are turned off in this mode.'}</Text>}
    </Section>
    <Section title={tl ? 'Tandaan' : 'Remember'}>
      <Text style={styles.body}>{tl ? 'Subukang muli para mapataas ang iyong marka. May dagdag na barya lamang kapag may bagong bituin sa gawaing iyon.' : 'Retry to beat your best rating. A repeat earns more coins only when you gain a new star in that activity.'}</Text>
      <Text style={styles.body}>{tl ? 'Barya lang ang nagagastos. Permanente ang iyong mga bituin kahit gumastos ka.' : 'You spend coins. Your stars stay with you, even after you buy help.'}</Text>
    </Section>
    {children}
  </BayaDialog>;
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  heading: { fontFamily: FontFamily.rounded, fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  body: { fontFamily: FontFamily.body, fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.achievementSurface, borderRadius: Radius.sm, padding: Spacing.sm },
  label: { flex: 1 },
  value: { fontFamily: FontFamily.rounded, fontWeight: '800', color: Colors.textPrimary },
  stars: { width: 52, flexDirection: 'row' },
  point: { flex: 1, alignItems: 'center' },
});
