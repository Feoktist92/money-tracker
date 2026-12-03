import { eq } from 'drizzle-orm';

import { categories, limitOverrides, transactions } from '@/shared/db/schema';
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { getCategoryBudget } from './categoryBudget';
import { getBudgetOverview } from './overview';

const SETTINGS = { monthStartDay: 1, nearThreshold: 0.9 };

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const food = ids.category['Продукты']!;
  const spend = (date: string, amount: number, categoryId = food) =>
    insertTestTransaction(db, {
      type: 'expense',
      amount,
      date,
      fromAccountId: ids.account['Основная']!,
      categoryId,
    });
  const configure = (patch: Partial<typeof categories.$inferInsert>) =>
    db.update(categories).set(patch).where(eq(categories.id, food)).run();
  return { db, ids, food, spend, configure };
}

describe('getCategoryBudget', () => {
  it('нет категории и категория дохода: null', async () => {
    const { db, ids } = await setup();
    expect(await getCategoryBudget(db, 'нет', '2026-10', SETTINGS)).toBeNull();
    expect(await getCategoryBudget(db, ids.category['Зарплата']!, '2026-10', SETTINGS)).toBeNull();
  });

  it('без переноса: один месяц, лимит и траты выбранного периода; траты других месяцев и категорий не мешают', async () => {
    const { db, food, ids, spend, configure } = await setup();
    await configure({ monthlyLimit: 1_800_000, carryMode: 'none' });
    spend('2026-10-05', 300_000);
    spend('2026-10-20', 100_000);
    spend('2026-09-10', 999_000);
    spend('2026-10-06', 50_000, ids.category['Кафе']!);
    const budget = await getCategoryBudget(db, food, '2026-10', SETTINGS);
    expect(budget).toMatchObject({
      period: '2026-10',
      override: null,
      hasLimit: true,
      state: 'normal',
      category: { id: food, name: 'Продукты', monthlyLimit: 1_800_000, carryMode: 'none', carryStart: null },
    });
    expect(budget!.months).toEqual([
      {
        period: '2026-10',
        hasLimit: true,
        limit: 1_800_000,
        carryIn: 0,
        available: 1_800_000,
        spent: 400_000,
        closing: 1_400_000,
      },
    ]);
  });

  it('«Остаток»: цепочка от первой траты, перерасход не переносится (пример из плана: лимит 5 000)', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 500_000, carryMode: 'surplus' });
    spend('2026-08-10', 440_000);
    spend('2026-09-10', 380_000);
    spend('2026-10-10', 80_000);
    const { months } = (await getCategoryBudget(db, food, '2026-10', SETTINGS))!;
    expect(months.map((m) => [m.period, m.carryIn, m.available, m.spent, m.closing])).toEqual([
      ['2026-08', 0, 500_000, 440_000, 60_000],
      ['2026-09', 60_000, 560_000, 380_000, 180_000],
      ['2026-10', 180_000, 680_000, 80_000, 600_000],
    ]);
  });

  it('«Остаток и долг»: перерасход уменьшает лимит следующего месяца', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 500_000, carryMode: 'surplus_debt', carryStart: '2026-09' });
    spend('2026-09-10', 620_000);
    const { months, state } = (await getCategoryBudget(db, food, '2026-10', SETTINGS))!;
    expect(months.map((m) => [m.period, m.carryIn, m.available, m.closing])).toEqual([
      ['2026-09', 0, 500_000, -120_000],
      ['2026-10', -120_000, 380_000, 380_000],
    ]);
    expect(state).toBe('normal');
  });

  it('переопределение лимита на выбранный месяц: override и лимит месяца; на другие месяцы не влияет', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 500_000, carryMode: 'none' });
    spend('2026-10-10', 750_000);
    db.insert(limitOverrides).values({ categoryId: food, period: '2026-10', amount: 800_000 }).run();
    const october = (await getCategoryBudget(db, food, '2026-10', SETTINGS))!;
    expect(october.override).toBe(800_000);
    expect(october.months.at(-1)).toMatchObject({ limit: 800_000, closing: 50_000 });
    expect(october.state).toBe('near');
    const september = (await getCategoryBudget(db, food, '2026-09', SETTINGS))!;
    expect(september.override).toBeNull();
    expect(september.months.at(-1)).toMatchObject({ limit: 500_000 });
  });

  it('без общего лимита: лимит есть только у месяца с переопределением', async () => {
    const { db, food, configure } = await setup();
    await configure({ monthlyLimit: null, carryMode: 'none' });
    expect(await getCategoryBudget(db, food, '2026-10', SETTINGS)).toMatchObject({ hasLimit: false, state: 'normal' });
    db.insert(limitOverrides).values({ categoryId: food, period: '2026-10', amount: 300_000 }).run();
    expect(await getCategoryBudget(db, food, '2026-10', SETTINGS)).toMatchObject({ hasLimit: true, override: 300_000 });
  });

  it('перерасход: состояние «over»', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 100_000, carryMode: 'none' });
    spend('2026-10-10', 150_000);
    expect(await getCategoryBudget(db, food, '2026-10', SETTINGS)).toMatchObject({ state: 'over' });
  });

  it('удалённые операции не считаются', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 100_000, carryMode: 'none' });
    const id = spend('2026-10-10', 150_000);
    db.update(transactions).set({ deletedAt: Date.now() }).where(eq(transactions.id, id)).run();
    expect((await getCategoryBudget(db, food, '2026-10', SETTINGS))!.months.at(-1)!.spent).toBe(0);
  });

  it('начало периода не с 1-го числа: траты 5 октября относятся к периоду, начатому в сентябре', async () => {
    const { db, food, spend, configure } = await setup();
    const settings = { monthStartDay: 10, nearThreshold: 0.9 };
    await configure({ monthlyLimit: 500_000, carryMode: 'none' });
    spend('2026-10-05', 100_000);
    spend('2026-10-15', 40_000);
    expect((await getCategoryBudget(db, food, '2026-09', settings))!.months.at(-1)!.spent).toBe(100_000);
    expect((await getCategoryBudget(db, food, '2026-10', settings))!.months.at(-1)!.spent).toBe(40_000);
  });

  it('согласован с главным экраном: те же лимит, перенос и остаток, что в обзоре', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: 500_000, carryMode: 'surplus' });
    spend('2026-09-10', 380_000);
    spend('2026-10-10', 80_000);
    const overview = await getBudgetOverview(db, '2026-10-15', SETTINGS);
    const row = overview.rows.find((r) => r.categoryId === food)!;
    const month = (await getCategoryBudget(db, food, '2026-10', SETTINGS))!.months.at(-1)!;
    expect(month).toMatchObject({
      limit: row.limit,
      carryIn: row.carryIn,
      available: row.available,
      spent: row.spent,
      closing: row.remaining,
    });
  });

  it('без общего лимита в режиме «Остаток и долг»: прошлые траты не копятся долгом, лимит месяца не съедается', async () => {
    const { db, food, spend, configure } = await setup();
    await configure({ monthlyLimit: null, carryMode: 'surplus_debt', carryStart: null });
    spend('2026-06-10', 300_000);
    spend('2026-09-10', 200_000);
    spend('2026-10-10', 100_000);
    db.insert(limitOverrides).values({ categoryId: food, period: '2026-10', amount: 500_000 }).run();
    const budget = (await getCategoryBudget(db, food, '2026-10', SETTINGS))!;
    expect(budget.months.at(-1)).toMatchObject({ hasLimit: true, carryIn: 0, available: 500_000, closing: 400_000 });
    // главный экран считает так же
    const row = (await getBudgetOverview(db, '2026-10-15', SETTINGS)).rows.find((r) => r.categoryId === food)!;
    expect(row).toMatchObject({ carryIn: 0, available: 500_000, remaining: 400_000 });
  });

  describe('согласован с главным экраном в сложных случаях', () => {
    const compare = async (settings: typeof SETTINGS, today: string, period: string) => {
      const { db, food, spend, configure } = await setup();
      await configure({ monthlyLimit: 500_000, carryMode: 'surplus_debt', carryStart: null });
      // перерасход в прошлом месяце, лимит месяца в середине цепочки, трата в текущем
      spend('2026-08-12', 440_000);
      spend('2026-09-12', 730_000);
      spend('2026-10-12', 80_000);
      db.insert(limitOverrides).values({ categoryId: food, period: '2026-09', amount: 600_000 }).run();
      const overview = await getBudgetOverview(db, today, settings);
      const row = overview.rows.find((r) => r.categoryId === food)!;
      const month = (await getCategoryBudget(db, food, period, settings))!.months.at(-1)!;
      expect(month).toMatchObject({
        limit: row.limit,
        carryIn: row.carryIn,
        available: row.available,
        spent: row.spent,
        closing: row.remaining,
      });
      return month;
    };

    it('«Остаток и долг», перерасход и лимит месяца в середине цепочки (начало месяца с 1-го)', async () => {
      const month = await compare(SETTINGS, '2026-10-15', '2026-10');
      // август: 5 000 − 4 400 = 600; сентябрь: лимит 6 000 + 600 − 7 300 = −700; октябрь: 5 000 − 700 − 800
      expect(month).toMatchObject({ carryIn: -70_000, available: 430_000, closing: 350_000 });
    });

    it('начало месяца с 10-го числа: те же правила и тот же результат на обоих экранах', async () => {
      await compare({ monthStartDay: 10, nearThreshold: 0.9 }, '2026-10-25', '2026-10');
    });
  });
});
