import type { TextItem } from '../bankStatement';

/** То из pdf.js, чем пользуемся. */
export interface PdfJs {
  getDocument(params: {
    data: Uint8Array;
    disableFontFace: boolean;
    useSystemFonts: boolean;
    isEvalSupported: boolean;
    verbosity: number;
  }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: object[] }> }>;
    }>;
    destroy(): Promise<void>;
  };
}

/** Файл не удалось прочитать как PDF; сообщение можно показывать пользователю. */
export class PdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfError';
  }
}

const MESSAGES: Record<string, string> = {
  PasswordException: 'PDF защищён паролем. Сохраните выписку без пароля и выберите её снова.',
  InvalidPDFException: 'Это не PDF или файл повреждён.',
};
const UNREADABLE = 'Не удалось прочитать PDF.';

interface RawItem {
  str: string;
  transform: number[];
}

const isText = (item: object): item is RawItem => 'str' in item && 'transform' in item;

/**
 * Текст PDF по страницам с координатами. Ничего не рисует. Байты `data` после вызова не используйте: pdf.js вправе
 * забрать буфер себе.
 */
export async function extractPages(pdfjs: PdfJs, data: Uint8Array): Promise<TextItem[][]> {
  const task = pdfjs.getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    // Код из файла не выполняется.
    isEvalSupported: false,
    // Только ошибки: без предупреждения о воркере в основном потоке.
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    const pages: TextItem[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      pages.push(items.filter(isText).map((i) => ({ str: i.str, x: i.transform[4] ?? 0, y: i.transform[5] ?? 0 })));
    }
    return pages;
  } catch (error) {
    throw new PdfError(MESSAGES[error instanceof Error ? error.name : ''] ?? UNREADABLE);
  } finally {
    await task.destroy();
  }
}
