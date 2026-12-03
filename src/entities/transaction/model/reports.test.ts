import { eq } from 'drizzle-orm';

import { categories } from '@/shared/db/schema';
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { getCategoryTotals, getPeriodTotals, getTagTotals, getTotals } from './reports';
import { createTag, setTransactionTags } from './tags';
import { softDeleteTransaction } from './transactions';

const OCT = { start: '2026-10-01', endExclusive: '2026-11-01' };

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const expense = (date: string, amount: number, category = 'Продукты', account = 'Основная') =>
    insertTestTransaction(db, {
      type: 'expense',
      amount,
      date,
      fromAccountId: ids.account[account]!,
      categoryId: ids.category[category]!,
    });
  const income = (date: string, amount: number, category = 'Зарплата') =>
    insertTestTransaction(db, {
      type: 'income',
      amount,
      date,
      toAccountId: ids.account['Основная']!,
      categoryId: ids.category[category]!,
    });
  const transfer = (date: string, amount: number) =>
    insertTestTransaction(db, {
      type: 'transfer',
      amount,
      date,
      fromAccountId: ids.account['Основная']!,
      toAccountId: ids.account['Накопления']!,
    });
  return { db, ids, expense, income, transfer };
}

describe('getTotals', () => {
  it('сумма и число операций вида за диапазон; другой вид, переводы и вне диапазона не считаются', async () => {
    const { db, expense, income, transfer } = await setup();
    expense('2026-10-01', 100);
    expense('2026-10-31', 250);
    expense('2026-09-30', 999);
    expense('2026-11-01', 999);
    income('2026-10-05', 5000);
    transfer('2026-10-06', 777);
    expect(await getTotals(db, 'expense', OCT)).toEqual({ total: 350, count: 2 });
    expect(await getTotals(db, 'income', OCT)).toEqual({ total: 5000, count: 1 });
  });

  it('пустой диапазон — нули', async () => {
    const { db } = await setup();
    expect(await getTotals(db, 'expense', OCT)).toEqual({ total: 0, count: 0 });
  });

  it('удалённые операции не считаются', async () => {
    const { db, expense } = await setup();
    expense('2026-10-05', 100);
    await softDeleteTransaction(db, expense('2026-10-06', 400));
    expect(await getTotals(db, 'expense', OCT)).toEqual({ total: 100, count: 1 });
  });
});

describe('getPeriodTotals', () => {
  it('суммы по периодам в порядке списка, пустые периоды — нули, переводы не входят', async () => {
    const { db, expense, income, transfer } = await setup();
    expense('2026-08-10', 100);
    expense('2026-10-01', 200);
    expense('2026-10-31', 50);
    income('2026-10-15', 5000);
    transfer('2026-10-20', 999);
    expect(await getPeriodTotals(db, ['2026-08', '2026-09', '2026-10'], 1)).toEqual([
      { period: '2026-08', expense: 100, income: 0 },
      { period: '2026-09', expense: 0, income: 0 },
      { period: '2026-10', expense: 250, income: 5000 },
    ]);
  });

  it('начало периода с 10-го: операции раскладываются по периодам, начатым 10-го', async () => {
    const { db, expense } = await setup();
    expense('2026-10-09', 100); // период 2026-09 (10 сен – 9 окт)
    expense('2026-10-10', 200); // период 2026-10 (10 окт – 9 ноя)
    expense('2026-11-09', 300); // период 2026-10
    expense('2026-11-10', 400); // период 2026-11
    expect(await getPeriodTotals(db, ['2026-09', '2026-10', '2026-11'], 10)).toEqual([
      { period: '2026-09', expense: 100, income: 0 },
      { period: '2026-10', expense: 500, income: 0 },
      { period: '2026-11', expense: 400, income: 0 },
    ]);
  });

  it('удалённые не считаются; пустой список периодов — пустой результат', async () => {
    const { db, expense } = await setup();
    await softDeleteTransaction(db, expense('2026-10-05', 100));
    expect(await getPeriodTotals(db, ['2026-10'], 1)).toEqual([{ period: '2026-10', expense: 0, income: 0 }]);
    expect(await getPeriodTotals(db, [], 1)).toEqual([]);
  });

  it('граница года: декабрь и январь', async () => {
    const { db, expense } = await setup();
    expense('2025-12-31', 100);
    expense('2026-01-01', 200);
    expect(await getPeriodTotals(db, ['2025-12', '2026-01'], 1)).toEqual([
      { period: '2025-12', expense: 100, income: 0 },
      { period: '2026-01', expense: 200, income: 0 },
    ]);
  });
});

