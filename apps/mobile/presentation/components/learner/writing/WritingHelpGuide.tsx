import { clamp, useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { AccessibilityView, Pressable, Text } from '../../../localization/components';
import { useLocalization } from '../../../localization/LocalizationProvider';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Colors, FontFamily, Radius, Spacing } from '../../../../constants/theme';
import { BAYA_WRITING_MASTERY_POLICY } from '../../../../content/writingMastery';
import { AppIcon, type AppIconName } from '../../ui/AppIcon';
import type { WritingActionPhase } from './WritingNavigation';
import { placeWritingGuide, type GuideRect } from './writingGuideLayout';

type GuideTarget = 'reference' | 'canvas' | 'action' | 'stars' | 'hint' | 'tools' | 'results' | 'tabs' | 'feedback';
export type WritingGuideTargets = Partial<Record<GuideTarget, React.RefObject<View | null>>>;
export type HelpGuideStep = { target: keyof WritingGuideTargets; emphasis: string; message: string; icon: AppIconName };
const lessonSteps: HelpGuideStep[] = [
  { target: 'reference', emphasis: 'Tingnan', message: ' ang simbolong isusulat mo!', icon: 'lessons' },
  { target: 'canvas', emphasis: 'Isulat', message: ' ang simbolo rito!', icon: 'writing' },
  { target: 'action', emphasis: 'Suriin', message: 'Pindutin ang Suriin kapag tapos ka na!', icon: 'check' },
  { target: 'stars', emphasis: 'dalawang bituin', message: 'Makakuha ng dalawang bituin upang makapagpatuloy!', icon: 'starOutline' },
  { target: 'action', emphasis: 'Susunod', message: 'Kapag nakuha mo na ang dalawang bituin, pindutin ang Susunod!', icon: 'forward' },
];

