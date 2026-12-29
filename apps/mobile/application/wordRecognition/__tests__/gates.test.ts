import { approvedCurriculum } from '../../../content/approvedCurriculum';

const complete = approvedCurriculum.map(({ id }) => ({ id, status: 'completed' as const }));

function loadGate(platform: 'web' | 'android', preview = false) {
  const dev = Object.getOwnPropertyDescriptor(global, '__DEV__')!;
  const previous = process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW;
  try {
    Object.defineProperty(global, '__DEV__', { configurable: true, value: false });
    process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW = preview ? '1' : '0';
    jest.doMock('react-native', () => ({ Platform: { OS: platform } }));
    let gate!: typeof import('../gates');
    jest.isolateModules(() => { gate = jest.requireActual('../gates'); });
    return gate;
  } finally {
    jest.dontMock('react-native');
    Object.defineProperty(global, '__DEV__', dev);
    if (previous === undefined) delete process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW;
    else process.env.EXPO_PUBLIC_BAYA_WORD_PREVIEW = previous;
  }
}

it('unlocks the web lesson menu and route only for the complete curriculum', () => {
  const { canPractice, developmentPreview } = loadGate('web');
  expect(developmentPreview).toBe(false);
  expect(canPractice([])).toBe(false);
  for (const { id } of complete) {
    const other = complete.filter(row => row.id !== id);
    expect(canPractice(other)).toBe(false);
    expect(canPractice([...other, { id, status: 'current' }])).toBe(false);
    expect(canPractice([...other, { id, status: 'locked' }])).toBe(false);
  }
  expect(canPractice(complete)).toBe(true);
});

it('reserves early preview access for web and never enables native inference', () => {
  expect(loadGate('web', true).canPractice([])).toBe(true);
  expect(loadGate('android', true).canPractice(complete)).toBe(false);
});
