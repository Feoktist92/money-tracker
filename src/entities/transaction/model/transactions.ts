import { and, eq, isNotNull, isNull } from 'drizzle-orm';

import { transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { newId } from '@/shared/lib/id';
import { type Kopecks, MAX_TRANSACTION_AMOUNT } from '@/shared/lib/money';
import { type DateKey, isDateKey } from '@/shared/lib/period';

import { replaceTransactionTags } from './tags';

export type NewTransaction =
  | { type: 'expense'; amount: Kopecks; fromAccountId: string; categoryId: string; date: DateKey; note?: string }
  | { type: 'income'; amount: Kopecks; toAccountId: string; categoryId: string; date: DateKey; note?: string }
  | {
      type: 'transfer';
      amount: Kopecks;
      /** Сколько зачислено на счёт-получатель, если отличается от списанного. */
      toAmount?: Kopecks;
      fromAccountId: string;
      toAccountId: string;
      date: DateKey;
      note?: string;
    };

function assertPositiveKopecks(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${field}: нужна положительная сумма в целых копейках, получено ${value}`);
  }
  if (value > MAX_TRANSACTION_AMOUNT) {
    throw new RangeError(
      `${field}: сумма больше предела ${MAX_TRANSACTION_AMOUNT} коп. (999 999 999,99 ₽), получено ${value}`,
    );
  }
}

/** Записывает операцию и возвращает её id. Бросает RangeError на некорректной сумме, дате или переводе на тот же счёт. */
export async function addTransaction(db: Db, tx: NewTransaction): Promise<string> {
  assertPositiveKopecks(tx.amount, 'amount');
  if (!isDateKey(tx.date)) throw new RangeError(`Некорректная дата операции: ${tx.date}`);
  const id = newId();
  const base = { id, type: tx.type, amount: tx.amount, date: tx.date, note: tx.note?.trim() || null };

  if (tx.type === 'expense') {
    await db.insert(transactions).values({ ...base, fromAccountId: tx.fromAccountId, categoryId: tx.categoryId });
  } else if (tx.type === 'income') {
    await db.insert(transactions).values({ ...base, toAccountId: tx.toAccountId, categoryId: tx.categoryId });
  } else {
    if (tx.fromAccountId === tx.toAccountId) throw new RangeError('Перевод на тот же счёт');
    if (tx.toAmount !== undefined) assertPositiveKopecks(tx.toAmount, 'toAmount');
    await db.insert(transactions).values({
      ...base,
      fromAccountId: tx.fromAccountId,
      toAccountId: tx.toAccountId,
      toAmount: tx.toAmount ?? null,
    });
  }
  return id;
}

/** Мягкое удаление: операция остаётся в базе, но не учитывается ни в балансах, ни в тратах. */
export async function softDeleteTransaction(db: Db, id: string): Promise<void> {
  await db.update(transactions).set({ deletedAt: Date.now() }).where(eq(transactions.id, id));
}

/**
 * Что можно изменить в существующей операции: сумма, комментарий, дата, счета и категория. Вид операции не меняется
 * (`type` в патче — это вид, который правится: он же защищает от записи полей чужого вида). Счета и категория
 * задаются целиком по виду: расход — откуда и категория, доход — куда и категория, перевод — оба счёта.
 */
export type TransactionPatch = {
  amount: Kopecks;
  /** Не передан — комментарий остаётся прежним; пустой или из пробелов — становится null. */
  note?: string;
  /** Не передана — дата остаётся прежней. */
  date?: DateKey;
} & (
  | { type: 'expense'; fromAccountId: string; categoryId: string }
  | { type: 'income'; toAccountId: string; categoryId: string }
  | { type: 'transfer'; fromAccountId: string; toAccountId: string }
);

/**
 * Правит не удалённую операцию того же вида. Проверки как при записи: сумма, дата, перевод на тот же счёт — `RangeError`.
 * Если передан `tagIds`, набор тегов операции заменяется им в той же транзакции базы: сбой тегов (например, неизвестный
 * тег) откатывает и правку, частичной записи не бывает; неизменившийся набор не пересоздаётся.
 * `toAmount` сбрасывается всегда: после правки суммы перевода в одной валюте он должен совпадать с ней.
 * TODO(фаза 9): для переводов между валютами `toAmount` нужно редактировать отдельным полем, а не сбрасывать.
 * Возвращает false, если подходящей операции нет (нет, удалена или другого вида).
 */
export async function updateTransaction(
  db: Db,
  id: string,
  patch: TransactionPatch,
  tagIds?: readonly string[],
): Promise<boolean> {
  assertPositiveKopecks(patch.amount, 'amount');
  if (patch.date !== undefined && !isDateKey(patch.date))
    throw new RangeError(`Некорректная дата операции: ${patch.date}`);
  if (patch.type === 'transfer' && patch.fromAccountId === patch.toAccountId)
    throw new RangeError('Перевод на тот же счёт');

  const parties =
    patch.type === 'expense'
      ? { fromAccountId: patch.fromAccountId, categoryId: patch.categoryId }
      : patch.type === 'income'
        ? { toAccountId: patch.toAccountId, categoryId: patch.categoryId }
        : { fromAccountId: patch.fromAccountId, toAccountId: patch.toAccountId };
  return db.transaction((tx) => {
    const updated = tx
      .update(transactions)
      .set({
        amount: patch.amount,
        ...(patch.note !== undefined ? { note: patch.note.trim() || null } : {}),
        ...(patch.date !== undefined ? { date: patch.date } : {}),
        ...parties,
        toAmount: null,
      })
      .where(and(eq(transactions.id, id), eq(transactions.type, patch.type), isNull(transactions.deletedAt)))
      .returning({ id: transactions.id })
      .all();
    if (updated.length === 0) return false;
    if (tagIds !== undefined) replaceTransactionTags(tx, id, tagIds);
    return true;
  });
}

/** Отмена удаления: возвращает мягко удалённую операцию. Возвращает false, если такой удалённой операции нет. */
export async function restoreTransaction(db: Db, id: string): Promise<boolean> {
  const updated = await db
    .update(transactions)
    .set({ deletedAt: null })
    .where(and(eq(transactions.id, id), isNotNull(transactions.deletedAt)))
    .returning({ id: transactions.id });
  return updated.length > 0;
}

/** Что отменяет snackbar: только что записанную операцию (удаляет) или только что удалённую (возвращает). */
export type UndoKind = 'recorded' | 'deleted';

/** Откат последнего действия из snackbar «Отменить». Возвращает false, если откатывать уже нечего. */
export async function undoTransaction(db: Db, id: string, kind: UndoKind): Promise<boolean> {
  if (kind === 'deleted') return restoreTransaction(db, id);
  const deleted = await db
    .update(transactions)
    .set({ deletedAt: Date.now() })
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
    .returning({ id: transactions.id });
  return deleted.length > 0;
}
