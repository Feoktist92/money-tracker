import { rememberAccountCard } from '@/entities/account';
import { ensureCategory } from '@/entities/category';
import { saveRule } from '@/entities/rule';
import { findImportedHashes, type ImportItem, importTransactions } from '@/entities/transaction';
import { DEFAULT_CATEGORY, type SelectedRow } from '@/features/statement-import';
import type { Db } from '@/shared/db/types';
import { importHashes, type ImportRule, type ParsedRow } from '@/shared/lib/bankStatement';

/** Начало хэша дедупликации: пока единственный источник — выписка Ozon Банка. */
const SOURCE = 'ozon';

export interface SaveInput {
  rows: readonly ParsedRow[];
  accountId: string;
  selected: readonly SelectedRow[];
  /** Правила «для всех таких»: новые первыми. */
  newRules: readonly ImportRule[];
  /** Последние цифры карты из выписки: запоминаются у выбранного счёта. */
  card: string | null;
}

export interface SavedImport {
  addedIds: string[];
  duplicates: number;
  rules: number;
}

/** Номера строк файла, которые уже есть в базе (в том числе удалённые операции). */
export function findDuplicateRows(db: Db, rows: readonly ParsedRow[], accountId: string): Set<number> {
  const hashes = importHashes(rows, SOURCE, accountId);
  const found = findImportedHashes(db, hashes);
  return new Set(hashes.flatMap((hash, index) => (found.has(hash) ? [index] : [])));
}

/**
 * Записывает выбранные строки выписки. Операции идут одной транзакцией; правила и карта счёта сохраняются только после
 * неё. Категории по умолчанию заводятся заранее: пустая категория при сбое никому не мешает.
 */
export async function saveImport(db: Db, input: SaveInput): Promise<SavedImport> {
  const hashes = importHashes(input.rows, SOURCE, input.accountId);
  const fallback: Partial<Record<ImportItem['type'], string>> = {};
  const items: ImportItem[] = [];
  for (const { index, categoryId } of input.selected) {
    const row = input.rows[index];
    const importHash = hashes[index];
    if (!row || importHash === undefined) throw new RangeError(`В выписке нет строки ${index}`);
    const type = row.amount < 0 ? 'expense' : 'income';
    if (categoryId === null) fallback[type] ??= await ensureCategory(db, { ...DEFAULT_CATEGORY[type], kind: type });
    items.push({
      type,
      amount: Math.abs(row.amount),
      date: row.date,
      accountId: input.accountId,
      categoryId: categoryId ?? (fallback[type] as string),
      note: row.merchant ?? row.text,
      importHash,
    });
  }
  const { addedIds, duplicates } = importTransactions(db, items);
  // saveRule ставит правило первым, поэтому идём от старого к новому
  for (const rule of [...input.newRules].reverse()) saveRule(db, rule);
  if (input.card) await rememberAccountCard(db, input.accountId, input.card);
  return { addedIds, duplicates, rules: input.newRules.length };
}
