import { extractPages, PdfError, type PdfJs } from './pdfText';
import { acceptNullCloneOptions } from './runtime';

const text = (str: string, x: number, y: number) => ({ str, transform: [7, 0, 0, 7, x, y] });

/** Подмена pdf.js: страницы — списки фрагментов; `fail` — чем ответить вместо документа. */
function fakePdfjs(pages: object[][], fail?: Error) {
  const destroy = jest.fn(() => Promise.resolve());
  const getDocument = jest.fn(() => ({
    promise: fail
      ? Promise.reject(fail)
      : Promise.resolve({
          numPages: pages.length,
          getPage: (n: number) => Promise.resolve({ getTextContent: () => Promise.resolve({ items: pages[n - 1] }) }),
        }),
    destroy,
  }));
  return { pdfjs: { getDocument } as unknown as PdfJs, getDocument, destroy };
}

const named = (name: string) => Object.assign(new Error('x'), { name });
const DATA = new Uint8Array([37, 80, 68, 70]);

describe('extractPages', () => {
  it('страницы по порядку; из матрицы берутся x и y; метки разметки без текста пропускаются', async () => {
    const { pdfjs } = fakePdfjs([[text('раз', 55, 800), { type: 'beginMarkedContent' }], [text('два', 162, 40.5)]]);
    await expect(extractPages(pdfjs, DATA)).resolves.toEqual([
      [{ str: 'раз', x: 55, y: 800 }],
      [{ str: 'два', x: 162, y: 40.5 }],
    ]);
  });

  it('читает только текст: без шрифтов страницы и без выполнения кода из файла; документ закрывается', async () => {
    const { pdfjs, getDocument, destroy } = fakePdfjs([[]]);
    await extractPages(pdfjs, DATA);
    expect(getDocument).toHaveBeenCalledWith(
      expect.objectContaining({ data: DATA, disableFontFace: true, useSystemFonts: false, isEvalSupported: false }),
    );
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['PasswordException', /паролем/],
    ['InvalidPDFException', /не PDF/],
    ['TypeError', /Не удалось прочитать/],
  ])('%s → понятное сообщение, документ всё равно закрывается', async (name, message) => {
    const { pdfjs, destroy } = fakePdfjs([], named(name));
    const result = extractPages(pdfjs, DATA);
    await expect(result).rejects.toThrow(PdfError);
    await expect(result).rejects.toThrow(message);
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});

describe('acceptNullCloneOptions', () => {
  /** Как полифил Expo: настройки разбираются деструктуризацией, и `null` её роняет. */
  const strict = (value: unknown, { json }: { json?: boolean } = {}) => ({ value, json });

  it('null вместо настроек (так зовёт pdf.js) не роняет копирование, настройки доходят как есть', () => {
    const scope = { structuredClone: strict } as unknown as { structuredClone: typeof structuredClone };
    acceptNullCloneOptions(scope);
    expect(scope.structuredClone(1, null as never)).toEqual({ value: 1, json: undefined });
    expect(scope.structuredClone(2, { json: true } as never)).toEqual({ value: 2, json: true });
  });

  it('повторный вызов не оборачивает ещё раз', () => {
    const scope = { structuredClone: strict } as unknown as { structuredClone: typeof structuredClone };
    acceptNullCloneOptions(scope);
    const once = scope.structuredClone;
    acceptNullCloneOptions(scope);
    expect(scope.structuredClone).toBe(once);
  });
});
