import { and, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';

import { categories, tags, transactionTags, transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { Kopecks } from '@/shared/lib/money';
import { type DateKey, periodOf, type PeriodKey, periodRange } from '@/shared/lib/period';

/** Вид операций в отчётах: переводы между своими счетами ни в какой отчёт не входят. */
export type ReportType = 'expense' | 'income';

/** Диапазон дат [start, endExclusive). */
export interface DateRange {
  start: DateKey;
  endExclusive: DateKey;
}

export interface Total {
  total: Kopecks;
  /** Сколько операций вошло в сумму. */
  count: number;
}

export interface PeriodTotals {
  period: PeriodKey;
  expense: Kopecks;
  income: Kopecks;
}

export interface CategoryTotal extends Total {
  /** null — операции без категории (повреждённые данные): итог по категориям всё равно сходится с общим. */
  categoryId: string | null;
  name: string;
  icon: string;
  color: string;
}

export interface TagTotal extends Total {
  /** null — операции без тегов. */
  tagId: string | null;
  /** null у «без тега»: название подписывает интерфейс. */
  name: string | null;
}

const inRange = (type: ReportType, range: DateRange) =>
  and(
    eq(transactions.type, type),
    isNull(transactions.deletedAt),
    gte(transactions.date, range.start),
    lt(transactions.date, range.endExclusive),
  );

/** Сумма и число операций вида за диапазон дат (удалённые не считаются). */
export async function getTotals(db: Db, type: ReportType, range: DateRange): Promise<Total> {
  const row = await db
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)`, count: sql<number>`count(*)` })
    .from(transactions)
    .where(inRange(type, range))
    .get();
  return { total: row?.total ?? 0, count: row?.count ?? 0 };
}

/**
 * Расходы и доходы по каждому периоду из списка, в том же порядке; периоды без операций — с нулями. Суммы по дням
 * берутся одним запросом и раскладываются по периодам через `periodOf` (период со стартом `startDay`).
 */
export async function getPeriodTotals(
  db: Db,
  periods: readonly PeriodKey[],
  startDay: number,
): Promise<PeriodTotals[]> {
  if (periods.length === 0) return [];
  const first = periodRange(periods[0]!, startDay).start;
  const last = periodRange(periods[periods.length - 1]!, startDay).endExclusive;
  const rows = await db
    .select({
      date: transactions.date,
      type: transactions.type,
      total: sql<number>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        gte(transactions.date, first),
        lt(transactions.date, last),
        // переводы в отчёты не входят
        sql`${transactions.type} in ('expense', 'income')`,
      ),
    )
    .groupBy(transactions.date, transactions.type);
  const byPeriod = new Map<PeriodKey, PeriodTotals>(
    periods.map((period) => [period, { period, expense: 0, income: 0 }]),
  );
  for (const row of rows) {
    const entry = byPeriod.get(periodOf(row.date, startDay));
    if (!entry) continue;
    if (row.type === 'expense') entry.expense += row.total;
    else if (row.type === 'income') entry.income += row.total;
  }
  return periods.map((period) => byPeriod.get(period)!);
}

/**
 * Суммы по категориям за диапазон, от большей к меньшей (при равных — по названию). Архивные категории входят: история
 * не теряется. Операции без категории — отдельной строкой, чтобы сумма по категориям равнялась общему итогу.
 */
export async function getCategoryTotals(db: Db, type: ReportType, range: DateRange): Promise<CategoryTotal[]> {
  const total = sql<number>`sum(${transactions.amount})`;
  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      name: categories.name,
      icon: categories.icon,
      color: categories.color,
      total,
      count: sql<number>`count(*)`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(inRange(type, range))
    .groupBy(transactions.categoryId)
    .orderBy(desc(total), categories.name);
  return rows.map((row) => ({
    categoryId: row.categoryId,
    name: row.name ?? 'Без категории',
    icon: row.icon ?? 'shapes',
    color: row.color ?? 'slate',
    total: row.total,
    count: row.count,
  }));
}

/**
 * Суммы по тегам за диапазон, от большей к меньшей, и строка «без тега» (`tagId: null`) для операций без тегов.
 * Операция с несколькими тегами входит в каждый из них: суммы тегов в сумме могут превышать общий итог.
 */
export async function getTagTotals(db: Db, type: ReportType, range: DateRange): Promise<TagTotal[]> {
  const total = sql<number>`sum(${transactions.amount})`;
  const rows = await db
    .select({ tagId: tags.id, name: tags.name, total, count: sql<number>`count(*)` })
    .from(transactions)
    .leftJoin(transactionTags, eq(transactionTags.transactionId, transactions.id))
    .leftJoin(tags, eq(transactionTags.tagId, tags.id))
    .where(inRange(type, range))
    .groupBy(tags.id)
    .orderBy(desc(total), tags.name);
  return rows.map((row) => ({ tagId: row.tagId, name: row.name, total: row.total, count: row.count }));
}
