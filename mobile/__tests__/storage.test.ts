import AsyncStorage from '@react-native-async-storage/async-storage';

import { defaultState } from '@/lib/state';
import { BROKEN_KEY, loadState, saveState, STORAGE_KEY } from '@/lib/storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => AsyncStorage.clear());

it('first launch: new default state', async () => {
  expect(await loadState()).toEqual({ state: defaultState(), status: 'new' });
});

it('round-trips progress (simulated reload)', async () => {
  const s = defaultState();
  s.onboarded = true;
  s.progress.done['payslip-0'] = 80;
  s.progress.xp = 10;
  s.prefs.lang = 'en';
  expect(await saveState(s)).toBe(true);
  const r = await loadState();
  expect(r.status).toBe('ok');
  expect(r.state).toEqual(s);
});

it('unreadable data is set aside, not overwritten', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, '{not json');
  const r = await loadState();
  expect(r.status).toBe('recovered');
  expect(await AsyncStorage.getItem(BROKEN_KEY)).toBe('{not json');
});

it('never touches the web app keys', async () => {
  await saveState(defaultState());
  const keys = await AsyncStorage.getAllKeys();
  expect(keys).toEqual([STORAGE_KEY]);
  expect(keys).not.toContain('shekel-v1');
});

it('reports a failed write', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
  expect(await saveState(defaultState())).toBe(false);
});
