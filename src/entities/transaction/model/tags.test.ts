import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { listTransactions } from './history';
import { checkTagName, createTag, listTags, normalizeTagName, setTransactionTags, TAG_NAME_MAX } from './tags';
import { softDeleteTransaction } from './transactions';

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
  return { db, expense };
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
