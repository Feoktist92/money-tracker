import { and, inArray, isNotNull } from 'drizzle-orm';

import { transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { newId } from '@/shared/lib/id';
import { type Kopecks, MAX_TRANSACTION_AMOUNT } from '@/shared/lib/money';
import { type DateKey, isDateKey } from '@/shared/lib/period';

/** Строка выписки, готовая к записи: вид, счёт и категория уже выбраны. */
export interface ImportItem {
  type: 'expense' | 'income';
  /** Положительная сумма в копейках: знак задаёт вид. */
  amount: Kopecks;
  date: DateKey;
  accountId: string;
  categoryId: string;
  note: string | null;
  importHash: string;
}

export interface ImportResult {
  addedIds: string[];
  /** Уже есть в базе (в том числе удалённые) или повторяются в самой партии. */
  duplicates: number;
}

/** Значений в одном `IN (…)`: ниже предела переменных SQLite. */
const CHUNK = 500;

const chunks = <T>(list: readonly T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

type Reader = Pick<Db, 'select'>;

/** Какие из этих хэшей уже есть в базе. Удалённые операции тоже считаются: удалённое импорт не воскрешает. */
export function findImportedHashes(db: Reader, hashes: readonly string[]): Set<string> {
  const found = new Set<string>();
  for (const part of chunks(hashes)) {
    const rows = db
      .select({ hash: transactions.importHash })
      .from(transactions)
      .where(inArray(transactions.importHash, part))
      .all();
    for (const r of rows) if (r.hash !== null) found.add(r.hash);
  }
  return found;
}

function check(item: ImportItem): void {
  if (!Number.isSafeInteger(item.amount) || item.amount <= 0 || item.amount > MAX_TRANSACTION_AMOUNT) {
    throw new RangeError(`Некорректная сумма в выписке: ${item.amount}`);
  }
  if (!isDateKey(item.date)) throw new RangeError(`Некорректная дата в выписке: ${item.date}`);
  if (item.importHash === '') throw new RangeError('У строки выписки нет хэша');
}

/**
 * Записывает строки выписки одной транзакцией: при любой ошибке в базе не остаётся ничего из партии.
 * Дубли по `importHash` пропускаются.
 */
export function importTransactions(db: Db, items: readonly ImportItem[]): ImportResult {
  items.forEach(check);
  return db.transaction((tx) => {
    const seen = findImportedHashes(
      tx,
      items.map((i) => i.importHash),
    );
    const addedIds: string[] = [];
    let duplicates = 0;
    for (const item of items) {
      if (seen.has(item.importHash)) {
        duplicates++;
        continue;
      }
      seen.add(item.importHash);
      const id = newId();
      tx.insert(transactions)
        .values({
          id,
          type: item.type,
          amount: item.amount,
          fromAccountId: item.type === 'expense' ? item.accountId : null,
          toAccountId: item.type === 'income' ? item.accountId : null,
          categoryId: item.categoryId,
          date: item.date,
          note: item.note?.trim() || null,
          importHash: item.importHash,
        })
        .run();
      addedIds.push(id);
    }
    return { addedIds, duplicates };
  });
}

/**
 * Отмена только что сделанного импорта: добавленные операции удаляются совсем (не «мягко»), чтобы тот же файл можно было
 * импортировать заново. Операции, пришедшие не из импорта, не трогает. Возвращает число удалённых.
 */
export function undoImport(db: Db, ids: readonly string[]): number {
  return db.transaction((tx) => {
    let removed = 0;
    for (const part of chunks(ids)) {
      const where = and(inArray(transactions.id, part), isNotNull(transactions.importHash));
      removed += tx.select({ id: transactions.id }).from(transactions).where(where).all().length;
      tx.delete(transactions).where(where).run();
    }
    return removed;
  });
}
