import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { type CategoryBudget, getCategoryBudget } from '@/entities/budget';
import { type CarryMode, setLimitOverride, updateCategory, updateCategoryCarry } from '@/entities/category';
import { getSettings } from '@/entities/settings';
import { EMPTY_FILTER, filterRows, type HistoryRow, listTransactions } from '@/entities/transaction';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';
import type { Kopecks } from '@/shared/lib/money';
import {
  type DateKey,
  monthNameGenitive,
  periodOf,
  type PeriodKey,
  periodRange,
  periodTitle,
  shiftPeriod,
  toDateKey,
} from '@/shared/lib/period';

export interface CategoryBudgetData {
  today: DateKey;
  /** Сколько периодов назад от текущего показано (0 — текущий): по нему решается, можно ли идти вперёд. */
  offset: number;
  startDay: number;
  budget: CategoryBudget;
  /** «Декабрь» (или «10 дек – 9 янв» при начале месяца не с 1-го). */
  title: string;
  /** Месяц, из которого приходит перенос, в родительном падеже («ноября»). */
  carryFrom: string;
  /** Операции выбранного периода по этой категории, от новых к старым. */
  rows: HistoryRow[];
  /** Названия периодов цепочки для таблицы. */
  titleOf: (period: PeriodKey) => string;
}

type State = { data: CategoryBudgetData | null; error: Error | null; missing: boolean };

/**
 * Начальный `offset` из параметра маршрута `back` («на сколько периодов назад от текущего открыть»): отчёты открывают
 * экран категории на выбранном периоде. Не целое число, отрицательное, слишком большое или массив — текущий период.
 */
export function offsetFromBack(back: string | string[] | undefined): number {
  if (typeof back !== 'string' || !/^\d{1,3}$/.test(back)) return 0;
  // 0 − n, а не −n: для back = '0' унарный минус дал бы −0
  return 0 - Number(back);
}

/**
 * Данные и действия экрана категории. `offset` — на сколько периодов назад от текущего (0 — текущий): вперёд нельзя
 * дальше текущего. Перечитывается после каждого изменения базы, поэтому правка лимита или режима тут же меняет расчёт,
 * таблицу и (через общую базу) плитку на главном экране.
 */
export function useCategoryBudget(categoryId: string | undefined, initialOffset = 0) {
  const version = useDataVersion();
  const [offset, setOffset] = useState(Math.min(0, initialOffset));
  const [state, setState] = useState<State>({ data: null, error: null, missing: false });

  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    (async () => {
      const today = toDateKey(new Date());
      const settings = await getSettings(db);
      const period = shiftPeriod(periodOf(today, settings.monthStartDay), offset);
      const budget = await getCategoryBudget(db, categoryId, period, settings);
      if (cancelled) return;
      if (!budget) {
        setState({ data: null, error: null, missing: true });
        return;
      }
      const all = await listTransactions(db, periodRange(period, settings.monthStartDay));
      if (cancelled) return;
      setState({
        data: {
          today,
          offset,
          startDay: settings.monthStartDay,
          budget,
          title: periodTitle(period, settings.monthStartDay, today),
          carryFrom: monthNameGenitive(shiftPeriod(period, -1)),
          rows: [...filterRows(all, { ...EMPTY_FILTER, categoryIds: [categoryId] }, '')],
          titleOf: (p) => periodTitle(p, settings.monthStartDay, today),
        },
        error: null,
        missing: false,
      });
    })().catch((e: unknown) => {
      if (cancelled) return;
      // Неудачная перезагрузка не стирает уже показанные данные
      setState((s) => ({ ...s, error: e instanceof Error ? e : new Error(String(e)) }));
    });
    return () => {
      cancelled = true;
    };
  }, [categoryId, offset, version]);

  const period = state.data?.budget.period;
  const save = useCallback(async (write: () => Promise<void>) => {
    try {
      await write();
    } catch {
      Alert.alert('Не удалось сохранить', 'Попробуйте ещё раз.');
    }
  }, []);

  return {
    // Без id (экран открыт без параметра) категории нет: выводится из параметра, без записи состояния в эффекте
    data: categoryId ? state.data : null,
    error: state.error,
    missing: !categoryId || state.missing,
    // По показанным данным, а не по счётчику: пока следующий месяц грузится, заголовок и стрелки согласованы
    canGoNext: (categoryId ? (state.data?.offset ?? offset) : 0) < 0,
    goPrev: () => setOffset((value) => value - 1),
    goNext: () => setOffset((value) => Math.min(0, value + 1)),
    /** Общий месячный лимит категории; null — без лимита. */
    saveLimit: (limit: Kopecks | null) => save(() => updateCategory(db, categoryId!, { monthlyLimit: limit })),
    /** Лимит только на выбранный период; null — вернуть общий. */
    saveOverride: (amount: Kopecks | null) => save(() => setLimitOverride(db, categoryId!, period!, amount)),
    saveCarry: (carry: { carryMode: CarryMode; carryStart: PeriodKey | null }) =>
      save(() => updateCategoryCarry(db, categoryId!, carry)),
  };
}
