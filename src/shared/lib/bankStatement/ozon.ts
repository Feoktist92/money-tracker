import type { Kopecks } from '../money';
import type { DateKey } from '../period';
import type { ImportRule, ParsedRow } from './rules';

/** Фрагмент текста PDF с координатами: x слева, y снизу вверх (как отдаёт pdf.js). */
export interface TextItem {
  str: string;
  x: number;
  y: number;
}

export interface Statement {
  owner: string | null;
  period: { from: DateKey; to: DateKey } | null;
  openingBalance: Kopecks;
  closingBalance: Kopecks;
  /** В порядке файла (у банка — от новых к старым). */
  rows: ParsedRow[];
}

/** Файл не тот или прочитан не целиком; сообщение можно показывать пользователю. */
export class StatementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StatementError';
  }
}

const NOT_OZON = 'Это не похоже на выписку Ozon Банка («Справка о движении средств»).';
const INCOMPLETE = 'Выписку прочитали не целиком, поэтому ничего не записано';

/** Границы колонок таблицы по x (пункты PDF). */
const COLUMN = { date: 0, doc: 150, text: 215, amount: 300, rubles: 395, balance: 480, end: 540 } as const;

const DATE_TIME = /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}:\d{2}:\d{2})$/;
const MONEY = /^([-+−])?\s*(\d[\d\s]*)[.,](\d{2})\s*₽$/;

function money(text: string): Kopecks | null {
  const m = MONEY.exec(text.trim());
  if (!m) return null;
  const [, sign, rubles = '', kopecks = ''] = m;
  const value = Number(rubles.replace(/\s/g, '')) * 100 + Number(kopecks);
  if (!Number.isSafeInteger(value)) return null;
  return sign === '-' || sign === '−' ? -value : value;
}

const dateKey = (d: string, m: string, y: string): DateKey => `${y}-${m}-${d}` as DateKey;

/** Фрагменты страницы, собранные в строки сверху вниз. */
function toLines(items: readonly TextItem[]): TextItem[][] {
  const byY = new Map<number, TextItem[]>();
  for (const item of items) {
    const str = item.str.trim();
    if (str === '') continue;
    const y = Math.round(item.y);
    const line = byY.get(y) ?? [];
    line.push({ str, x: item.x, y });
    byY.set(y, line);
  }
  return [...byY.entries()].sort((a, b) => b[0] - a[0]).map(([, line]) => line.sort((a, b) => a.x - b.x));
}

const inColumn = (line: readonly TextItem[], from: number, to: number): string[] =>
  line.filter((i) => i.x >= from && i.x < to).map((i) => i.str);

interface Draft {
  date: DateKey;
  time: string;
  amount: Kopecks;
  balance: Kopecks;
  doc: string[];
  text: string[];
}

/** Первая строка операции: дата со временем слева, сумма в рублях и остаток справа. */
function startRow(line: readonly TextItem[]): Draft | null {
  const when = DATE_TIME.exec(inColumn(line, COLUMN.date, COLUMN.doc)[0] ?? '');
  const amount = money(inColumn(line, COLUMN.rubles, COLUMN.balance).join(' '));
  const balance = money(inColumn(line, COLUMN.balance, Infinity).join(' '));
  if (!when || amount === null || balance === null) return null;
  const [, d = '', m = '', y = '', time = ''] = when;
  return {
    date: dateKey(d, m, y),
    time,
    amount,
    balance,
    doc: inColumn(line, COLUMN.doc, COLUMN.text),
    text: inColumn(line, COLUMN.text, COLUMN.amount),
  };
}

const HEADER_WORDS = new Set(
  'дата операции документа документ номер назначение платежа сумма в рублях валюте остаток после мск'.split(' '),
);

/** Шапка таблицы начинается с «Дата …» в колонке дат: у самих операций там только даты. */
const startsHeader = (line: readonly TextItem[]): boolean =>
  (inColumn(line, COLUMN.date, COLUMN.doc)[0] ?? '').startsWith('Дата');

