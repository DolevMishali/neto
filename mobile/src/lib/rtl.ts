import { I18nManager, Platform, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Layout direction without double flipping.
 *
 * The app language (he = RTL, en = LTR) can change at runtime, but React Native's native
 * direction (`I18nManager.isRTL`) is fixed at launch and follows the device language
 * (Expo SDK 58 enables RTL support by default). So we never assume either one:
 *
 *   visual direction we want = app language
 *   native direction         = I18nManager.isRTL on iOS/Android; on web we set <html dir>
 *                              to the app language ourselves, so it always matches.
 *
 * Rows: 'row' already follows the native direction, so we reverse only when the two differ.
 * Text: React Native swaps textAlign left/right under native RTL, so we pick the side that
 * ends up visually correct. The rule is in this one file so a device check can tune it.
 * Spacing uses symmetric padding/gap only (no left/right/start/end) for the same reason.
 */
const nativeRTL = (appRTL: boolean) => (Platform.OS === 'web' ? appRTL : I18nManager.isRTL);
const swapsTextAlign = Platform.OS !== 'web' && I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL;

export type Dir = {
  rtl: boolean;
  row: ViewStyle['flexDirection'];
  /** text aligned to the reading start */
  start: TextStyle;
  /** text aligned to the reading end (numbers column etc.) */
  end: TextStyle;
  /** multiply an icon's scaleX by this to point "forward" in reading order */
  forward: 1 | -1;
};

export function makeDir(rtl: boolean): Dir {
  const row = rtl === nativeRTL(rtl) ? 'row' : 'row-reverse';
  const right = rtl !== swapsTextAlign; // true => pass 'right'
  return {
    rtl,
    row,
    start: { textAlign: right ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
    end: { textAlign: right ? 'left' : 'right', writingDirection: rtl ? 'rtl' : 'ltr' },
    forward: rtl ? -1 : 1,
  };
}

/** On web, keep <html dir/lang> in sync so the browser's bidi algorithm and scrolling follow the app language. */
export function syncWebDocument(rtl: boolean, lang: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.documentElement.lang = lang;
}
