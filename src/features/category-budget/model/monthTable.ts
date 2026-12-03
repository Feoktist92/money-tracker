import type { CategoryMonth } from '@/shared/lib/carry';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import type { PeriodKey } from '@/shared/lib/period';

export interface MonthTableRow {
  period: PeriodKey;
  title: string;
  limit: string;
  carry: string;
  spent: string;
  closing: string;
  selected: boolean;
  /** Строка целиком для TalkBack: «Ноябрь: лимит 5 000, перенос +600, потрачено 3 800, осталось 1 800». */
  spoken: string;
  /** Остаток отрицательный: в таблице он окрашивается цветом перерасхода. */
  overspent: boolean;
}

const DASH = '—';

// Копейки показываются, если они есть: каждая ячейка таблицы должна совпадать с карточкой расчёта и сходиться по
// арифметике (округление ячеек до рублей давало бы «5 000 − 5 000 = 1» и «перерасход 0»).
const plain = (value: Kopecks) => formatMoney(value, { kopecks: 'auto', currency: false });
const signed = (value: Kopecks) => formatMoney(value, { kopecks: 'auto', currency: false, sign: 'always' });

/**
 * Строки таблицы «как копился остаток»: месяцы цепочки в порядке от старого к новому. Суммы без «₽», перенос со знаком
 * «+»/«−», у нулевого переноса прочерк. У месяца без лимита лимит и остаток — прочерк (перерасхода без лимита нет).
 */
export function monthTableRows(
  months: readonly CategoryMonth[],
  selected: PeriodKey,
  titleOf: (period: PeriodKey) => string,
): MonthTableRow[] {
  return months.map((month) => {
    const title = titleOf(month.period);
    const carry = month.carryIn === 0 ? DASH : signed(month.carryIn);
    const overspent = month.hasLimit && month.closing < 0;
    const closing = month.hasLimit ? plain(month.closing) : DASH;
    const tail = !month.hasLimit
      ? `лимит не задан, потрачено ${plain(month.spent)}`
      : `лимит ${plain(month.limit)}, ${month.carryIn === 0 ? 'без переноса' : `перенос ${carry}`}, потрачено ${plain(month.spent)}, ${
          overspent ? `перерасход ${plain(-month.closing)}` : `осталось ${closing}`
        }`;
    return {
      period: month.period,
      title,
      limit: month.hasLimit ? plain(month.limit) : DASH,
      carry,
      spent: plain(month.spent),
      closing,
      selected: month.period === selected,
      overspent,
      spoken: `${title}: ${tail}`.replaceAll('\u00A0', ' '),
    };
  });
}