/** Строка, где нет ничего, кроме слов из названий колонок. */
const onlyHeaderWords = (line: readonly TextItem[]): boolean =>
  line
    .flatMap((i) => i.str.toLowerCase().split(/[^а-яё]+/))
    .filter(Boolean)
    .every((word) => HEADER_WORDS.has(word)) && !line.some((i) => /\d/.test(i.str));

/**
 * Назначение одной строкой. Переносы по краям колонки и нарезка чтецом PDF оставляют следы: «2026-12- 03»,
 * «Отправитель :» и «Анна К .» склеиваются.
 */
const joinText = (parts: readonly string[]): string =>
  parts
    .join(' ')
    .replace(/(\d)-\s+(?=\d)/g, '$1-')
    .replace(/\s+([:.,;])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Название магазина или получателя платежа, если банк называет его в тексте. */
function merchantOf(text: string): string | null {
  const card = /^(?:Оплата|Возврат оплаты) товаров .*? сумма [\d\s.,]+ в (.+?) дата /.exec(text)?.[1];
  // «… в МАГАЗИН Город RU» → «МАГАЗИН».
  if (card) return card.replace(/\s+\S+\s+[A-Z]{2}$/, '').trim() || null;
  if (/^(?:Оплата|Возврат оплаты) товаров.* на Платформе Ozon/.test(text)) return 'Ozon';
  return /^Платеж в пользу (.+?),/.exec(text)?.[1]?.trim() ?? null;
}

const finishRow = (d: Draft): ParsedRow => {
  const text = joinText(d.text);
  return {
    date: d.date,
    time: d.time,
    amount: d.amount,
    text,
    merchant: merchantOf(text),
    externalId: d.doc.join('') || null,
    balanceAfter: d.balance,
  };
};

/** Проверка разбора: остатки идут цепочкой от входящего к исходящему, суммы сходятся с итогами банка. */
function verify(rows: readonly ParsedRow[], opening: Kopecks, closing: Kopecks, credit: Kopecks, debit: Kopecks): void {
  let balance = opening;
  let plus = 0;
  let minus = 0;
  for (const row of [...rows].reverse()) {
    balance += row.amount;
    if (row.amount > 0) plus += row.amount;
    else minus -= row.amount;
    if (balance !== row.balanceAfter)
      throw new StatementError(`${INCOMPLETE}: не сходится остаток после операции ${row.date}.`);
  }
  if (balance !== closing) throw new StatementError(`${INCOMPLETE}: не сходится исходящий остаток.`);
  if (plus !== credit || minus !== debit) throw new StatementError(`${INCOMPLETE}: суммы не совпали с итогами банка.`);
}

/**
 * Разбор «Справки о движении средств» Ozon Банка по координатам текста: порядок извлечения из PDF перепутан, а колонки
 * стоят на местах. Бросает `StatementError`, если это другой документ или проверка остатков и итогов не сошлась.
 */
export function parseOzonStatement(pages: readonly (readonly TextItem[])[]): Statement {
  let owner: string | null = null;
  let period: Statement['period'] = null;
  const totals: Partial<Record<'opening' | 'closing' | 'credit' | 'debit', Kopecks>> = {};
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  let tableOver = false;
  let inHeader = false;
  let isOzon = false;

  const TOTAL_LINES = [
    ['opening', /^Входящий остаток:\s*(.+)$/],
    ['closing', /^Исходящий остаток:\s*(.+)$/],
    ['credit', /^Итого зачислений за период:\s*(.+)$/],
    ['debit', /^Итого списаний за период:\s*(.+)$/],
  ] as const;

  for (const page of pages) {
    for (const line of toLines(page)) {
      // Чтец PDF может отдать двоеточие отдельным куском: «Владелец : …».
      const whole = line
        .map((i) => i.str)
        .join(' ')
        .replace(/\s+:/g, ':');
      if (/ОЗОН Банк|Ozon Банк/i.test(whole)) isOzon = true;
      const ownerMatch = /^Владелец:\s*(.+)$/.exec(whole);
      if (ownerMatch) owner = ownerMatch[1]?.trim() ?? null;
      const span = /^Период выписки:\s*(\d{2})\.(\d{2})\.(\d{4})\s*[–-]\s*(\d{2})\.(\d{2})\.(\d{4})/.exec(whole);
      if (span) {
        const [, d1 = '', m1 = '', y1 = '', d2 = '', m2 = '', y2 = ''] = span;
        period = { from: dateKey(d1, m1, y1), to: dateKey(d2, m2, y2) };
      }
      const total = TOTAL_LINES.find(([, re]) => re.test(whole));
      if (total) {
        const value = money(total[1].exec(whole)?.[1] ?? '');
        if (value !== null) totals[total[0]] = value;
        if (total[0] !== 'opening') {
          tableOver = true;
          current = null;
        }
        continue;
      }
      if (tableOver) continue;
      // Шапка повторяется на новых страницах: её строки не относятся ни к какой операции.
      if (startsHeader(line)) {
        inHeader = true;
        continue;
      }
      if (inHeader) {
        if (onlyHeaderWords(line)) continue;
        inHeader = false;
      }

      const started = startRow(line);
      if (started) {
        current = started;
        drafts.push(started);
      } else if (current) {
        // Продолжение операции: перенос номера документа и назначения (и вторая дата, она не нужна).
        current.doc.push(...inColumn(line, COLUMN.doc, COLUMN.text));
        current.text.push(...inColumn(line, COLUMN.text, COLUMN.amount));
      }
    }
  }

  const { opening, closing, credit, debit } = totals;
  if (!isOzon || opening === undefined || closing === undefined || credit === undefined || debit === undefined) {
    throw new StatementError(NOT_OZON);
  }
  const rows = drafts.map(finishRow);
  verify(rows, opening, closing, credit, debit);
  return { owner, period, openingBalance: opening, closingBalance: closing, rows };
}

const skip = (pattern: string): ImportRule => ({
  pattern,
  matchField: 'description',
  action: 'skip',
  categoryId: null,
});
const keep = (pattern: string): ImportRule => ({
  pattern,
  matchField: 'description',
  action: 'categorize',
  categoryId: null,
});

/**
 * Правила банка по умолчанию (идут после правил пользователя). Пропускается только то, что заведомо является
 * перекладыванием между своими счетами; покупки, зачисления зарплаты, выплаты и платежи импортируются. Всё остальное
 * (переводы людям, взнос наличных, переводы с карты в другой банк) остаётся без правила — это решает пользователь.
 * СБП «себе» узнаётся по имени владельца из шапки («Имя Отчество Ф.») и у получателя, и у отправителя.
 */
export function ozonPresets(owner: string | null): ImportRule[] {
  const [last, first, middle] = (owner ?? '').trim().split(/\s+/);
  const me = last && first && middle ? `${first} ${middle} ${last.charAt(0)}.` : null;
  return [
    skip('перевод собственных средств'),
    ...(me ? [skip(`получатель: ${me}`), skip(`отправитель: ${me}`)] : []),
    keep('оплата товаров'),
    keep('возврат оплаты товаров'),
    keep('для зачисления на счет'),
    keep('программе лояльности'),
    keep('пособ'),
    keep('платеж в пользу'),
  ];
}

/** Последние четыре цифры карты из назначений («… по карте 1234 …»); при нескольких картах — самая частая. */
export function ozonCard(rows: readonly Pick<ParsedRow, 'text'>[]): string | null {
  const seen = new Map<string, number>();
  for (const row of rows) {
    const card = /по карте (\d{4})(?!\d)/.exec(row.text)?.[1];
    if (card) seen.set(card, (seen.get(card) ?? 0) + 1);
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
