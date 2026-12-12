import AsyncStorage from '@react-native-async-storage/async-storage';

import { defaultState, sanitize, type AppState } from './state';

/**
 * Local persistence (on-device only, nothing leaves the phone).
 * Own key and version, separate from the web app's `shekel-v1` / `neto-jobq`
 * (the WebView's localStorage is not visible to this app).
 */
export const STORAGE_KEY = 'neto.mobile.state.v1';
/** A value that could not be parsed is moved here instead of being silently overwritten. */
export const BROKEN_KEY = 'neto.mobile.state.v1.unreadable';

export type LoadResult = { state: AppState; status: 'new' | 'ok' | 'recovered' };

export async function loadState(): Promise<LoadResult> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: defaultState(), status: 'recovered' };
  }
  if (raw == null) return { state: defaultState(), status: 'new' };
  try {
    return { state: sanitize(JSON.parse(raw)), status: 'ok' };
  } catch {
    try {
      await AsyncStorage.setItem(BROKEN_KEY, raw);
    } catch {}
    return { state: defaultState(), status: 'recovered' };
  }
}

export async function saveState(s: AppState): Promise<boolean> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
