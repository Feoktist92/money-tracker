import { eq } from 'drizzle-orm';

import { transactionTags } from '@/shared/db/schema';
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { listTransactions } from './history';
import { checkTagName, createTag, listTags, normalizeTagName, setTransactionTags, TAG_NAME_MAX } from './tags';
import { softDeleteTransaction, updateTransaction } from './transactions';

const RANGE = { start: '2026-10-01', endExclusive: '2026-11-01' };

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const expense = (date = '2026-10-05') =>
    insertTestTransaction(db, {
      type: 'expense',
      amount: 100,
      date,
      fromAccountId: ids.account['Основная']!,
      categoryId: ids.category['Продукты']!,
    });
  const same = {
    type: 'expense',
    fromAccountId: ids.account['Основная']!,
    categoryId: ids.category['Продукты']!,
  } as const;
  return { db, expense, same };
}

describe('normalizeTagName и checkTagName', () => {
  it('убирает ведущие «#» и пробелы, схлопывает внутренние пробелы', () => {
    expect(normalizeTagName('  ##еда  и   дом ')).toBe('еда и дом');
    expect(normalizeTagName('#')).toBe('');
  });

  it('пустое и слишком длинное название отклоняется, граница включительно', () => {
    expect(checkTagName('  # ')).toEqual({ ok: false, error: 'Введите название тега' });
    expect(checkTagName('я'.repeat(TAG_NAME_MAX + 1))).toEqual({
      ok: false,
      error: `Не длиннее ${TAG_NAME_MAX} символов`,
    });
    expect(checkTagName('я'.repeat(TAG_NAME_MAX))).toMatchObject({ ok: true });
  });
});

describe('createTag и listTags', () => {
  it('создаёт тег, список по алфавиту без учёта регистра', async () => {
    const { db } = await setup();
    await createTag(db, 'отпуск');
    await createTag(db, 'Еда');
    await createTag(db, 'дом');
    expect((await listTags(db)).map((t) => t.name)).toEqual(['дом', 'Еда', 'отпуск']);
  });

  it('повтор без учёта регистра и с «#» возвращает существующий тег, второго нет', async () => {
    const { db } = await setup();
    const first = await createTag(db, 'Еда');
    expect(await createTag(db, '#еда')).toEqual(first);
    expect(await createTag(db, ' ЕДА ')).toEqual(first);
    expect(await listTags(db)).toHaveLength(1);
  });

  it('одновременные вызовы с разным регистром создают один тег', async () => {
    const { db } = await setup();
    const [first, second] = await Promise.all([createTag(db, 'Еда'), createTag(db, 'еда')]);
    expect(second).toEqual(first);
    expect(await listTags(db)).toEqual([first]);
  });

  it('одновременные вызовы с одним названием не падают на UNIQUE', async () => {
    const { db } = await setup();
    const results = await Promise.all([createTag(db, 'дом'), createTag(db, 'дом'), createTag(db, '#дом')]);
    expect(new Set(results.map((tag) => tag.id)).size).toBe(1);
    expect(await listTags(db)).toHaveLength(1);
  });

  it('сбой одного вызова не ломает очередь: следующий создаётся', async () => {
    const { db } = await setup();
    await expect(createTag(db, '   ')).rejects.toThrow(RangeError);
    const [bad, good] = await Promise.allSettled([createTag(db, 'я'.repeat(31)), createTag(db, 'отпуск')]);
    expect(bad.status).toBe('rejected');
    expect(good).toMatchObject({ status: 'fulfilled', value: { name: 'отпуск' } });
  });

  it('некорректное название — RangeError', async () => {
    const { db } = await setup();
    await expect(createTag(db, '   ')).rejects.toThrow(RangeError);
    await expect(createTag(db, 'я'.repeat(TAG_NAME_MAX + 1))).rejects.toThrow(RangeError);
  });
});

