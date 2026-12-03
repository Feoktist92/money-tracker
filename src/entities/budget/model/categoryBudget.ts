import { eq } from 'drizzle-orm';

import { categories } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { type CarryMode, type CategoryMonth, computeCategoryMonths } from '@/shared/lib/carry';
import type { Kopecks } from '@/shared/lib/money';
import { type PeriodKey, periodRange } from '@/shared/lib/period';

import { type BudgetSettings, type TileState, tileState } from './overview';
import { loadOverrides, loadSpentByPeriod } from './spent';

/** Расчёт одной категории расходов для экрана категории: настройки, цепочка месяцев и состояние выбранного периода. */
export interface CategoryBudget {
  category: {
    id: string;
    name: string;
    icon: string;
    /** Ключ цвета категории (categories.color). */
    color: string;
    /** Общий месячный лимит; null — без лимита. */
    monthlyLimit: Kopecks | null;
    carryMode: CarryMode;
    /** С какого периода считать перенос; null — с первой траты. */
    carryStart: PeriodKey | null;
  };
  /** Выбранный период: последний месяц цепочки. */
  period: PeriodKey;
  /** Лимит, заданный только на выбранный период; null — действует общий. */
  override: Kopecks | null;
  /** Месяцы от начала переноса до выбранного периода включительно (без переноса — один выбранный). */
  months: CategoryMonth[];
  /** Есть ли лимит у выбранного периода (общий или на этот месяц). */
  hasLimit: boolean;
  /** Состояние выбранного месяца: обычное, «почти», «перерасход» (без лимита всегда обычное). */
  state: TileState;
}

/**
 * Расчёт категории расходов за период и все предыдущие месяцы переноса (тот же `computeCategoryMonths` и те же траты
 * по периодам, что на главном экране). null — категории нет или это категория дохода (лимитов и переноса у неё нет).
 */
export async function getCategoryBudget(
  db: Db,
  categoryId: string,
  period: PeriodKey,
  settings: BudgetSettings,
): Promise<CategoryBudget | null> {
  const category = await db.select().from(categories).where(eq(categories.id, categoryId)).get();
  if (!category || category.kind !== 'expense') return null;

  const { endExclusive } = periodRange(period, settings.monthStartDay);
  const spent = (await loadSpentByPeriod(db, settings.monthStartDay, endExclusive, categoryId)).get(categoryId) ?? {};
  const overrides = (await loadOverrides(db, categoryId)).get(categoryId) ?? {};
  const months = computeCategoryMonths(
    {
      monthlyLimit: category.monthlyLimit,
      carryMode: category.carryMode,
      carryStart: category.carryStart,
      overrides,
      spent,
    },
    period,
  );
  const month = months[months.length - 1]!;
  const override = overrides[period] ?? null;
  const hasLimit = category.monthlyLimit !== null || override !== null;
  return {
    category: {
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      monthlyLimit: category.monthlyLimit,
      carryMode: category.carryMode,
      carryStart: category.carryStart,
    },
    period,
    override,
    months,
    hasLimit,
    state: hasLimit ? tileState(month.available, month.spent, settings.nearThreshold) : 'normal',
  };
}
