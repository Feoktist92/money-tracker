import { eq } from 'drizzle-orm';

import { accounts, categories, transactions } from '@/shared/db/schema';
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { groupByDay, type HistoryRow, listTransactions, summarizePeriod } from './history';
import { restoreTransaction, softDeleteTransaction, undoTransaction, updateTransactionAmount } from './transactions';

const RANGE = { start: '2026-10-01', endExclusive: '2026-11-01' };

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const expense = (date: string, amount: number, patch: Record<string, unknown> = {}) =>
    insertTestTransaction(db, {
      type: 'expense',
      amount,
      date,
      fromAccountId: ids.account['Основная']!,
      categoryId: ids.category['Продукты']!,
      ...patch,
    });
  return { db, ids, expense };
}

describe('listTransactions', () => {
  it('только операции периода: [start, endExclusive) по дате', async () => {
    const { db, expense } = await setup();
    expense('2026-09-30', 100);
    expense('2026-10-01', 200);
    expense('2026-10-31', 300);
    expense('2026-11-01', 400);
    const rows = await listTransactions(db, RANGE);
    expect(rows.map((r) => r.amount)).toEqual([300, 200]);
  });

  it('порядок: новые дни сверху, внутри дня — позже записанные выше', async () => {
    const { db, expense } = await setup();
    expense('2026-10-05', 1, { createdAt: 1000 });
    expense('2026-10-05', 2, { createdAt: 2000 });
    expense('2026-10-07', 3, { createdAt: 500 });
    expect((await listTransactions(db, RANGE)).map((r) => r.amount)).toEqual([3, 2, 1]);
  });

  it('удалённые не показываются, после отмены возвращаются', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    await softDeleteTransaction(db, id);
    expect(await listTransactions(db, RANGE)).toEqual([]);
    expect(await restoreTransaction(db, id)).toBe(true);
    expect(await listTransactions(db, RANGE)).toHaveLength(1);
  });

  it('расход: счёт-источник и категория с именем, значком и цветом', async () => {
    const { db, ids, expense } = await setup();
    expense('2026-10-05', 124000, { note: 'Пятёрочка' });
    const [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({
      type: 'expense',
      amount: 124000,
      note: 'Пятёрочка',
      toAccount: null,
      fromAccount: { id: ids.account['Основная'], name: 'Основная', icon: 'credit-card', color: 'violet' },
      category: { id: ids.category['Продукты'], name: 'Продукты', icon: 'shopping-basket' },
    });
  });

  it('доход: счёт-получатель и категория дохода; перевод: оба счёта, категории нет', async () => {
    const { db, ids } = await setup();
    insertTestTransaction(db, {
      type: 'income',
      amount: 5_000_000,
      date: '2026-10-01',
      toAccountId: ids.account['Основная']!,
      categoryId: ids.category['Зарплата']!,
    });
    insertTestTransaction(db, {
      type: 'transfer',
      amount: 100_000,
      date: '2026-10-02',
      fromAccountId: ids.account['Основная']!,
      toAccountId: ids.account['Накопления']!,
    });
    const [transfer, income] = await listTransactions(db, RANGE);
    expect(income).toMatchObject({
      type: 'income',
      fromAccount: null,
      toAccount: { name: 'Основная' },
      category: { name: 'Зарплата' },
    });
    expect(transfer).toMatchObject({
      type: 'transfer',
      category: null,
      fromAccount: { name: 'Основная' },
      toAccount: { name: 'Накопления' },
    });
  });

  it('архивные счёт и категория остаются в истории с названиями', async () => {
    const { db, ids, expense } = await setup();
    expense('2026-10-05', 100);
    await db.update(accounts).set({ archived: true }).where(eq(accounts.id, ids.account['Основная']!));
    await db.update(categories).set({ archived: true }).where(eq(categories.id, ids.category['Продукты']!));
    const [row] = await listTransactions(db, RANGE);
    expect(row!.fromAccount?.name).toBe('Основная');
    expect(row!.category?.name).toBe('Продукты');
  });

  it('пустой период — пустой список', async () => {
    const { db } = await setup();
    expect(await listTransactions(db, RANGE)).toEqual([]);
  });
});

