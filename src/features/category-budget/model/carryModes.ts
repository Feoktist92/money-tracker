import type { CarryMode } from '@/entities/category';
import type { PeriodKey } from '@/shared/lib/period';

export const CARRY_MODES: readonly { value: CarryMode; label: string; hint: string }[] = [
  { value: 'none', label: 'Не переносить', hint: 'Остаток месяца не переносится: каждый месяц начинается с лимита.' },
  {
    value: 'surplus',
    label: 'Остаток',
    hint: 'Неистраченное прибавляется к лимиту следующего месяца. Перерасход не переносится.',
  },
  {
    value: 'surplus_debt',
    label: 'Остаток и долг',
    hint: 'Неистраченное прибавляется к лимиту следующего месяца, а перерасход уменьшает его.',
  },
];

/** Откуда считать перенос: с первой траты, с выбранного месяца, с другого месяца (тогда ни один из двух чипов не выбран). */
export type CarryStartChoice = 'first' | 'month' | 'other';

export function carryStartChoice(carryStart: PeriodKey | null, period: PeriodKey): CarryStartChoice {
  if (carryStart === null) return 'first';
  return carryStart === period ? 'month' : 'other';
}
