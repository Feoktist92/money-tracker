import { eq } from 'drizzle-orm';

import { limitOverrides } from '@/shared/db/schema';
import { createTestDb, seededIds } from '@/shared/db/testing';

import { listCategories } from './categories';
import {
  createCategory,
  getCategory,
  listArchivedCategories,
  reorderCategories,
  setCategoryArchived,
  setLimitOverride,
  updateCategory,
  updateCategoryCarry,
} from './categoryEdits';

const expense = { name: 'Спорт', kind: 'expense', icon: 'dumbbell', color: 'blue', monthlyLimit: 300000 } as const;

describe('createCategory', () => {
  it('расход создаётся в конце расходов, лимит и цвет сохраняются', async () => {
    const db = createTestDb();
    await seededIds(db);
    const id = await createCategory(db, { ...expense, name: ' Спорт ' });
    const list = await listCategories(db, 'expense');
    expect(list.at(-1)).toMatchObject({ id, name: 'Спорт', color: 'blue', monthlyLimit: 300000, icon: 'dumbbell' });
    expect(list).toHaveLength(9);
  });

  it('доход создаётся среди доходов и без лимита, даже если лимит передали', async () => {
    const db = createTestDb();
    await seededIds(db);
    const id = await createCategory(db, { ...expense, kind: 'income', name: 'Подарки', monthlyLimit: 100 });
    expect((await getCategory(db, id))!.monthlyLimit).toBeNull();
    expect((await listCategories(db, 'income')).map((c) => c.name)).toEqual(['Зарплата', 'Подработка', 'Подарки']);
  });

  it('порядок считается отдельно для каждого вида', async () => {
    const db = createTestDb();
    await seededIds(db);
    const income = await createCategory(db, { ...expense, kind: 'income', name: 'Кэшбэк', monthlyLimit: null });
    expect((await getCategory(db, income))!.sortOrder).toBe(2);
  });
});

describe('updateCategory', () => {
  it('меняет название, значок, цвет и лимит; лимит можно убрать', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await updateCategory(db, category['Кафе']!, { name: ' Кафе и бары ', color: 'magenta', icon: 'utensils' });
    await updateCategory(db, category['Кафе']!, { monthlyLimit: null });
    expect(await getCategory(db, category['Кафе']!)).toMatchObject({
      name: 'Кафе и бары',
      color: 'magenta',
      icon: 'utensils',
      monthlyLimit: null,
      kind: 'expense',
    });
  });
});

describe('архив', () => {
  it('архивная категория пропадает из мозаики и попадает в архив своего вида', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Кафе']!, true);
    expect((await listCategories(db, 'expense')).map((c) => c.name)).not.toContain('Кафе');
    expect((await listArchivedCategories(db, 'expense')).map((c) => c.name)).toEqual(['Кафе']);
    expect(await listArchivedCategories(db, 'income')).toEqual([]);
  });

  it('возврат ставит категорию в конец своего вида', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Продукты']!, true);
    await setCategoryArchived(db, category['Продукты']!, false);
    expect((await listCategories(db, 'expense')).at(-1)!.name).toBe('Продукты');
  });

  it('возврат несуществующей категории ничего не ломает: null', async () => {
    const db = createTestDb();
    await expect(setCategoryArchived(db, 'нет', false)).resolves.toBeNull();
  });
});

describe('возврат из архива при занятом названии', () => {
  it('названия нет среди активных: возвращается под прежним, результат — это название', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Кафе']!, true);
    expect(await setCategoryArchived(db, category['Кафе']!, false)).toEqual({ name: 'Кафе' });
    expect((await getCategory(db, category['Кафе']!))!).toMatchObject({ name: 'Кафе', archived: false });
  });

  it('есть активная категория с тем же названием: возврат как «Кафе (2)», затем «(3)»', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Кафе']!, true);
    await createCategory(db, { ...expense, name: 'Кафе' });
    expect(await setCategoryArchived(db, category['Кафе']!, false)).toEqual({ name: 'Кафе (2)' });
    expect((await getCategory(db, category['Кафе']!))!.name).toBe('Кафе (2)');

    const third = await createCategory(db, { ...expense, name: 'Кафе' });
    await setCategoryArchived(db, third, true);
    expect(await setCategoryArchived(db, third, false)).toEqual({ name: 'Кафе (3)' });
  });

  it('сравнение без учёта регистра', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Кафе']!, true);
    await createCategory(db, { ...expense, name: 'КАФЕ' });
    expect(await setCategoryArchived(db, category['Кафе']!, false)).toEqual({ name: 'Кафе (2)' });
  });

  it('занято только в другом виде: название не меняется', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await setCategoryArchived(db, category['Кафе']!, true);
    await createCategory(db, { ...expense, kind: 'income', name: 'Кафе', monthlyLimit: null });
    expect(await setCategoryArchived(db, category['Кафе']!, false)).toEqual({ name: 'Кафе' });
  });

  it('архивная категория с тем же названием не мешает', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    const twin = await createCategory(db, { ...expense, name: 'Кафе' });
    await setCategoryArchived(db, twin, true);
    await setCategoryArchived(db, category['Кафе']!, true);
    expect(await setCategoryArchived(db, category['Кафе']!, false)).toEqual({ name: 'Кафе' });
  });

  it('архивация возвращает название категории', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    expect(await setCategoryArchived(db, category['Кафе']!, true)).toEqual({ name: 'Кафе' });
  });
});

