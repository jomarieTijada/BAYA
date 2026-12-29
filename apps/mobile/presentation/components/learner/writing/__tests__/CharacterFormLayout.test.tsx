import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { writingTopics } from '../../../../../content/writingLessonData';
import { WritingPracticeLayout } from '../WritingPracticeLayout';

// These cases exercise the normal text scale. The RN preset otherwise defaults to 200%.
jest.mock('../../../../hooks/useResponsiveLayout', () => ({
  useResponsiveLayout: () => ({ width: 390, height: 844, fontScale: 1 }),
}));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));

it.each([[390,844], [844,390], [768,1024], [1024,768], [1440,900]])(
  'renders the modified D/R guides and captures only learner touches at %i × %i', (width, height) => {
    for (const topic of writingTopics.slice(2)) {
      const exercise = topic.exercises[2];
      const onChange = jest.fn();
      const layout = (guide: boolean) => <WritingPracticeLayout exercise={exercise} targetKey={exercise.id}
        instruction={{ count: 0 }} toolbar={{ canEdit: false, onClear: jest.fn(), onUndo: jest.fn() }}
        recognition={{status:'idle'}} canvas={{strokes:[], onChange}} action={() => null}
        phase="ready" showTracingGuide={guide} />;
      const view = render(layout(true));
      fireEvent(screen.getByTestId('canonical-writing-layout'), 'layout', { nativeEvent: {layout:{width,height}} });
      const panel = StyleSheet.flatten(screen.getByTestId('writing-reference-panel').props.style);
      if (width < height) expect(panel.flexBasis).toBe(width < 700 ? 'auto' : '46%');
      else expect(panel.flex).toBe(.75);
      expect(screen.getByTestId('writing-reference-glyph').props.source).toBe(exercise.referenceImage);
      expect(screen.getByTestId('writing-trace-guide').props.source).toBe(exercise.referenceImage);
      expect(screen.getByText(exercise.romanization)).toBeTruthy();
      expect(onChange).not.toHaveBeenCalled();
      const canvas = screen.getByTestId('writing-canvas');
      fireEvent(canvas, 'layout', {nativeEvent:{layout:{width:240,height:240}}});
      fireEvent(canvas, 'responderGrant', {nativeEvent:{locationX:60,locationY:120}});
      expect(onChange.mock.calls[0][0]).toEqual([[expect.objectContaining({x:.25,y:.5})]]);
      view.rerender(layout(false));
      expect(screen.queryByTestId('writing-trace-guide')).toBeNull();
      view.unmount();
    }
  }, 20000);
