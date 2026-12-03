import { formatPlainRubles, type Kopecks } from '@/shared/lib/money';
import type { DateKey } from '@/shared/lib/period';

import type { HistoryRow } from './history';

/** Диапазон «за всё время» для `listTransactions`: даты хранятся строками YYYY-MM-DD, сравнение строковое. */
export const ALL_TIME: { start: DateKey; endExclusive: DateKey } = { start: '0000-01-01', endExclusive: '9999-12-31' };

export interface HistoryFilter {
  type: 'all' | HistoryRow['type'];
  /** Пусто — любые счета. Подходит операция, где счёт — источник или получатель. */
  accountIds: string[];
  /** Пусто — любые категории. Выбранные категории скрывают переводы: у них категории нет. */
  categoryIds: string[];
  /** Пусто — любые теги. Подходит операция хотя бы с одним из выбранных тегов. */
  tagIds: string[];
  /** Границы суммы операции включительно; null — без границы. */
  amountMin: Kopecks | null;
  amountMax: Kopecks | null;
  /** За всё время вместо выбранного периода. */
  allTime: boolean;
}

export const EMPTY_FILTER: HistoryFilter = {
  type: 'all',
  accountIds: [],
  categoryIds: [],
  tagIds: [],
  amountMin: null,
  amountMax: null,
  allTime: false,
};

/** Сколько групп условий задано (тип, период, счета, категории, теги, сумма) — число на кнопке «Фильтры». */
export function activeFilterCount(filter: HistoryFilter): number {
  return (
    (filter.type !== 'all' ? 1 : 0) +
    (filter.allTime ? 1 : 0) +
    (filter.accountIds.length > 0 ? 1 : 0) +
    (filter.categoryIds.length > 0 ? 1 : 0) +
    (filter.tagIds.length > 0 ? 1 : 0) +
    (filter.amountMin !== null || filter.amountMax !== null ? 1 : 0)
  );
}

/** Регистр и «е/ё» при поиске не важны. */
const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е');

/**
 * Слова запроса: без регистра. Ведущие «#», «+», «−», «-» и конечный «₽» отбрасываются: в списке теги показаны как
 * «#еда», сумма как «−1 240 ₽», и найти нужно то, что видно. Пустой запрос — пустой список.
 */
function queryWords(query: string): string[] {
  return normalize(query)
    .split(/\s+/)
    .map((word) => word.replace(/^[#+\u2212-]+/, '').replace(/₽$/, ''))
    .filter((word) => word.length > 0);
}

/** Текст строки для поиска: комментарий, категория, счета, теги. Считается один раз на строку (строки не меняются до перезагрузки). */
const haystacks = new WeakMap<HistoryRow, string>();
function haystack(row: HistoryRow): string {
  let text = haystacks.get(row);
  if (text === undefined) {
    text = normalize(
      [row.note, row.category?.name, row.fromAccount?.name, row.toAccount?.name, ...row.tags.map((tag) => tag.name)]
        .filter(Boolean)
        .join('\n'),
    );
    haystacks.set(row, text);
  }
  return text;
}

function matchesWords(row: HistoryRow, words: readonly string[]): boolean {
  const text = haystack(row);
  const amount = formatPlainRubles(row.amount);
  // Точка в запросе — запятая суммы («350.50» = «350,50»), но в комментарии («ул.») точка остаётся точкой
  return words.every((word) => text.includes(word) || amount.includes(word.replaceAll('.', ',')));
}

function matchesFilter(row: HistoryRow, filter: HistoryFilter): boolean {
  if (filter.type !== 'all' && row.type !== filter.type) return false;
  if (
    filter.accountIds.length > 0 &&
    !(
      (row.fromAccount && filter.accountIds.includes(row.fromAccount.id)) ||
      (row.toAccount && filter.accountIds.includes(row.toAccount.id))
    )
  ) {
    return false;
  }
  if (filter.categoryIds.length > 0 && !(row.category && filter.categoryIds.includes(row.category.id))) return false;
  if (filter.tagIds.length > 0 && !row.tags.some((tag) => filter.tagIds.includes(tag.id))) return false;
  if (filter.amountMin !== null && row.amount < filter.amountMin) return false;
  if (filter.amountMax !== null && row.amount > filter.amountMax) return false;
  return true;
}

/**
 * Поиск и фильтры над загруженными строками: все условия через «И». Слова запроса ищутся подстрокой в комментарии,
 * названиях категории, счетов и тегов и в сумме; операция должна содержать каждое слово. Без условий возвращает тот же массив.
 */
export function filterRows(rows: readonly HistoryRow[], filter: HistoryFilter, query: string): readonly HistoryRow[] {
  const words = queryWords(query);
  if (words.length === 0 && activeFilterCount({ ...filter, allTime: false }) === 0) return rows;
  return rows.filter((row) => matchesFilter(row, filter) && matchesWords(row, words));
}