describe('reorderCategories', () => {
  it('порядок плиток меняется целиком', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    const list = await listCategories(db, 'expense');
    const reversed = list.map((c) => c.id).reverse();
    await reorderCategories(db, reversed);
    expect((await listCategories(db, 'expense')).map((c) => c.id)).toEqual(reversed);
    expect((await listCategories(db, 'expense'))[0]!.id).toBe(category['Подписки']);
  });

  it('getCategory: несуществующий id — null', async () => {
    expect(await getCategory(createTestDb(), 'нет')).toBeNull();
  });
});

describe('setLimitOverride', () => {
  const overrides = (db: ReturnType<typeof createTestDb>, categoryId: string) =>
    db.select().from(limitOverrides).where(eq(limitOverrides.categoryId, categoryId)).all();

  it('задаёт лимит на период, повторный вызов заменяет сумму, а не добавляет строку', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    await setLimitOverride(db, food, '2026-10', 800_000);
    await setLimitOverride(db, food, '2026-10', 900_000);
    await setLimitOverride(db, food, '2026-11', 100_000);
    expect(
      overrides(db, food)
        .map((row) => [row.period, row.amount])
        .sort(),
    ).toEqual([
      ['2026-10', 900_000],
      ['2026-11', 100_000],
    ]);
  });

  it('null снимает переопределение только этого периода и этой категории', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    const cafe = ids.category['Кафе']!;
    await setLimitOverride(db, food, '2026-10', 800_000);
    await setLimitOverride(db, food, '2026-11', 700_000);
    await setLimitOverride(db, cafe, '2026-10', 600_000);
    await setLimitOverride(db, food, '2026-10', null);
    expect(overrides(db, food).map((row) => row.period)).toEqual(['2026-11']);
    expect(overrides(db, cafe)).toHaveLength(1);
    await expect(setLimitOverride(db, food, '2026-12', null)).resolves.toBeUndefined();
  });

  it.each([0, -5, 1.5, Number.NaN, 100_000_000_000])('сумма %p отклоняется, строка не создаётся', async (amount) => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    await expect(setLimitOverride(db, food, '2026-10', amount)).rejects.toThrow(RangeError);
    expect(overrides(db, food)).toHaveLength(0);
  });

  it.each(['2026-13', '2026-10-05', 'октябрь', ''])('период «%s» отклоняется', async (period) => {
    const db = createTestDb();
    const ids = await seededIds(db);
    await expect(setLimitOverride(db, ids.category['Продукты']!, period, 100)).rejects.toThrow(RangeError);
    await expect(setLimitOverride(db, ids.category['Продукты']!, period, null)).rejects.toThrow(RangeError);
  });

  it('неизвестная категория — ошибка внешнего ключа, ничего не записывается', async () => {
    const db = createTestDb();
    await seededIds(db);
    await expect(setLimitOverride(db, 'нет-такой', '2026-10', 100)).rejects.toThrow();
  });
});

describe('updateCategoryCarry', () => {
  it('режим и начало переноса сохраняются', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    await updateCategoryCarry(db, food, { carryMode: 'surplus_debt', carryStart: '2026-09' });
    expect(await getCategory(db, food)).toMatchObject({ carryMode: 'surplus_debt', carryStart: '2026-09' });
    await updateCategoryCarry(db, food, { carryMode: 'surplus', carryStart: null });
    expect(await getCategory(db, food)).toMatchObject({ carryMode: 'surplus', carryStart: null });
  });

  it('«Не переносить» сбрасывает начало переноса', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    await updateCategoryCarry(db, food, { carryMode: 'surplus', carryStart: '2026-09' });
    await updateCategoryCarry(db, food, { carryMode: 'none', carryStart: '2026-09' });
    expect(await getCategory(db, food)).toMatchObject({ carryMode: 'none', carryStart: null });
  });

  it('кривое начало переноса — RangeError, прежние значения остаются', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    const food = ids.category['Продукты']!;
    await updateCategoryCarry(db, food, { carryMode: 'surplus', carryStart: '2026-09' });
    await expect(updateCategoryCarry(db, food, { carryMode: 'surplus_debt', carryStart: '2026-13' })).rejects.toThrow(
      RangeError,
    );
    expect(await getCategory(db, food)).toMatchObject({ carryMode: 'surplus', carryStart: '2026-09' });
  });

  it('другие категории не затрагиваются', async () => {
    const db = createTestDb();
    const ids = await seededIds(db);
    await updateCategoryCarry(db, ids.category['Продукты']!, { carryMode: 'surplus', carryStart: null });
    expect(await getCategory(db, ids.category['Кафе']!)).toMatchObject({ carryMode: 'none' });
  });
});