describe('getCategoryTotals', () => {
  it('по категориям, от большей суммы к меньшей, с числом операций, значком и цветом', async () => {
    const { db, expense } = await setup();
    expense('2026-10-01', 100, 'Продукты');
    expense('2026-10-02', 300, 'Продукты');
    expense('2026-10-03', 900, 'Кафе');
    expense('2026-10-04', 50, 'Транспорт');
    const totals = await getCategoryTotals(db, 'expense', OCT);
    expect(totals.map((t) => [t.name, t.total, t.count])).toEqual([
      ['Кафе', 900, 1],
      ['Продукты', 400, 2],
      ['Транспорт', 50, 1],
    ]);
    expect(totals[0]).toMatchObject({ icon: 'coffee', color: 'violet' });
  });

  it('при равных суммах — по названию; доходы — свои категории', async () => {
    const { db, expense, income } = await setup();
    expense('2026-10-01', 100, 'Продукты');
    expense('2026-10-02', 100, 'Кафе');
    income('2026-10-03', 5000, 'Зарплата');
    expect((await getCategoryTotals(db, 'expense', OCT)).map((t) => t.name)).toEqual(['Кафе', 'Продукты']);
    expect((await getCategoryTotals(db, 'income', OCT)).map((t) => [t.name, t.total])).toEqual([['Зарплата', 5000]]);
  });

  it('архивная категория входит: история не теряется', async () => {
    const { db, ids, expense } = await setup();
    expense('2026-10-01', 100, 'Кафе');
    await db.update(categories).set({ archived: true }).where(eq(categories.id, ids.category['Кафе']!));
    expect((await getCategoryTotals(db, 'expense', OCT)).map((t) => t.name)).toEqual(['Кафе']);
  });

  it('операция без категории — отдельная строка, итог сходится с общим', async () => {
    const { db, ids, expense } = await setup();
    expense('2026-10-01', 100, 'Продукты');
    insertTestTransaction(db, {
      type: 'expense',
      amount: 40,
      date: '2026-10-02',
      fromAccountId: ids.account['Основная']!,
    });
    const totals = await getCategoryTotals(db, 'expense', OCT);
    expect(totals.find((t) => t.categoryId === null)).toMatchObject({ name: 'Без категории', total: 40, count: 1 });
    expect(totals.reduce((sum, t) => sum + t.total, 0)).toBe((await getTotals(db, 'expense', OCT)).total);
  });

  it('удалённые операции и другой диапазон не считаются', async () => {
    const { db, expense } = await setup();
    expense('2026-09-30', 999);
    await softDeleteTransaction(db, expense('2026-10-05', 500));
    expect(await getCategoryTotals(db, 'expense', OCT)).toEqual([]);
  });
});

describe('getTagTotals', () => {
  it('суммы по тегам и «без тега»; операция с двумя тегами входит в оба', async () => {
    const { db, expense } = await setup();
    const food = await createTag(db, 'еда');
    const home = await createTag(db, 'дом');
    const both = expense('2026-10-01', 300);
    const onlyFood = expense('2026-10-02', 200);
    expense('2026-10-03', 50); // без тегов
    await setTransactionTags(db, both, [food.id, home.id]);
    await setTransactionTags(db, onlyFood, [food.id]);
    const totals = await getTagTotals(db, 'expense', OCT);
    expect(totals.map((t) => [t.name, t.total, t.count])).toEqual([
      ['еда', 500, 2],
      ['дом', 300, 1],
      [null, 50, 1],
    ]);
    expect(totals.at(-1)).toMatchObject({ tagId: null });
  });

  it('без единого тега — только строка «без тега» с полным итогом', async () => {
    const { db, expense } = await setup();
    expense('2026-10-01', 100);
    expense('2026-10-02', 150);
    expect(await getTagTotals(db, 'expense', OCT)).toEqual([{ tagId: null, name: null, total: 250, count: 2 }]);
  });

  it('другой вид, переводы, удалённые и вне диапазона не считаются', async () => {
    const { db, expense, income, transfer } = await setup();
    const tag = await createTag(db, 'еда');
    const inIncome = income('2026-10-02', 5000);
    const deleted = expense('2026-10-03', 400);
    const outside = expense('2026-09-03', 400);
    const move = transfer('2026-10-04', 700);
    await setTransactionTags(db, inIncome, [tag.id]);
    await setTransactionTags(db, deleted, [tag.id]);
    await setTransactionTags(db, outside, [tag.id]);
    await setTransactionTags(db, move, [tag.id]);
    await softDeleteTransaction(db, deleted);
    expect(await getTagTotals(db, 'expense', OCT)).toEqual([]);
    expect(await getTagTotals(db, 'income', OCT)).toEqual([{ tagId: tag.id, name: 'еда', total: 5000, count: 1 }]);
  });

  it('при равных суммах — по названию тега', async () => {
    const { db, expense } = await setup();
    const b = await createTag(db, 'б');
    const a = await createTag(db, 'а');
    const id = expense('2026-10-01', 100);
    const id2 = expense('2026-10-02', 100);
    await setTransactionTags(db, id, [b.id]);
    await setTransactionTags(db, id2, [a.id]);
    expect((await getTagTotals(db, 'expense', OCT)).map((t) => t.name)).toEqual(['а', 'б']);
  });
});
