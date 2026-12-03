import type { CategoryTotal, PeriodTotals, ReportType, TagTotal } from '@/entities/transaction';
import { pluralRu } from '@/shared/lib/plural';
import { type PeriodKey, periodsDiff, shiftPeriod } from '@/shared/lib/period';
import { delta, shares, topWithRest } from '@/shared/lib/report';
import { formatRublesSpoken } from '@/shared/lib/spoken';
import type { CategoryPalette, ChartPalette } from '@/shared/theme/useTokens';
import { type BreakdownRow, deltaSpoken, type DonutSegment, type MonthBar } from '@/widgets/report-charts';

/** Сколько категорий рисуется отдельными сегментами кольца (по числу цветов палитры); остальные — «Остальные». */
export const DONUT_SEGMENTS = 5;
/** Сколько периодов показывают столбцы «по месяцам». */
export const MONTHS_SHOWN = 6;

/** «1 операция», «3 операции», «5 операций». */
export const operations = (count: number) => `${count} ${pluralRu(count, ['операция', 'операции', 'операций'])}`;
const percent = (value: number) => `${value} ${pluralRu(value, ['процент', 'процента', 'процентов'])}`;

/**
 * Строки списка категорий: по убыванию суммы, с долей (в сумме ровно 100%), изменением к прошлому периоду и подписью
 * для TalkBack. Маркер строки — цвет её сегмента на кольце (пять первых по палитре, остальные — «Остальные»). Категории,
 * которые были в прошлом периоде, а в этом нет, идут в конце строками с нулевой суммой и изменением «−500 ₽»: без них
 * изменения строк не сходились бы с изменением итога. Нажимаются только расходные категории с id: у доходных экрана нет.
 */
export function categoryRows({
  categories,
  previous,
  type,
  than,
  palette,
  colorOf,
  onOpen,
}: {
  categories: readonly CategoryTotal[];
  previous: readonly CategoryTotal[];
  type: ReportType;
  /** Что стоит после «чем» в сравнении с прошлым периодом. */
  than: string;
  palette: ChartPalette;
  colorOf: (key: string) => CategoryPalette;
  onOpen: (categoryId: string) => void;
}): BreakdownRow[] {
  const before = new Map(previous.map((item) => [item.categoryId, item.total]));
  const share = shares(categories.map((item) => item.total));
  const pressable = (id: string | null) => (type === 'expense' && id ? { onPress: () => onOpen(id) } : {});
  const rows: BreakdownRow[] = categories.map((item, index) => {
    const change = delta(item.total, before.get(item.categoryId) ?? 0);
    const colors = colorOf(item.color);
    return {
      key: item.categoryId ?? 'none',
      title: item.name,
      subtitle: operations(item.count),
      marker: index < DONUT_SEGMENTS ? palette.segments[index]! : palette.rest,
      icon: { name: item.icon, tile: colors.tile, strong: colors.strong },
      amount: item.total,
      share: share[index]!,
      delta: change,
      spoken: `${item.name}: ${formatRublesSpoken(item.total)}, ${percent(share[index]!)}, ${operations(item.count)}, ${deltaSpoken(change, than)}`,
      ...pressable(item.categoryId),
    };
  });
  const shown = new Set(categories.map((item) => item.categoryId));
  for (const item of previous) {
    if (shown.has(item.categoryId)) continue;
    const change = delta(0, item.total);
    const colors = colorOf(item.color);
    rows.push({
      key: `gone-${item.categoryId ?? 'none'}`,
      title: item.name,
      subtitle: 'В этом периоде не было',
      marker: 'transparent',
      icon: { name: item.icon, tile: colors.tile, strong: colors.strong },
      amount: 0,
      share: 0,
      delta: change,
      spoken: `${item.name}: в этом периоде не было, ${deltaSpoken(change, than)}`,
      ...pressable(item.categoryId),
    });
  }
  return rows;
}

/** Сегменты кольца: пять крупнейших категорий и «Остальные». */
export function donutSegments(categories: readonly CategoryTotal[], palette: ChartPalette): DonutSegment[] {
  const { top, rest } = topWithRest(categories, DONUT_SEGMENTS);
  const segments = top.map((item, index) => ({ value: item.total, color: palette.segments[index]! }));
  return rest ? [...segments, { value: rest.total, color: palette.rest }] : segments;
}

/**
 * Строки списка тегов: сумма тега и его доля от общего итога вида (операция с несколькими тегами входит в каждый,
 * поэтому доли тегов в сумме могут превышать 100%). «Без тега» — отдельной строкой. Маркеров нет: кольца для тегов нет, а
 * цвета палитры совпали бы с категориями и вводили бы в заблуждение.
 */
export function tagRows({
  tags,
  overall,
}: {
  tags: readonly TagTotal[];
  /** Общий итог вида за период: знаменатель долей. */
  overall: number;
}): BreakdownRow[] {
  return tags.map((item) => {
    const title = item.name === null ? 'Без тега' : `#${item.name}`;
    const share = overall > 0 ? Math.round((item.total * 100) / overall) : 0;
    return {
      key: item.tagId ?? 'untagged',
      title,
      subtitle: operations(item.count),
      marker: null,
      amount: item.total,
      share,
      delta: null,
      spoken: `${title}: ${formatRublesSpoken(item.total)}, ${percent(share)}, ${operations(item.count)}`,
    };
  });
}

/**
 * Какие периоды показывают столбцы: `size` подряд. Пока выбранный период среди последних `size`, окно кончается текущим
 * периодом (иначе выбор столбца сдвигал бы окно и «будущие» столбцы пропадали бы); более давний выбранный заканчивает окно.
 * `pinnedEnd` — конец показанного окна, если период выбран нажатием на его столбец: тогда окно не меняется.
 */
export function monthWindow(
  selected: PeriodKey,
  current: PeriodKey,
  size: number = MONTHS_SHOWN,
  pinnedEnd?: PeriodKey,
): PeriodKey[] {
  const ending = (end: PeriodKey) => Array.from({ length: size }, (_, index) => shiftPeriod(end, index - (size - 1)));
  // нажатие на столбец давнего окна: выбранный период уже на экране, окно остаётся, а не уезжает из-под пальца
  if (pinnedEnd) {
    const pinned = ending(pinnedEnd);
    if (pinned.includes(selected)) return pinned;
  }
  return ending(periodsDiff(selected, current) < size ? current : selected);
}

/** Столбцы «по месяцам»: подпись месяца и озвучивание («Ноябрь: расходы 12 000 рублей, доходов нет»). */
export function monthBars({
  months,
  selected,
  labelOf,
  titleOf,
}: {
  months: readonly PeriodTotals[];
  selected: PeriodKey;
  labelOf: (period: PeriodKey) => string;
  titleOf: (period: PeriodKey) => string;
}): MonthBar[] {
  return months.map((month) => {
    const spoken =
      month.expense === 0 && month.income === 0
        ? 'операций нет'
        : `${month.expense === 0 ? 'расходов нет' : `расходы ${formatRublesSpoken(month.expense)}`}, ${
            month.income === 0 ? 'доходов нет' : `доходы ${formatRublesSpoken(month.income)}`
          }`;
    return {
      period: month.period,
      label: labelOf(month.period),
      expense: month.expense,
      income: month.income,
      selected: month.period === selected,
      spoken: `${titleOf(month.period)}: ${spoken}`,
    };
  });
}
