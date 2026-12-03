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

const operations = (count: number) => `${count} ${pluralRu(count, ['операция', 'операции', 'операций'])}`;
const percent = (value: number) => `${value} ${pluralRu(value, ['процент', 'процента', 'процентов'])}`;

/**
 * Строки списка категорий: по убыванию суммы, с долей (в сумме ровно 100%), изменением к прошлому периоду и подписью
 * для TalkBack. Маркер строки — цвет её сегмента на кольце (шесть первых по палитре, остальные — «Остальные»).
 * Нажимаются только расходные категории с id: у доходных экрана нет.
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
  return categories.map((item, index) => {
    const change = delta(item.total, before.get(item.categoryId) ?? 0);
    const colors = colorOf(item.color);
    const id = item.categoryId;
    return {
      key: id ?? 'none',
      title: item.name,
      subtitle: operations(item.count),
      marker: index < DONUT_SEGMENTS ? palette.segments[index]! : palette.rest,
      icon: { name: item.icon, tile: colors.tile, strong: colors.strong },
      amount: item.total,
      share: share[index]!,
      delta: change,
      spoken: `${item.name}: ${formatRublesSpoken(item.total)}, ${percent(share[index]!)}, ${operations(item.count)}, ${deltaSpoken(change, than)}`,
      ...(type === 'expense' && id ? { onPress: () => onOpen(id) } : {}),
    };
  });
}

/** Сегменты кольца: пять крупнейших категорий и «Остальные». */
export function donutSegments(categories: readonly CategoryTotal[], palette: ChartPalette): DonutSegment[] {
  const { top, rest } = topWithRest(categories, DONUT_SEGMENTS);
  const segments = top.map((item, index) => ({ value: item.total, color: palette.segments[index]! }));
  return rest ? [...segments, { value: rest.total, color: palette.rest }] : segments;
}

/**
 * Строки списка тегов: сумма тега и его доля от общего итога вида (операция с несколькими тегами входит в каждый,
 * поэтому доли тегов в сумме могут превышать 100%). «Без тега» — отдельной строкой цвета «Остальные».
 */
export function tagRows({
  tags,
  overall,
  palette,
}: {
  tags: readonly TagTotal[];
  /** Общий итог вида за период: знаменатель долей. */
  overall: number;
  palette: ChartPalette;
}): BreakdownRow[] {
  return tags.map((item, index) => {
    const title = item.name === null ? 'Без тега' : `#${item.name}`;
    const share = overall > 0 ? Math.round((item.total * 100) / overall) : 0;
    return {
      key: item.tagId ?? 'untagged',
      title,
      subtitle: operations(item.count),
      marker: item.tagId === null ? palette.rest : palette.segments[index % palette.segments.length]!,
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
 */
export function monthWindow(selected: PeriodKey, current: PeriodKey, size: number = MONTHS_SHOWN): PeriodKey[] {
  const end = periodsDiff(selected, current) < size ? current : selected;
  return Array.from({ length: size }, (_, index) => shiftPeriod(end, index - (size - 1)));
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
