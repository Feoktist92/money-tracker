import { createTestDb, seededIds } from '@/shared/db/testing';

import { deleteRule, listRules, saveRule } from './rules';

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  return { db, food: ids.category['Продукты'] as string, cafe: ids.category['Кафе'] as string };
}

describe('правила импорта', () => {
  it('новое правило встаёт перед прежними: оно важнее', async () => {
    const { db, food, cafe } = await setup();
    saveRule(db, { pattern: 'a', matchField: 'merchant', action: 'categorize', categoryId: food });
    saveRule(db, { pattern: 'b', matchField: 'merchant', action: 'categorize', categoryId: cafe });
    expect(listRules(db).map((r) => r.pattern)).toEqual(['b', 'a']);
  });

  it('тот же шаблон по тому же полю заменяет прежнее правило, а не плодит дубль', async () => {
    const { db, food, cafe } = await setup();
    const first = saveRule(db, { pattern: 'PELIKAN', matchField: 'merchant', action: 'categorize', categoryId: food });
    const second = saveRule(db, {
      pattern: ' pelikan ',
      matchField: 'merchant',
      action: 'categorize',
      categoryId: cafe,
    });
    expect(second).toBe(first);
    expect(listRules(db)).toEqual([expect.objectContaining({ id: first, pattern: 'pelikan', categoryId: cafe })]);
  });

  it('тот же шаблон по другому полю — отдельное правило', async () => {
    const { db } = await setup();
    saveRule(db, { pattern: 'x', matchField: 'merchant', action: 'skip', categoryId: null });
    saveRule(db, { pattern: 'x', matchField: 'description', action: 'skip', categoryId: null });
    expect(listRules(db)).toHaveLength(2);
  });

  it('пропуск не хранит категорию; пустой шаблон отклоняется', async () => {
    const { db, food } = await setup();
    saveRule(db, { pattern: 'x', matchField: 'merchant', action: 'skip', categoryId: food });
    expect(listRules(db)[0]?.categoryId).toBeNull();
    expect(() => saveRule(db, { pattern: '  ', matchField: 'merchant', action: 'skip', categoryId: null })).toThrow(
      RangeError,
    );
  });

  it('удаление убирает только названное правило', async () => {
    const { db } = await setup();
    const id = saveRule(db, { pattern: 'a', matchField: 'merchant', action: 'skip', categoryId: null });
    saveRule(db, { pattern: 'b', matchField: 'merchant', action: 'skip', categoryId: null });
    deleteRule(db, id);
    expect(listRules(db).map((r) => r.pattern)).toEqual(['b']);
  });
});