describe('setTransactionTags и теги в истории', () => {
  it('операция получает теги, в строке истории они по алфавиту', async () => {
    const { db, expense } = await setup();
    const id = expense();
    const home = await createTag(db, 'дом');
    const food = await createTag(db, 'еда');
    await setTransactionTags(db, id, [food.id, home.id]);
    const [row] = await listTransactions(db, RANGE);
    expect(row!.tags).toEqual([home, food]);
  });

  it('заменяет набор: старые теги снимаются, повторы игнорируются, пустой набор очищает', async () => {
    const { db, expense } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    const b = await createTag(db, 'б');
    await setTransactionTags(db, id, [a.id]);
    await setTransactionTags(db, id, [b.id, b.id]);
    expect((await listTransactions(db, RANGE))[0]!.tags).toEqual([b]);
    await setTransactionTags(db, id, []);
    expect((await listTransactions(db, RANGE))[0]!.tags).toEqual([]);
  });

  it('теги не смешиваются между операциями; у операции без тегов — пустой список', async () => {
    const { db, expense } = await setup();
    const first = expense('2026-10-05');
    const second = expense('2026-10-06');
    const a = await createTag(db, 'а');
    await setTransactionTags(db, first, [a.id]);
    const rows = await listTransactions(db, RANGE);
    expect(rows.find((r) => r.id === first)!.tags).toEqual([a]);
    expect(rows.find((r) => r.id === second)!.tags).toEqual([]);
  });

  it('теги операций вне диапазона и удалённых операций не попадают в выборку', async () => {
    const { db, expense } = await setup();
    const inRange = expense('2026-10-05');
    const outside = expense('2026-09-05');
    const deleted = expense('2026-10-06');
    const a = await createTag(db, 'а');
    for (const id of [inRange, outside, deleted]) await setTransactionTags(db, id, [a.id]);
    await softDeleteTransaction(db, deleted);
    const rows = await listTransactions(db, RANGE);
    expect(rows.map((r) => r.id)).toEqual([inRange]);
    expect(rows[0]!.tags).toEqual([a]);
  });

  it('неизвестный тег — ошибка внешнего ключа, прежний набор остаётся', async () => {
    const { db, expense } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    await setTransactionTags(db, id, [a.id]);
    await expect(setTransactionTags(db, id, ['нет-такого'])).rejects.toThrow();
    expect((await listTransactions(db, RANGE))[0]!.tags).toEqual([a]);
  });
});

describe('updateTransaction с тегами', () => {
  it('правка и теги — одной записью: теги заменяются вместе с суммой', async () => {
    const { db, expense, same } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    const b = await createTag(db, 'б');
    await setTransactionTags(db, id, [a.id]);
    expect(await updateTransaction(db, id, { ...same, amount: 250 }, [b.id])).toBe(true);
    const [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({ amount: 250, tags: [b] });
  });

  it('сбой тегов откатывает и правку: частичной записи нет', async () => {
    const { db, expense, same } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    await setTransactionTags(db, id, [a.id]);
    await expect(updateTransaction(db, id, { ...same, amount: 250 }, ['нет-такого-тега'])).rejects.toThrow();
    const [row] = await listTransactions(db, RANGE);
    expect(row).toMatchObject({ amount: 100, tags: [a] });
  });

  it('набор тегов не передан — теги не трогаются', async () => {
    const { db, expense, same } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    await setTransactionTags(db, id, [a.id]);
    await updateTransaction(db, id, { ...same, amount: 250 });
    expect((await listTransactions(db, RANGE))[0]!.tags).toEqual([a]);
  });

  it('тот же набор (в другом порядке) не пересоздаёт связи: created_at сохраняется', async () => {
    const { db, expense, same } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    const b = await createTag(db, 'б');
    await setTransactionTags(db, id, [a.id, b.id]);
    await db.update(transactionTags).set({ createdAt: 1 }).where(eq(transactionTags.transactionId, id));
    await updateTransaction(db, id, { ...same, amount: 250 }, [b.id, a.id]);
    const links = await db.select().from(transactionTags).where(eq(transactionTags.transactionId, id));
    expect(links).toHaveLength(2);
    expect(links.every((link) => link.createdAt === 1)).toBe(true);
  });

  it('операции нет или она другого вида: false, теги чужой операции не трогаются', async () => {
    const { db, expense, same } = await setup();
    const id = expense();
    const a = await createTag(db, 'а');
    await setTransactionTags(db, id, [a.id]);
    expect(await updateTransaction(db, 'нет', { ...same, amount: 250 }, [])).toBe(false);
    expect(
      await updateTransaction(
        db,
        id,
        { type: 'income', amount: 250, toAccountId: same.fromAccountId, categoryId: same.categoryId },
        [],
      ),
    ).toBe(false);
    expect((await listTransactions(db, RANGE))[0]!.tags).toEqual([a]);
  });
});