describe('updateTransactionAmount', () => {
  it('меняет сумму и комментарий, комментарий обрезается, пустой становится null', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100, { note: 'старый' });
    expect(await updateTransactionAmount(db, id, { amount: 250, note: '  новый ' })).toBe(true);
    let [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({ amount: 250, note: 'новый', date: '2026-10-05' });
    await updateTransactionAmount(db, id, { amount: 250, note: '   ' });
    [row] = await listTransactions(db, RANGE);
    expect(row!.note).toBeNull();
  });

  it('комментарий не передан — остаётся прежним', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100, { note: 'старый' });
    await updateTransactionAmount(db, id, { amount: 250 });
    const [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({ amount: 250, note: 'старый' });
  });

  it('у перевода toAmount сбрасывается: после правки суммы он должен совпадать с ней', async () => {
    const { db, ids } = await setup();
    const id = insertTestTransaction(db, {
      type: 'transfer',
      amount: 1000,
      toAmount: 900,
      date: '2026-10-02',
      fromAccountId: ids.account['Основная']!,
      toAccountId: ids.account['Накопления']!,
    });
    await updateTransactionAmount(db, id, { amount: 2000 });
    const [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({ amount: 2000, toAmount: null });
  });

  it.each([0, -5, 1.5, Number.NaN, 100_000_000_000])('сумма %p отклоняется', async (amount) => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    await expect(updateTransactionAmount(db, id, { amount })).rejects.toThrow(RangeError);
  });

  it('удалённую или несуществующую операцию не трогает: false', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    await softDeleteTransaction(db, id);
    expect(await updateTransactionAmount(db, id, { amount: 500 })).toBe(false);
    expect(await updateTransactionAmount(db, 'нет', { amount: 500 })).toBe(false);
  });
});

describe('restoreTransaction', () => {
  it('живую и несуществующую операции не трогает: false', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    expect(await restoreTransaction(db, id)).toBe(false);
    expect(await restoreTransaction(db, 'нет')).toBe(false);
  });
});

const row = (patch: Partial<HistoryRow> & Pick<HistoryRow, 'id' | 'type' | 'amount' | 'date'>): HistoryRow => ({
  toAmount: null,
  note: null,
  fromAccount: null,
  toAccount: null,
  category: null,
  ...patch,
});

describe('groupByDay', () => {
  it('секции по дням в порядке строк; итог дня — доходы минус расходы', () => {
    const sections = groupByDay([
      row({ id: 'a', type: 'expense', amount: 1000, date: '2026-10-07' }),
      row({ id: 'b', type: 'income', amount: 5000, date: '2026-10-07' }),
      row({ id: 'c', type: 'expense', amount: 300, date: '2026-10-05' }),
    ]);
    expect(sections.map((s) => [s.date, s.total, s.rows.length])).toEqual([
      ['2026-10-07', 4000, 2],
      ['2026-10-05', -300, 1],
    ]);
  });

  it('переводы в итог не входят; день только из переводов — итога нет', () => {
    const sections = groupByDay([
      row({ id: 'a', type: 'transfer', amount: 9999, date: '2026-10-07' }),
      row({ id: 'b', type: 'transfer', amount: 1, date: '2026-10-06' }),
      row({ id: 'c', type: 'expense', amount: 100, date: '2026-10-06' }),
    ]);
    expect(sections.map((s) => s.total)).toEqual([null, -100]);
  });

  it('пустой список — нет секций; расходы и доходы одного дня в сумме 0 дают 0, а не null', () => {
    expect(groupByDay([])).toEqual([]);
    const [day] = groupByDay([
      row({ id: 'a', type: 'expense', amount: 500, date: '2026-10-07' }),
      row({ id: 'b', type: 'income', amount: 500, date: '2026-10-07' }),
    ]);
    expect(day!.total).toBe(0);
  });
});

describe('summarizePeriod', () => {
  it('расходы и доходы отдельно, переводы не входят', () => {
    expect(
      summarizePeriod([
        row({ id: 'a', type: 'expense', amount: 100, date: '2026-10-07' }),
        row({ id: 'b', type: 'expense', amount: 250, date: '2026-10-06' }),
        row({ id: 'c', type: 'income', amount: 1000, date: '2026-10-05' }),
        row({ id: 'd', type: 'transfer', amount: 777, date: '2026-10-05' }),
      ]),
    ).toEqual({ expense: 350, income: 1000 });
    expect(summarizePeriod([])).toEqual({ expense: 0, income: 0 });
  });
});

describe('undoTransaction', () => {
  it('записанную операцию удаляет, удалённую возвращает', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    expect(await undoTransaction(db, id, 'recorded')).toBe(true);
    expect(await listTransactions(db, RANGE)).toHaveLength(0);
    expect(await undoTransaction(db, id, 'deleted')).toBe(true);
    expect(await listTransactions(db, RANGE)).toHaveLength(1);
  });

  it('откатывать нечего: false, и повторная отмена ничего не портит', async () => {
    const { db, expense } = await setup();
    const id = expense('2026-10-05', 100);
    expect(await undoTransaction(db, id, 'deleted')).toBe(false);
    await undoTransaction(db, id, 'recorded');
    const [before] = await db.select().from(transactions).where(eq(transactions.id, id));
    expect(await undoTransaction(db, id, 'recorded')).toBe(false);
    const [after] = await db.select().from(transactions).where(eq(transactions.id, id));
    expect(after!.deletedAt).toBe(before!.deletedAt);
  });
});
