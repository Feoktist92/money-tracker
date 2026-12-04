import type { TextItem } from '../bankStatement';

import { extractPages } from './pdfText';
import { loadPdfjs } from './runtime';

export { PdfError } from './pdfText';

/** Текст PDF по страницам с координатами (см. `extractPages`). */
export const readPdfPages = (data: Uint8Array): Promise<TextItem[][]> => extractPages(loadPdfjs(), data);
