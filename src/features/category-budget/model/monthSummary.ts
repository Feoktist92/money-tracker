import type { TileState } from '@/entities/budget';
import type { CategoryMonth } from '@/shared/lib/carry';
import { formatMoney, type Kopecks } from '@/shared/lib/money';

export interface SummaryRow {
  key: 'limit' | 'carry' | 'available' | 'spent' | 'remaining';
  label: string;
  value: string;
  /** Как окрасить значение: перенос — акцентом, «почти» и «перерасход» — цветами состояния. */
  tone: 'normal' | 'carry' | 'near' | 'over';
  /** Пояснение под строкой («только на этот месяц»). */
  note?: string;
}

const money = (value: Kopecks) => formatMoney(value, { kopecks: 'auto' });

/**
 * Строки расчёта месяца: «Лимит», «Перенос с ноября» (только если перенос не нулевой), «Доступно», «Потрачено»,
 * «Осталось» (при перерасходе «Перерасход» с положительной суммой, как в строке под суммой в шторке). Без лимита —
 * только «Лимит не задан» и «Потрачено».
 */
export function summaryRows({
  month,
  state,
  hasLimit,
  hasOverride,
  carryFrom,
}: {
  month: CategoryMonth;
  state: TileState;
  hasLimit: boolean;
  /** Лимит месяца задан отдельно от общего. */
  hasOverride: boolean;
  /** Месяц, из которого пришёл перенос, в родительном падеже («ноября»). */
  carryFrom: string;
}): SummaryRow[] {
  if (!hasLimit) {
    return [
      { key: 'limit', label: 'Лимит', value: 'не задан', tone: 'normal' },
      { key: 'spent', label: 'Потрачено', value: money(month.spent), tone: 'normal' },
    ];
  }
  const rows: SummaryRow[] = [
    {
      key: 'limit',
      label: 'Лимит',
      value: money(month.limit),
      tone: 'normal',
      ...(hasOverride ? { note: 'только на этот месяц' } : {}),
    },
  ];
  if (month.carryIn !== 0) {
    rows.push({
      key: 'carry',
      label: `Перенос с ${carryFrom}`,
      value: formatMoney(month.carryIn, { kopecks: 'auto', sign: 'always' }),
      tone: 'carry',
    });
  }
  rows.push(
    { key: 'available', label: 'Доступно', value: money(month.available), tone: 'normal' },
    { key: 'spent', label: 'Потрачено', value: money(month.spent), tone: 'normal' },
    month.closing >= 0
      ? {
          key: 'remaining',
          label: 'Осталось',
          value: money(month.closing),
          tone: state === 'near' ? 'near' : 'normal',
          // цвет «почти» дублируется словом (TalkBack и тем, кто не различает цвета)
          ...(state === 'near' ? { note: 'почти исчерпан' } : {}),
        }
      : { key: 'remaining', label: 'Перерасход', value: money(-month.closing), tone: 'over' },
  );
  return rows;
}

/** Расчёт месяца одной фразой для TalkBack. */
export function spokenSummary(rows: readonly SummaryRow[]): string {
  return rows
    .map((row) => `${row.label} ${row.value}${row.note ? ` (${row.note})` : ''}`)
    .join(', ')
    .replaceAll('\u00A0', ' ');
}
