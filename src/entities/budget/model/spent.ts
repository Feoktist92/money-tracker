import { and, eq, isNull, lt, sql } from 'drizzle-orm';

import { limitOverrides, transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { Kopecks } from '@/shared/lib/money';
import type { DateKey, PeriodKey } from '@/shared/lib/period';

import { periodOfSql } from './period-sql';

/**
 * Траты расходов по категориям и периодам за всё время до `endExclusive` (мягко удалённые не считаются). Период даты —
 * тот же, что `periodOf()`, при начале месяца `startDay`. `categoryId` ограничивает выборку одной категорией.
 */
export async function loadSpentByPeriod(
  db: Db,
  startDay: number,
  endExclusive: DateKey,
  categoryId?: string,
): Promise<Map<string, Record<PeriodKey, Kopecks>>> {
  const periodOfDate = periodOfSql(transactions.date, startDay);
  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      period: periodOfDate,
      total: sql<number>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, 'expense'),
        isNull(transactions.deletedAt),
        lt(transactions.date, endExclusive),
        categoryId === undefined ? undefined : eq(transactions.categoryId, categoryId),
      ),
    )
    .groupBy(transactions.categoryId, periodOfDate);
  const byCategory = new Map<string, Record<PeriodKey, Kopecks>>();
  for (const row of rows) {
    if (!row.categoryId) continue;
    const map = byCategory.get(row.categoryId) ?? {};
    map[row.period] = row.total;
    byCategory.set(row.categoryId, map);
  }
  return byCategory;
}

/** Переопределения лимита по категориям и периодам (`limit_overrides`); `categoryId` ограничивает выборку одной категорией. */
export async function loadOverrides(db: Db, categoryId?: string): Promise<Map<string, Record<PeriodKey, Kopecks>>> {
  const rows = await db
    .select()
    .from(limitOverrides)
    .where(categoryId === undefined ? undefined : eq(limitOverrides.categoryId, categoryId));
  const byCategory = new Map<string, Record<PeriodKey, Kopecks>>();
  for (const row of rows) {
    const map = byCategory.get(row.categoryId) ?? {};
    map[row.period] = row.amount;
    byCategory.set(row.categoryId, map);
  }
  return byCategory;
}
