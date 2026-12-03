import { and, desc, eq, gte, isNull, lt } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { accounts, categories, tags, transactionTags, transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { Kopecks } from '@/shared/lib/money';
import type { DateKey } from '@/shared/lib/period';

import type { Tag } from './tags';

/** Счёт или категория в строке истории: хватает для показа (имя, значок, цвет), в том числе у архивных. */
export interface HistoryParty {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface HistoryRow {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: Kopecks;
  toAmount: Kopecks | null;
  date: DateKey;
  note: string | null;
  /** Откуда списано (расход, перевод). */
  fromAccount: HistoryParty | null;
  /** Куда зачислено (доход, перевод). */
  toAccount: HistoryParty | null;
  /** Категория расхода или дохода; у перевода нет. */
  category: HistoryParty | null;
  /** Теги операции по алфавиту; пусто, если их нет. */
  tags: Tag[];
}

export interface DaySection {
  date: DateKey;
  /** Доходы минус расходы за день; переводы не считаются. null — в этот день только переводы. */
  total: Kopecks | null;
  rows: HistoryRow[];
}

export interface PeriodSummary {
  expense: Kopecks;
  income: Kopecks;
}

const fromAccount = alias(accounts, 'from_account');
const toAccount = alias(accounts, 'to_account');

const party = (
  id: string | null,
  name: string | null,
  icon: string | null,
  color: string | null,
): HistoryParty | null => (id && name !== null && icon !== null && color !== null ? { id, name, icon, color } : null);

/**
 * Операции за [start, endExclusive) без удалённых: от новых к старым (дата, затем время записи). Счета и категории
 * подтягиваются одним запросом, архивные тоже: история не теряет названия.
 */
export async function listTransactions(
  db: Db,
  range: { start: DateKey; endExclusive: DateKey },
): Promise<HistoryRow[]> {
  const rows = await db
    .select({
      id: transactions.id,
      type: transactions.type,
      amount: transactions.amount,
      toAmount: transactions.toAmount,
      date: transactions.date,
      note: transactions.note,
      fromId: fromAccount.id,
      fromName: fromAccount.name,
      fromIcon: fromAccount.icon,
      fromColor: fromAccount.color,
      toId: toAccount.id,
      toName: toAccount.name,
      toIcon: toAccount.icon,
      toColor: toAccount.color,
      categoryId: categories.id,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
    })
    .from(transactions)
    .leftJoin(fromAccount, eq(transactions.fromAccountId, fromAccount.id))
    .leftJoin(toAccount, eq(transactions.toAccountId, toAccount.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        isNull(transactions.deletedAt),
        gte(transactions.date, range.start),
        lt(transactions.date, range.endExclusive),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id));

  // Теги тех же операций одним запросом по тому же диапазону (без `IN (...)`: список «за всё время» бывает большим)
  const links = await db
    .select({ transactionId: transactionTags.transactionId, id: tags.id, name: tags.name })
    .from(transactionTags)
    .innerJoin(tags, eq(transactionTags.tagId, tags.id))
    .innerJoin(transactions, eq(transactionTags.transactionId, transactions.id))
    .where(
      and(
        isNull(transactions.deletedAt),
        gte(transactions.date, range.start),
        lt(transactions.date, range.endExclusive),
      ),
    );
  const tagsByTransaction = new Map<string, Tag[]>();
  for (const { transactionId, id, name } of links) {
    const list = tagsByTransaction.get(transactionId) ?? [];
    list.push({ id, name });
    tagsByTransaction.set(transactionId, list);
  }

  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    amount: r.amount,
    toAmount: r.toAmount,
    date: r.date,
    note: r.note,
    fromAccount: party(r.fromId, r.fromName, r.fromIcon, r.fromColor),
    toAccount: party(r.toId, r.toName, r.toIcon, r.toColor),
    category: party(r.categoryId, r.categoryName, r.categoryIcon, r.categoryColor),
    tags: (tagsByTransaction.get(r.id) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  }));
}

/** Секции по дням в порядке строк (строки уже отсортированы от новых к старым); итог дня — доходы минус расходы. */
export function groupByDay(rows: readonly HistoryRow[]): DaySection[] {
  const sections: DaySection[] = [];
  for (const row of rows) {
    let section = sections.at(-1);
    if (!section || section.date !== row.date) {
      section = { date: row.date, total: null, rows: [] };
      sections.push(section);
    }
    section.rows.push(row);
    if (row.type === 'expense') section.total = (section.total ?? 0) - row.amount;
    else if (row.type === 'income') section.total = (section.total ?? 0) + row.amount;
  }
  return sections;
}

/** Расходы и доходы периода; переводы между своими счетами не входят. */
export function summarizePeriod(rows: readonly HistoryRow[]): PeriodSummary {
  let expense = 0;
  let income = 0;
  for (const row of rows) {
    if (row.type === 'expense') expense += row.amount;
    else if (row.type === 'income') income += row.amount;
  }
  return { expense, income };
}
