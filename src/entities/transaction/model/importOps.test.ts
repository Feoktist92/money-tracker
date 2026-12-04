import { eq } from 'drizzle-orm';

import { tags, transactions, transactionTags } from '@/shared/db/schema';
import { createTestDb, seededIds } from '@/shared/db/testing';

import { findImportedHashes, type ImportItem, importTransactions, undoImport } from './importOps';

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const accountId = ids.account['Основная'] as string;
  const food = ids.category['Продукты'] as string;
  const salary = ids.category['Зарплата'] as string;
  const item = (patch: Partial<ImportItem> & { importHash: string }): ImportItem => ({
    type: 'expense',
    amount: 20_000,
    date: '2026-12-03',
    accountId,
    categoryId: food,
    note: 'PELIKAN',
    ...patch,
  });
  const all = () => db.select().from(transactions).all();
  return { db, ids, accountId, food, salary, item, all };
}

describe('importTransactions', () => {
  it('расход списывается со счёта, доход зачисляется на него; хэш и комментарий сохраняются', async () => {
    const { db, accountId, salary, item, all } = await setup();
    const result = importTransactions(db, [
      item({ importHash: 'h1' }),
      item({ importHash: 'h2', type: 'income', amount: 5_000_000, categoryId: salary, note: null }),
    ]);
    expect(result.addedIds).toHaveLength(2);
    expect(result.duplicates).toBe(0);
    expect(all().find((t) => t.importHash === 'h1')).toMatchObject({
      type: 'expense',
      fromAccountId: accountId,
      toAccountId: null,
      amount: 20_000,
      note: 'PELIKAN',
    });
    expect(all().find((t) => t.importHash === 'h2')).toMatchObject({
      type: 'income',
      toAccountId: accountId,
      fromAccountId: null,
      note: null,
    });
  });

  it('повторный импорт того же файла ничего не добавляет', async () => {
    const { db, item, all } = await setup();
    const file = [item({ importHash: 'h1' }), item({ importHash: 'h2' })];
    importTransactions(db, file);
    const again = importTransactions(db, file);
    expect(again).toEqual({ addedIds: [], duplicates: 2 });
    expect(all()).toHaveLength(2);
  });

  it('удалённую операцию повторный импорт не воскрешает', async () => {
    const { db, item, all } = await setup();
    const [id] = importTransactions(db, [item({ importHash: 'h1' })]).addedIds;
    db.update(transactions)
      .set({ deletedAt: 1 })
      .where(eq(transactions.id, id as string))
      .run();
    expect(importTransactions(db, [item({ importHash: 'h1' })])).toEqual({ addedIds: [], duplicates: 1 });
    expect(all()).toHaveLength(1);
  });

  it('одинаковый хэш внутри одной партии добавляется один раз', async () => {
    const { db, item, all } = await setup();
    const result = importTransactions(db, [item({ importHash: 'h1' }), item({ importHash: 'h1' })]);
    expect(result.duplicates).toBe(1);
    expect(all()).toHaveLength(1);
  });

  it('одна плохая строка — не записывается ничего', async () => {
    const { db, item, all } = await setup();
    const bad = [item({ importHash: 'ok' }), item({ importHash: 'zero', amount: 0 })];
    expect(() => importTransactions(db, bad)).toThrow(RangeError);
    expect(() =>
      importTransactions(db, [item({ importHash: 'ok' }), item({ importHash: 'd', date: '2026-02-30' })]),
    ).toThrow(RangeError);
    expect(() =>
      importTransactions(db, [item({ importHash: 'ok' }), item({ importHash: 'big', amount: 100_000_000_000 })]),
    ).toThrow(RangeError);
    expect(all()).toHaveLength(0);
  });

  it('несуществующая категория откатывает всю партию (внешние ключи)', async () => {
    const { db, item, all } = await setup();
    expect(() =>
      importTransactions(db, [item({ importHash: 'ok' }), item({ importHash: 'x', categoryId: 'нет' })]),
    ).toThrow();
    expect(all()).toHaveLength(0);
  });

  it('тысяча строк: поиск дублей порциями не теряет ни одной', async () => {
    const { db, item, all } = await setup();
    const many = Array.from({ length: 1_200 }, (_, i) => item({ importHash: `h${i}` }));
    expect(importTransactions(db, many).addedIds).toHaveLength(1_200);
    expect(importTransactions(db, many)).toEqual({ addedIds: [], duplicates: 1_200 });
    expect(all()).toHaveLength(1_200);
  });
});

describe('findImportedHashes', () => {
  it('возвращает только те хэши, что уже есть в базе; пустой список — пустой ответ', async () => {
    const { db, item } = await setup();
    importTransactions(db, [item({ importHash: 'a' })]);
    expect([...findImportedHashes(db, ['a', 'b'])]).toEqual(['a']);
    expect(findImportedHashes(db, []).size).toBe(0);
  });
});

describe('undoImport', () => {
  it('удаляет добавленное совсем: файл можно импортировать заново; остальное не трогает', async () => {
    const { db, item, all } = await setup();
    importTransactions(db, [item({ importHash: 'old' })]);
    const { addedIds } = importTransactions(db, [item({ importHash: 'a' }), item({ importHash: 'b' })]);

    expect(undoImport(db, addedIds)).toBe(2);
    expect(all().map((t) => t.importHash)).toEqual(['old']);
    expect(importTransactions(db, [item({ importHash: 'a' })]).addedIds).toHaveLength(1);
  });

  it('теги отменяемой операции удаляются вместе с ней; операции без хэша импорта не удаляются', async () => {
    const { db, item, all, accountId, food } = await setup();
    const { addedIds } = importTransactions(db, [item({ importHash: 'a' })]);
    db.insert(tags).values({ id: 't', name: 'еда' }).run();
    db.insert(transactionTags)
      .values({ transactionId: addedIds[0] as string, tagId: 't' })
      .run();
    db.insert(transactions)
      .values({
        id: 'manual',
        type: 'expense',
        amount: 1,
        fromAccountId: accountId,
        categoryId: food,
        date: '2026-12-01',
      })
      .run();

    expect(undoImport(db, [...addedIds, 'manual'])).toBe(1);
    expect(all().map((t) => t.id)).toEqual(['manual']);
    expect(db.select().from(transactionTags).all()).toEqual([]);
  });

  it('пустой список ничего не делает', async () => {
    const { db } = await setup();
    expect(undoImport(db, [])).toBe(0);
  });
});
