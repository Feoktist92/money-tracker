import { useState } from 'react';

import { EMPTY_FILTER, type HistoryFilter } from '@/entities/transaction';

/**
 * Поиск и фильтры вкладки «Операции»: запрос, применённые фильтры и открыта ли шторка. Живут, пока открыто приложение
 * (вкладки остаются смонтированными); после перезапуска сбрасываются.
 */
export function useHistorySearch() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>(EMPTY_FILTER);
  const [sheetOpen, setSheetOpen] = useState(false);
  return {
    query,
    setQuery,
    filter,
    sheetOpen,
    openSheet: () => setSheetOpen(true),
    closeSheet: () => setSheetOpen(false),
    applyFilter: (next: HistoryFilter) => {
      setFilter(next);
      setSheetOpen(false);
    },
  };
}
