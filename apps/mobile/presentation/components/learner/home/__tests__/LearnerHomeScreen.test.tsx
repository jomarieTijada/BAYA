import { openLearnerSettings } from '../../settings/LearnerSettingsOverlay';
/* eslint-disable @typescript-eslint/no-require-imports -- Jest factories resolve React inside the factory. */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DashboardCards } from '../DashboardCards';
import { LearnerHeader } from '../LearnerHeader';
import { learnerHomeDemo } from '../learnerHomeDemo';

jest.mock('../../settings/LearnerSettingsOverlay', () => ({ openLearnerSettings: jest.fn() }));

let mockViewport = { width: 390, height: 844 };
const mockPush = jest.fn();
const mockOpenSettings = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: () => true,
    dismissTo: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('../../../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));
jest.mock('../../../../hooks/useResponsiveLayout', () => ({
  useResponsiveLayout: () => {
    const { height, width } = mockViewport;
    const isPhone = Math.min(width, height) < 600;
    return {
      height,
      width,
      isCompactHeight: height < 650,
      isPhone,
      isPhoneLandscape: isPhone && width > height,
      isPhonePortrait: isPhone && width <= height,
    };
  },
}));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));

const startAdventure = jest.fn();
const noOpRewards = jest.fn();
const noOpLessons = jest.fn();

function renderDashboard() {
  return render(
    <DashboardCards
      adventure={learnerHomeDemo.adventure}
      dailyGoal={learnerHomeDemo.dailyGoal}
      onStartAdventure={startAdventure}
      onGoToLessons={noOpLessons}
      onViewRewards={noOpRewards}
      recentAchievement={learnerHomeDemo.recentAchievement}
    />
  );
}

function renderHeader() {
  return render(
    <LearnerHeader
      learner={learnerHomeDemo.learner}
      onOpenSettings={mockOpenSettings}
    />
  );
}

function openSettings() {
  screen.UNSAFE_root.findAll(node => !!node.instance?.measureInWindow).forEach(node => {
    jest.spyOn(node.instance, 'measureInWindow').mockImplementation((...args: unknown[]) =>
      (args[0] as (x: number, y: number, w: number, h: number) => void)(300, 12, 48, 48));
  });
  fireEvent.press(screen.getByLabelText('Settings'));
}

describe('Learner Home — English copy consistency', () => {
  const viewports = [360, 390, 430, 768, 1024, 1366, 1440];

  beforeEach(() => {
    jest.clearAllMocks();
    mockViewport = { width: 390, height: 844 };
  });

  // ── DashboardCards ──────────────────────────────────────────────────────────

  describe('DashboardCards', () => {
    it.each(viewports)('shows English button labels at %ipx — no Filipino', (width) => {
      mockViewport = { width, height: (() => {
        if (width < 600) {
          return 844;
        } else {
          return 900;
        }
      })() };
      const view = renderDashboard();

      // English labels that MUST appear
      expect(screen.queryByText('Lessons')).toBeNull();
      fireEvent.press(screen.getByRole('button', { name: 'Choose a Story' }));
      expect(startAdventure).toHaveBeenCalled();
      expect(screen.queryByText('Achievements')).toBeNull();

      // Filipino labels that must NOT appear
      const text = view.toJSON();
      const allText = JSON.stringify(text);
      expect(allText).not.toContain('Mga Aralin');
      expect(allText).not.toContain('Naka-lock');
      expect(allText).not.toContain('Wala Pa');
      expect(allText).not.toContain('Mga Gantimpala');
      expect(allText).not.toContain('Wala pang gantimpala');
      expect(allText).not.toContain('Pumunta sa mga aralin');
      expect(allText).not.toContain('Naka-lock ang pakikipagsapalaran');
      expect(allText).not.toContain('Tingnan ang mga gantimpala');

      view.unmount();
    });

    it('opens achievements even when none have been earned', () => {
      renderDashboard();
      fireEvent.press(screen.getByLabelText('View achievements'));
      expect(noOpRewards).toHaveBeenCalled();
    });

    it('shows the latest achievement and opens the collection', () => {
      render(
        <DashboardCards
          adventure={learnerHomeDemo.adventure}
          dailyGoal={learnerHomeDemo.dailyGoal}
          onStartAdventure={startAdventure}
          onGoToLessons={noOpLessons}
          onViewRewards={noOpRewards}
          recentAchievement={{ title: 'First Steps', description: 'Completed your first lesson.' }}
        />
      );
      expect(screen.getByText('First Steps')).toBeTruthy();
      fireEvent.press(screen.getByLabelText('View achievements'));
      expect(noOpRewards).toHaveBeenCalled();
    });
  });

  // ── LearnerHeader ────────────────────────────────────────────────────────────

  describe('LearnerHeader', () => {
    it.each(viewports)('keeps workspace actions inside settings at %ipx', async (width) => {
      mockViewport = { width, height: (() => {
        if (width < 600) {
          return 844;
        } else {
          return 900;
        }
      })() };
      const view = renderHeader();

      expect(screen.queryByText('Join Workspace')).toBeNull();
      expect(screen.getByLabelText('Settings')).toBeTruthy();
      openSettings();
      expect(await screen.findByLabelText('Join Workspace')).toBeTruthy();

      const allText = JSON.stringify(view.toJSON());
      expect(allText).not.toContain('Sumali sa Workspace');
      expect(allText).not.toContain('Mga Setting');

      view.unmount();
    });

    it.each([
      ['Join Workspace', '/learner/workspaces'],
      ['Language & BAYA Story', '/learner/settings'],
    ])('navigates from %s and closes the menu', async (label, route) => {
      renderHeader();
      openSettings();
      fireEvent.press(await screen.findByLabelText(label));
      if (route === '/learner/settings') expect(openLearnerSettings).toHaveBeenCalled();
      else expect(mockPush).toHaveBeenCalledWith(route);
      await waitFor(() => expect(screen.queryByLabelText('Join Workspace')).toBeNull());
    });

    it('preserves access to workspace and sync settings', async () => {
      renderHeader();
      openSettings();
      fireEvent.press(await screen.findByLabelText('Workspace & Sync'));
      expect(mockOpenSettings).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByLabelText('Join Workspace')).toBeNull());
    });
  });
});
