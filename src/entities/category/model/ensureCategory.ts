import { eq } from 'drizzle-orm';

import { categories } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { sameName } from '@/shared/lib/unique-name';

import { type CategoryInput, createCategory, setCategoryArchived } from './categoryEdits';

/**
 * Категория с этим названием и видом: активная, иначе возвращённая из архива, иначе новая (без лимита). Для категорий,
 * которые приложение заводит само: повторный вызов ничего не плодит.
 */
export async function ensureCategory(db: Db, input: Omit<CategoryInput, 'monthlyLimit'>): Promise<string> {
  const rows = await db.select().from(categories).where(eq(categories.kind, input.kind));
  const same = rows.filter((c) => sameName(c.name, input.name));
  const active = same.find((c) => !c.archived);
  if (active) return active.id;
  const archived = same[0];
  if (archived) {
    await setCategoryArchived(db, archived.id, false);
    return archived.id;
  }
  return createCategory(db, { ...input, monthlyLimit: null });
}
