import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../../../constants/theme';
import { useDialogBack } from '../../../hooks/useDialogBack';
import { Pressable } from '../../../localization/components';
import { AppIcon } from '../../ui/AppIcon';
import type { Copy } from './WordControls';
import { WritingHelpGuide, type HelpGuideStep, type WritingGuideTargets } from './WritingHelpGuide';

type Props = {
  title: string;
  targets: Partial<WritingGuideTargets>;
  steps: HelpGuideStep[];
  disabled?: boolean;
};

export function WordTutorial({ title, targets, steps, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<View>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useDialogBack(open, close, false);
  return <>
    <Pressable ref={button} testID="word-tutorial" accessibilityRole="button"
      accessibilityLabel={title} accessibilityState={{ expanded: open, disabled }}
      disabled={disabled} onPress={() => setOpen(true)}
      style={({ pressed }) => [styles.help, { opacity: disabled ? .45 : pressed ? .7 : 1 }]}>
      <AppIcon name="help" color="accent" size={24} />
    </Pressable>
    {open && <WritingHelpGuide title={title} phase="ready" customSteps={steps}
      targets={targets} onClose={close} />}
  </>;
}

export function writingSteps(copy: Copy, web: boolean, done: boolean, hasResult: boolean): HelpGuideStep[] {
  const steps: HelpGuideStep[] = [
    { target: 'reference', icon: 'lessons', emphasis: '', message: copy(
      'Tap the yellow word to see its Baybayin characters and hear their sounds.',
      'Pindutin ang dilaw na salita para makita ang mga simbolo sa Baybayin at marinig ang mga tunog nito.') },
  ];
  if (!done) {
    steps.push(
      { target: 'hint', icon: 'eye', emphasis: '', message: copy(
        'Tap the eye to show or hide a tracing guide.',
        'Pindutin ang mata para ipakita o itago ang gabay sa pagbakat.') },
      { target: 'canvas', icon: 'writing', emphasis: '', message: copy(
        'Write from left to right. Leave a gap between characters and keep each mark close to its character.',
        'Sumulat mula kaliwa pakanan. Paghiwalayin ang mga simbolo at ilapit ang bawat kudlit sa simbolo nito.') },
      { target: 'tools', icon: 'undo', emphasis: '', message: copy(
        'Tap the arrow to undo your last stroke. The trash can clears the whole word.',
        'Pindutin ang palaso para bawiin ang huling guhit. Ang basurahan ay bubura sa buong salita.') },
      { target: 'action', icon: 'check', emphasis: '', message: web ? copy(
        'Tap Check word. In the popup, tap each number to review one character at a time.',
        'Pindutin ang Suriin ang salita. Sa lalabas na kahon, pindutin ang bawat numero para suriin ang mga simbolo nang isa-isa.') : copy(
        'Tap Compare with answer to check your own writing.',
        'Pindutin ang Ihambing sa sagot para masuri ang sarili mong sulat.') },
    );
  }
  if (hasResult) steps.push({ target: 'results', icon: 'circleCheck', emphasis: '', message: copy(
    'Tap the check mark to reopen your last result without checking again.',
    'Pindutin ang tsek para balikan ang huling resulta nang hindi muling nagsusuri.') });
  if (done) steps.push({ target: 'action', icon: 'forward', emphasis: '', message: copy(
    'Tap here to continue the story.', 'Pindutin ito para magpatuloy sa kuwento.') });
  return steps;
}

export function reviewSteps(copy: Copy, whole: boolean, success: boolean, partial: boolean): HelpGuideStep[] {
  const steps: HelpGuideStep[] = [];
  if (!whole) steps.push({ target: 'tabs', icon: 'circleCheck', emphasis: '', message: copy(
    'Tap a tab to review that character. Green means correct. Orange means it needs another look.',
    'Pumili ng simbolo para suriin ito. Tama ang berde. Suriin muli ang kulay kahel.') });
  steps.push(
    { target: 'canvas', icon: 'writing', emphasis: '', message: whole ? copy(
      'Baya could not separate the characters. Leave more space between them when you retry.',
      'Hindi napaghiwalay ni Baya ang mga simbolo. Dagdagan ang pagitan sa susunod na pagsulat.') : success ? copy(
      'Compare your strokes with the guide beside them.',
      'Ihambing ang sulat mo sa gabay na katabi nito.') : copy(
      'This shows your strokes for the selected character. An empty space means it is missing.',
      'Makikita rito ang sulat mo para sa napiling simbolo. Kung walang sulat, kulang ang simbolo.') },
    { target: 'feedback', icon: 'help', emphasis: '', message: copy(
      'Read Baya’s feedback for the selected writing.',
      'Basahin ang puna ni Baya tungkol sa sulat mo.') },
    { target: 'action', icon: 'forward', emphasis: '', message: success ? copy(
      'Tap here to continue the story.', 'Pindutin ito para magpatuloy sa kuwento.') : partial ? copy(
      'Keep the correct characters and rewrite only the ones that need work.',
      'Panatilihin ang mga tamang simbolo at isulat muli ang mga kailangang ayusin.') : copy(
      'Tap Retry to start over. Close this popup to keep editing your drawing.',
      'Pindutin ang Ulitin para magsimula muli. Isara ang kahon para ipagpatuloy ang pagsulat.') },
  );
  return steps;
}

const styles = StyleSheet.create({
  help: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22,
    backgroundColor: Colors.background, borderColor: Colors.border, borderWidth: 1.5 },
});