/** Only measures targets and presents guidance. Never invokes a lesson action. */
export function WritingHelpGuide({ targets, phase, onClose, assessment = false, customSteps, title }: { customSteps?: HelpGuideStep[]; title?: string; assessment?: boolean; targets?: WritingGuideTargets; phase: WritingActionPhase; onClose: () => void }) {
  const { text: localized, language } = useLocalization();
  const [step, setStep] = useState(0);
  const [technical, setTechnical] = useState(false);
  const [measurement, setMeasurement] = useState<{ key: string; rect: GuideRect } | null>(null);
  const [cardHeight, setCardHeight] = useState(270);
  const closeButton = useRef<View>(null);
  const content = useRef<ScrollView>(null);
  const { width, height, inset } = useLayoutMetrics();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, left: 0, right: 0, bottom: 0 };
  const steps = customSteps ?? (assessment ? [...lessonSteps.slice(0,3),
    {target:'stars' as const, emphasis:'', message:language==='tl' ? 'Nai-save ang bawat nasuring sagot. Hindi ito nagbibigay ng bituin sa aralin.' : 'Each checked answer is saved. This activity does not award lesson stars.', icon:'check' as const},
    {target:'action' as const, emphasis:'', message:language==='tl' ? 'Pindutin ang Magpatuloy para sa susunod na tanong.' : 'Select Continue for the next question.', icon:'forward' as const},
  ] : lessonSteps);
  const current = steps[step];
  let actualAction;
  if (!customSteps && step === 2) {
    actualAction = phase === 'ready';
  } else {
    if (!customSteps && step === 4) {
      actualAction = phase === 'complete';
    } else {
      actualAction = true;
    }
  }
  let targetRef;
  if (actualAction) {
    targetRef = targets?.[current.target];
  } else {
    targetRef = undefined;
  }
  const measurementKey = `${step}:${width}:${height}:${actualAction}:${insets.top}:${insets.right}:${insets.bottom}:${insets.left}`;
  let target;
  if (measurement?.key === measurementKey) {
    target = measurement.rect;
  } else {
    target = null;
  }
  useEffect(() => {
    let active = true;
    // Remeasure after responsive layout has settled, including orientation changes.
    const timer = setTimeout(() => targetRef?.current?.measureInWindow((x, y, w, h) => {
      if (!active || ![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
      const left = Math.max(insets.left + 4, x - 4);
      const top = Math.max(insets.top + 4, y - 4);
      const right = Math.min(width - insets.right - 4, x + w + 4);
      const bottom = Math.min(height - insets.bottom - 4, y + h + 4);
      if (right > left && bottom > top) setMeasurement({ key: measurementKey, rect: { x: left, y: top, width: right - left, height: bottom - top } });
    }), 120);
    return () => { active = false; clearTimeout(timer); };
  }, [targetRef, measurementKey, width, height, insets.top, insets.right, insets.bottom, insets.left]);
  const cardWidth = Math.min(clamp(width * .42, 260, 380), width - insets.left - insets.right - 2 * inset);
  const maxHeight = Math.max(100, height - insets.top - insets.bottom - 24);
  const position = placeWritingGuide(width, height, cardWidth, Math.min(cardHeight, maxHeight), insets, target);
  const { requiredValidAttempts } = BAYA_WRITING_MASTERY_POLICY;
  let goal;
  if (requiredValidAttempts === 2) {
    goal = 'dalawang bituin';
  } else {
    goal = `${requiredValidAttempts} bituin`;
  }
  const message = localized(current.message.replace('dalawang bituin', goal));
  const emphasis = localized(current.emphasis.replace('dalawang bituin', goal));
  let parts;
  if (emphasis && message.includes(emphasis)) {
    parts = message.split(emphasis);
  } else {
    parts = ['', message];
  }
  const changeStep = (next: number) => { setStep(next); setTechnical(false); content.current?.scrollTo({ y: 0, animated: false }); };

  return <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose} onShow={() => closeButton.current?.focus()}>
    <View style={styles.overlay} testID="writing-help-overlay">
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {(() => {
          if (target) {
            return <>
          <View style={[styles.shade, { left: 0, top: 0, right: 0, height: target.y }]} />
          <View style={[styles.shade, { left: 0, top: target.y + target.height, right: 0, bottom: 0 }]} />
          <View style={[styles.shade, { left: 0, top: target.y, width: target.x, height: target.height }]} />
          <View style={[styles.shade, { left: target.x + target.width, right: 0, top: target.y, height: target.height }]} />
          <View testID={`writing-guide-highlight-${current.target}`} style={[styles.highlight, { left: target.x, top: target.y, width: target.width, height: target.height }]} />
        </>;
          } else {
            return <View style={[StyleSheet.absoluteFill, styles.shade]} />;
          }
        })()}
      </View>
      <AccessibilityView accessibilityViewIsModal aria-modal accessibilityLabel={title ?? "Gabay sa pagsulat"} style={[styles.popup, { left: position.x, top: position.y, width: cardWidth, maxHeight }]} onLayout={event => setCardHeight(event.nativeEvent.layout.height)} testID="writing-help-popup">
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{title ?? (assessment ? (language==='tl' ? 'Gabay sa gawain' : 'Activity writing guide') : 'Paano Makakuha ng Bituin?')}</Text>
          <Pressable ref={closeButton} accessibilityRole="button" accessibilityLabel="Isara ang gabay" onPress={onClose} style={styles.close}><AppIcon name="close" size={24} /></Pressable>
        </View>
        <ScrollView ref={content} style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.step}>Gabay {step + 1} ng {steps.length}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.message}>{parts[0]}<Text style={styles.emphasis}>{emphasis}</Text>{parts[1]}</Text>
          {!target && !customSteps && <View style={styles.illustration} testID="writing-guide-illustration"><AppIcon name={current.icon} size={24} color="primaryText" /><Text style={styles.illustrationText}>{(() => {
            if (step === 2) {
              return 'Suriin';
            } else {
              if (step === 4) {
                return 'Susunod';
              } else {
                if (step === 3) {
                  return assessment ? (language==='tl' ? 'Nai-save ang sagot' : 'Saved answer') : goal;
                } else {
                  if (step === 1) {
                    return 'Lugar ng pagsusulat';
                  } else {
                    return 'Simbolong isusulat';
                  }
                }
              }
            }
          })()}</Text></View>}
          {!customSteps && <Pressable accessibilityRole="button" aria-expanded={technical} accessibilityState={{ expanded: technical }} onPress={() => setTechnical(value => !value)} style={styles.disclosure} testID="writing-technical-toggle"><Text style={styles.disclosureText}>{(() => {
            if (technical) {
              return 'Isara ang paliwanag';
            } else {
              return 'Dagdag na Paliwanag';
            }
          })()}</Text><AppIcon name={(() => {
            if (technical) {
              return 'close';
            } else {
              return 'add';
            }
          })()} size={16} /></Pressable>}
          {technical && <View style={styles.technical} testID="writing-technical-details"><Text style={styles.note}>The character and its shape must match the target. Check for extra or missing strokes.</Text>{!assessment && <><Text style={styles.note}>The percentage shows recognition confidence. BAYA checks the shape separately.</Text><Text style={styles.note}>Bawat natanggap at bagong naitalang sulat ay isang bituin. Hindi binibilang muli ang parehong guhit. Kailangan ng {requiredValidAttempts} bituin upang magpatuloy.</Text></>}</View>}
        </ScrollView>
        <View style={styles.navigation}>
          {step > 0 && <Pressable accessibilityRole="button" onPress={() => changeStep(step - 1)} style={styles.previous}><Text style={styles.previousText}>Bumalik</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => {
            if (step === steps.length - 1) {
              return onClose();
            } else {
              return changeStep(step + 1);
            }
          }} style={styles.next}><Text style={styles.nextText}>{(() => {
            if (step === steps.length - 1) {
              return 'Tapos Na';
            } else {
              return 'Susunod na Gabay';
            }
          })()}</Text></Pressable>
        </View>
      </AccessibilityView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  shade: { position: 'absolute', backgroundColor: 'rgba(36,31,27,0.25)' },
  highlight: { position: 'absolute', borderWidth: 3, borderRadius: Radius.lg, borderColor: Colors.bayaOrange, backgroundColor: 'rgba(250,166,31,0.07)' },
  popup: { position: 'absolute', backgroundColor: Colors.surface, borderWidth: 2, borderColor: Colors.bayaOrange, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.sm, elevation: 12, boxShadow: '0px 4px 24px rgba(36,31,27,0.18)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flexShrink: 0 },
  title: { flex: 1, fontFamily: FontFamily.rounded, fontSize: 17, lineHeight: 21, color: Colors.textPrimary, fontWeight: '800' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.full, backgroundColor: Colors.background },
  scroll: { flexShrink: 1, minHeight: 0 },
  body: { gap: Spacing.sm },
  step: { fontFamily: FontFamily.body, color: Colors.textSecondary, fontSize: 12 },
  message: { fontFamily: FontFamily.rounded, color: Colors.textPrimary, fontSize: 18, lineHeight: 25 },
  emphasis: { fontWeight: '800', backgroundColor: Colors.achievementSurface },
  illustration: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.achievementSurface, borderRadius: Radius.sm, padding: Spacing.sm },
  illustrationText: { fontFamily: FontFamily.rounded, color: Colors.textPrimary, fontWeight: '800', flexShrink: 1 },
  disclosure: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xs },
  disclosureText: { fontFamily: FontFamily.body, fontSize: 12, color: Colors.textSecondary },
  technical: { gap: Spacing.sm },
  note: { fontFamily: FontFamily.body, fontSize: 13, lineHeight: 18, color: Colors.textPrimary },
  navigation: { flexDirection: 'row', gap: Spacing.sm, flexShrink: 0 },
  previous: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.sm, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border },
  previousText: { fontFamily: FontFamily.rounded, color: Colors.textPrimary, fontSize: 13 },
  next: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing.sm, borderRadius: Radius.md, backgroundColor: Colors.accent },
  nextText: { fontFamily: FontFamily.rounded, color: Colors.surface, fontWeight: '800', fontSize: 13 },
});
