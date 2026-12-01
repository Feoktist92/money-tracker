import { useEffect, useState } from 'react';

import { getSettings } from '@/entities/settings';
import { type HistoryRow, listTransactions, summarizePeriod } from '@/entities/transaction';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';
import {
  type DateKey,
  periodOf,
  type PeriodKey,
  periodRange,
  periodTitle,
  shiftPeriod,
  toDateKey,
} from '@/shared/lib/period';

export interface HistoryData {
  today: DateKey;
  period: PeriodKey;
  title: string;
  rows: HistoryRow[];
  expense: number;
  income: number;
}

/**
 * Данные вкладки «Операции». `offset` — на сколько периодов назад от текущего (0 — текущий): так «следующий» нельзя
 * нажать дальше текущего, а при смене дня текущий период пересчитывается сам. Перечитывается после каждого изменения базы.
 */
export function useHistoryScreen() {
  const version = useDataVersion();
  const [offset, setOffset] = useState(0);
  const [state, setState] = useState<{ data: HistoryData | null; error: Error | null }>({ data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const today = toDateKey(new Date());
      const { monthStartDay } = await getSettings(db);
      const period: PeriodKey = shiftPeriod(periodOf(today, monthStartDay), offset);
      const rows = await listTransactions(db, periodRange(period, monthStartDay));
      if (cancelled) return;
      setState({
        data: { today, period, title: periodTitle(period, monthStartDay, today), rows, ...summarizePeriod(rows) },
        error: null,
      });
    })().catch((e: unknown) => {
      if (cancelled) return;
      // Неудачная перезагрузка не стирает уже показанные данные
      setState((s) => ({ data: s.data, error: e instanceof Error ? e : new Error(String(e)) }));
    });
    return () => {
      cancelled = true;
    };
  }, [version, offset]);

  return {
    ...state,
    canGoNext: offset < 0,
    goPrev: () => setOffset((value) => value - 1),
    goNext: () => setOffset((value) => Math.min(0, value + 1)),
  };
}
