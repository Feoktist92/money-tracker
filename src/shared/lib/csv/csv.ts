export interface CsvOptions {
  /** Разделитель: для русского Excel — «;». */
  delimiter?: string;
  /** Метка порядка байтов в начале: без неё Excel открывает UTF-8 кракозябрами. */
  bom?: boolean;
}

const BOM = '\uFEFF';

function cell(value: string, delimiter: string): string {
  const needsQuotes = value.includes(delimiter) || /["\r\n]/.test(value);
  return needsQuotes ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Таблица → текст CSV (RFC 4180: CRLF, кавычки удваиваются). */
export function toCsv(rows: readonly (readonly string[])[], { delimiter = ';', bom = true }: CsvOptions = {}): string {
  const body = rows.map((row) => `${row.map((c) => cell(c, delimiter)).join(delimiter)}\r\n`).join('');
  return bom && body !== '' ? BOM + body : body;
}

/**
 * Защита от формул: таблицы выполняют текст, начинающийся с «=», «+», «-», «@», табуляции или перевода строки.
 * Такой текст получает ведущий апостроф и показывается как обычный.
 */
export function guardFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}
