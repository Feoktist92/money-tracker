const SHEET_BOTTOM_GAP = 16;

/**
 * Нижний отступ шторки. React Native сообщает высоту клавиатуры без системной панели навигации (Android), поэтому
 * при открытой клавиатуре отступы складываются: клавиатура и панель навигации под ней.
 */
export function sheetBottomPadding(insetBottom: number, keyboard: number): number {
  return SHEET_BOTTOM_GAP + (keyboard > 0 ? keyboard + insetBottom : insetBottom);
}
