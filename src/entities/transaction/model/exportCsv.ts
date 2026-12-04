import { guardFormula, toCsv } from '@/shared/lib/csv';
import { formatPlainRubles } from '@/shared/lib/money';
import type { DateKey } from '@/shared/lib/period';

import type { HistoryRow } from './history';

export const EXPORT_HEADER = [
  'Дата',
  'Тип',
  'Сумма',
  'Счёт',
  'Счёт назначения',
  'Сумма зачисления',
  'Категория',
  'Теги',
  'Комментарий',
] as const;

const TYPE_TITLE: Record<HistoryRow['type'], string> = { expense: 'Расход', income: 'Доход', transfer: 'Перевод' };

/** ГГГГ-ММ-ДД → ДД.ММ.ГГГГ: так дату читает русский Excel. */
const ruDate = (d: DateKey): string => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

/**
 * Операции → CSV для Excel и таблиц: UTF-8 с BOM, «;», суммы с запятой, даты ДД.ММ.ГГГГ. Строки идут от старых к новым
 * (на вход — как отдаёт `listTransactions`, от новых к старым). У перевода «Счёт» — откуда, «Счёт назначения» — куда.
 */
export function transactionsToCsv(rows: readonly HistoryRow[]): string {
  const lines = [...rows].reverse().map((r) => {
    const transfer = r.type === 'transfer';
    return [
      ruDate(r.date),
      TYPE_TITLE[r.type],
      formatPlainRubles(r.amount),
      guardFormula((r.type === 'income' ? r.toAccount : r.fromAccount)?.name ?? ''),
      guardFormula(transfer ? (r.toAccount?.name ?? '') : ''),
      transfer && r.toAmount !== null ? formatPlainRubles(r.toAmount) : '',
      guardFormula(r.category?.name ?? ''),
      guardFormula(r.tags.map((t) => `#${t.name}`).join(' ')),
      guardFormula(r.note ?? ''),
    ];
  });
  return toCsv([[...EXPORT_HEADER], ...lines]);
}
