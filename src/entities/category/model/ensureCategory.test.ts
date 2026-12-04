import { createTestDb, seededIds } from '@/shared/db/testing';

import { listCategories } from './categories';
import { createCategory, getCategory, setCategoryArchived } from './categoryEdits';
import { ensureCategory } from './ensureCategory';

const wanted = { name: 'Без категории', kind: 'expense', icon: 'shapes', color: 'slate' } as const;

async function setup() {
  const db = createTestDb();
  await seededIds(db);
  return db;
}

describe('ensureCategory', () => {
  it('нет такой — создаёт без лимита в конце списка своего вида', async () => {
    const db = await setup();
    const id = await ensureCategory(db, wanted);
    expect((await listCategories(db, 'expense')).at(-1)).toMatchObject({ ...wanted, id, monthlyLimit: null });
  });

  it('есть активная с тем же названием (регистр не важен) — возвращает её, ничего не создавая', async () => {
    const db = await setup();
    const first = await ensureCategory(db, wanted);
    await expect(ensureCategory(db, { ...wanted, name: 'без КАТЕГОРИИ ' })).resolves.toBe(first);
    expect(await listCategories(db, 'expense')).toHaveLength(9);
  });

  it('одноимённая другого вида не подходит', async () => {
    const db = await setup();
    const income = await createCategory(db, { ...wanted, kind: 'income', monthlyLimit: null });
    await expect(ensureCategory(db, wanted)).resolves.not.toBe(income);
  });

  it('одноимённая в архиве возвращается из архива', async () => {
    const db = await setup();
    const id = await ensureCategory(db, wanted);
    await setCategoryArchived(db, id, true);
    await expect(ensureCategory(db, wanted)).resolves.toBe(id);
    expect((await getCategory(db, id))?.archived).toBe(false);
  });
});
