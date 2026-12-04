import type { PdfJs } from './pdfText';

type CloneScope = { structuredClone: typeof structuredClone };

const patched = new WeakSet<object>();

/**
 * pdf.js зовёт `structuredClone(value, null)`. По стандарту так можно, а полифил Expo (Hermes своего не имеет) на `null`
 * падает. Обёртка превращает `null` в «настроек нет»; остальные вызовы идут как были.
 */
export function acceptNullCloneOptions(scope: CloneScope): void {
  if (patched.has(scope.structuredClone)) return;
  const original = scope.structuredClone;
  const wrapped: typeof structuredClone = (value, options) => original(value, options ?? undefined);
  patched.add(wrapped);
  scope.structuredClone = wrapped;
}

let loaded: PdfJs | null = null;

/**
 * pdf.js подключается при первом чтении, а не при запуске приложения. Отдельного потока на телефоне нет, поэтому
 * обработчик воркера кладётся в `globalThis.pdfjsWorker`: так pdf.js выполняет его в основном потоке.
 */
export function loadPdfjs(): PdfJs {
  if (loaded) return loaded;
  acceptNullCloneOptions(globalThis);
  // require, а не import: библиотека весит мегабайты и нужна только при импорте PDF, после обёртки выше.
  /* eslint-disable @typescript-eslint/no-require-imports */
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = require('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const library = require('pdfjs-dist/legacy/build/pdf.mjs') as PdfJs;
  /* eslint-enable @typescript-eslint/no-require-imports */
  loaded = library;
  return library;
}
