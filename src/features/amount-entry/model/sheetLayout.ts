/** Высота блока над шторкой: плитка-превью 120 + зазор до полоски 6 + полоска 8 + отступ 8. */
export const PREVIEW_BLOCK_HEIGHT = 142;

const TOP_MARGIN = 8;

/** Помещается ли плитка-превью над шторкой: на малых экранах и при крупном шрифте она скрывается. */
export function previewFits({
  windowHeight,
  insetTop,
  sheetHeight,
}: {
  windowHeight: number;
  insetTop: number;
  sheetHeight: number;
}): boolean {
  return sheetHeight + PREVIEW_BLOCK_HEIGHT <= windowHeight - insetTop - TOP_MARGIN;
}
