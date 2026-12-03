import type { HistoryRow } from '@/entities/transaction';
import type { EntryEdit, EntrySession } from '@/features/amount-entry';
import { expressionFromKopecks } from '@/shared/lib/amount-input';
import type { DateKey } from '@/shared/lib/period';

/** Вид операции для шторки: те же сессии, что и при записи, только с её счетом и категорией. null — данные повреждены (нет счёта или категории). */
export function sessionFromRow(row: HistoryRow): EntrySession | null {
  const party = (p: { id: string; name: string } | null) => (p ? { id: p.id, name: p.name } : null);
  if (row.type === 'expense') {
    const account = party(row.fromAccount);
    const category = party(row.category);
    return account && category ? { type: 'expense', account, category } : null;
  }
  if (row.type === 'income') {
    const account = party(row.toAccount);
    const category = party(row.category);
    return account && category ? { type: 'income', category, account } : null;
  }
  const from = party(row.fromAccount);
  const to = party(row.toAccount);
  return from && to ? { type: 'transfer', from, to } : null;
}

/** Что подставить в шторку при правке: id, дата операции, сегодня, текущая сумма, комментарий и теги. */
export function editFromRow(
  row: HistoryRow,
  today: DateKey,
): EntryEdit & { expression: string; note: string; tagIds: string[] } {
  return {
    id: row.id,
    date: row.date,
    today,
    expression: expressionFromKopecks(row.amount),
    note: row.note ?? '',
    tagIds: row.tags.map((tag) => tag.id),
  };
}
