import { useEffect, useState } from 'react';

import { getSettings } from '@/entities/settings';
import {
  type CategoryTotal,
  getCategoryTotals,
  getPeriodTotals,
  getTagTotals,
  getTotals,
  type PeriodTotals,
  type ReportType,
  type TagTotal,
  type Total,
} from '@/entities/transaction';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';
import {
  type ComparableRanges,
  comparableRanges,
  type DateKey,
  monthShortName,
  periodOf,
  type PeriodKey,
  periodsDiff,
  periodTitle,
  shiftPeriod,
  toDateKey,
} from '@/shared/lib/period';

import { MONTHS_SHOWN, monthWindow } from './reportModel';

export interface ReportsData {
  today: DateKey;
  /** Выбранный период и сколько периодов он назад от текущего (0 — текущий). */
  period: PeriodKey;
  offset: number;
  /** Название периода для шапки («Декабрь», «10 дек – 9 янв»). */
  title: string;
  /** Вид, для которого загружены данные (пока грузится новый, на экране ещё прежний). */
  type: ReportType;
  ranges: ComparableRanges;
  current: Total;
  previous: Total;
  /** Итог другого вида за тот же отрезок (под крупной суммой: «Доходы …»). */
  other: Total;
  categories: CategoryTotal[];
  previousCategories: CategoryTotal[];
  tags: TagTotal[];
  /** Расходы и доходы по периодам для столбцов. */
  months: PeriodTotals[];
  titleOf: (period: PeriodKey) => string;
  labelOf: (period: PeriodKey) => string;
}

/**
 * Данные вкладки «Отчёты» для выбранных вида и периода. `offset` — на сколько периодов назад от текущего (вперёд
 * нельзя). Перечитывается после каждого изменения базы. Идущий период сравнивается с тем же отрезком прошлого
 * (`comparableRanges`), завершённый — с прошлым целиком.
 */
export function useReports(type: ReportType) {
  const version = useDataVersion();
  const [offset, setOffset] = useState(0);
  // Конец окна столбцов, если период выбран нажатием на столбец: окно тогда не двигается (null — окно по правилу)
  const [pinnedEnd, setPinnedEnd] = useState<PeriodKey | null>(null);
  const [state, setState] = useState<{ data: ReportsData | null; error: Error | null }>({ data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const today = toDateKey(new Date());
      const { monthStartDay: startDay } = await getSettings(db);
      const now = periodOf(today, startDay);
      const period = shiftPeriod(now, offset);
      const ranges = comparableRanges(period, today, startDay);
      const other: ReportType = type === 'expense' ? 'income' : 'expense';
      const [current, previous, otherTotal, categories, previousCategories, tags, months] = await Promise.all([
        getTotals(db, type, ranges.current),
        getTotals(db, type, ranges.previous),
        getTotals(db, other, ranges.current),
        getCategoryTotals(db, type, ranges.current),
        getCategoryTotals(db, type, ranges.previous),
        getTagTotals(db, type, ranges.current),
        getPeriodTotals(db, monthWindow(period, now, MONTHS_SHOWN, pinnedEnd ?? undefined), startDay),
      ]);
      if (cancelled) return;
      setState({
        data: {
          today,
          period,
          offset,
          title: periodTitle(period, startDay, today),
          type,
          ranges,
          current,
          previous,
          other: otherTotal,
          categories,
          previousCategories,
          tags,
          months,
          titleOf: (p) => periodTitle(p, startDay, today),
          labelOf: monthShortName,
        },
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
  }, [version, offset, type, pinnedEnd]);

  const shownOffset = state.data?.offset ?? offset;
  return {
    ...state,
    // По показанным данным: пока грузится соседний период, заголовок и стрелки согласованы
    canGoNext: shownOffset < 0,
    goPrev: () => {
      setPinnedEnd(null);
      setOffset((value) => value - 1);
    },
    goNext: () => {
      setPinnedEnd(null);
      setOffset((value) => Math.min(0, value + 1));
    },
    /** Выбрать период (нажатие на столбец); будущий не выбирается. */
    select: (period: PeriodKey) => {
      if (!state.data) return;
      const shown = state.data.months;
      // период на экране — окно закрепляется, иначе (не должно случаться при нажатии на столбец) — по правилу
      setPinnedEnd(shown.some((month) => month.period === period) ? shown[shown.length - 1]!.period : null);
      setOffset(Math.min(0, periodsDiff(shiftPeriod(state.data.period, -state.data.offset), period)));
    },
  };
}
