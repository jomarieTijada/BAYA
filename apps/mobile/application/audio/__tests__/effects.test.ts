import { startPlayback } from '../driver';
import { playCue } from '../effects';

jest.mock('../driver', () => ({ startPlayback: jest.fn() }));

it('plays distinct events, suppresses immediate duplicates and disposes players', () => {
  const dispose = jest.fn();
  const start = jest.mocked(startPlayback);
  start.mockReturnValue({ dispose });
  playCue('correct');
  playCue('correct');
  playCue('star');
  expect(start).toHaveBeenCalledTimes(2);
  start.mock.calls[0][1]('ready');
  start.mock.calls[1][1]('error');
  expect(dispose).toHaveBeenCalledTimes(2);
});

it('keeps navigation working if the device cannot play audio', () => {
  jest.mocked(startPlayback).mockImplementationOnce(() => { throw Error('Unavailable'); });
  expect(() => playCue('next')).not.toThrow();
});
