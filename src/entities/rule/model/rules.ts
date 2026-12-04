import { and, asc, eq, min } from 'drizzle-orm';

import { rules } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { ImportRule } from '@/shared/lib/bankStatement';
import { newId } from '@/shared/lib/id';

export interface StoredRule extends ImportRule {
  id: string;
}

/** Правила в порядке применения: первое подошедшее. */
export function listRules(db: Db): StoredRule[] {
  return db
    .select({
      id: rules.id,
      pattern: rules.pattern,
      matchField: rules.matchField,
      action: rules.action,
      categoryId: rules.categoryId,
    })
    .from(rules)
    .orderBy(asc(rules.sortOrder), asc(rules.createdAt))
    .all();
}

/**
 * Создаёт правило или заменяет прежнее с тем же шаблоном по тому же полю; возвращает id. Новое правило встаёт первым:
 * то, что пользователь задал только что, важнее старого.
 */
export function saveRule(db: Db, rule: ImportRule): string {
  const pattern = rule.pattern.trim().toLowerCase();
  if (pattern === '') throw new RangeError('У правила пустой шаблон');
  const values = {
    pattern,
    matchField: rule.matchField,
    action: rule.action,
    categoryId: rule.action === 'skip' ? null : rule.categoryId,
  };
  return db.transaction((tx) => {
    const same = tx
      .select({ id: rules.id })
      .from(rules)
      .where(and(eq(rules.pattern, pattern), eq(rules.matchField, rule.matchField)))
      .get();
    if (same) {
      tx.update(rules).set(values).where(eq(rules.id, same.id)).run();
      return same.id;
    }
    const first = tx
      .select({ value: min(rules.sortOrder) })
      .from(rules)
      .get();
    const id = newId();
    tx.insert(rules)
      .values({ id, ...values, sortOrder: (first?.value ?? 1) - 1 })
      .run();
    return id;
  });
}

export function deleteRule(db: Db, id: string): void {
  db.delete(rules).where(eq(rules.id, id)).run();
}
