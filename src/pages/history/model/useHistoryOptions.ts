import { useEffect, useState } from 'react';

import { listAccounts, listArchivedAccounts } from '@/entities/account';
import { listArchivedCategories, listCategories } from '@/entities/category';
import type { FilterOption } from '@/features/history-filter';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';

export interface HistoryOptions {
  accounts: FilterOption[];
  expenseCategories: FilterOption[];
  incomeCategories: FilterOption[];
}

const EMPTY: HistoryOptions = { accounts: [], expenseCategories: [], incomeCategories: [] };

/** Архивные идут после активных и помечены: в истории они остаются, а в других местах скрыты. */
const options = (active: { id: string; name: string }[], archived: { id: string; name: string }[]): FilterOption[] => [
  ...active.map(({ id, name }) => ({ value: id, label: name })),
  ...archived.map(({ id, name }) => ({ value: id, label: `${name} (в архиве)` })),
];

/**
 * Счета и категории для формы фильтров, включая архивные. Читаются только пока шторка открыта: остальное время
 * изменения базы не должны запускать лишние запросы.
 */
export function useHistoryOptions(enabled: boolean): HistoryOptions {
  const version = useDataVersion();
  const [result, setResult] = useState<HistoryOptions>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const [accounts, archivedAccounts, expense, archivedExpense, income, archivedIncome] = await Promise.all([
        listAccounts(db),
        listArchivedAccounts(db),
        listCategories(db, 'expense'),
        listArchivedCategories(db, 'expense'),
        listCategories(db, 'income'),
        listArchivedCategories(db, 'income'),
      ]);
      if (cancelled) return;
      setResult({
        accounts: options(accounts, archivedAccounts),
        expenseCategories: options(expense, archivedExpense),
        incomeCategories: options(income, archivedIncome),
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, version]);
  return result;
}
