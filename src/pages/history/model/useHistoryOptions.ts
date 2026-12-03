import { useEffect, useState } from 'react';

import { listAccounts, listArchivedAccounts } from '@/entities/account';
import { listArchivedCategories, listCategories } from '@/entities/category';
import { listTags } from '@/entities/transaction';
import type { EntryChoices } from '@/features/amount-entry';
import type { FilterOption } from '@/features/history-filter';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';

export interface HistoryOptions {
  /** Для формы фильтров: активные и архивные (в истории они остаются). */
  filter: {
    accounts: FilterOption[];
    expenseCategories: FilterOption[];
    incomeCategories: FilterOption[];
    tags: FilterOption[];
  };
  /** Для шторки правки операции: только активные (текущий архивный шторка добавляет сама). */
  choices: EntryChoices;
  /** Все теги для выбора в шторке правки. */
  tags: { id: string; name: string }[];
}

const parties = (list: { id: string; name: string }[]) => list.map(({ id, name }) => ({ id, name }));

/** Архивные идут после активных и помечены: в истории они остаются, а в других местах скрыты. */
const options = (active: { id: string; name: string }[], archived: { id: string; name: string }[]): FilterOption[] => [
  ...active.map(({ id, name }) => ({ value: id, label: name })),
  ...archived.map(({ id, name }) => ({ value: id, label: `${name} (в архиве)` })),
];

/**
 * Счета, категории и теги для формы фильтров (включая архивные) и для шторки правки (только активные). Читаются только
 * пока одна из них открыта: остальное время изменения базы не должны запускать лишние запросы. Пока ничего не
 * загружено (или загрузка не удалась) — null: шторка тогда не показывает выбор счёта, категории и тегов вместо того,
 * чтобы показать пустые варианты и пометить текущие счёт и категорию «в архиве».
 */
export function useHistoryOptions(enabled: boolean): HistoryOptions | null {
  const version = useDataVersion();
  const [result, setResult] = useState<HistoryOptions | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const [accounts, archivedAccounts, expense, archivedExpense, income, archivedIncome, allTags] = await Promise.all(
        [
          listAccounts(db),
          listArchivedAccounts(db),
          listCategories(db, 'expense'),
          listArchivedCategories(db, 'expense'),
          listCategories(db, 'income'),
          listArchivedCategories(db, 'income'),
          listTags(db),
        ],
      );
      if (cancelled) return;
      setResult({
        filter: {
          accounts: options(accounts, archivedAccounts),
          expenseCategories: options(expense, archivedExpense),
          incomeCategories: options(income, archivedIncome),
          tags: allTags.map(({ id, name }) => ({ value: id, label: name })),
        },
        choices: {
          accounts: parties(accounts),
          expenseCategories: parties(expense),
          incomeCategories: parties(income),
        },
        tags: allTags,
      });
    })().catch((error: unknown) => {
      if (!cancelled) console.error(error);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, version]);
  return result;
}
