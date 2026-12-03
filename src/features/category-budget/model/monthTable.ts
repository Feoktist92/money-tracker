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

const plain = (value: Kopecks) => formatMoney(value, { kopecks: 'never', currency: false });
const signed = (value: Kopecks) => formatMoney(value, { kopecks: 'never', currency: false, sign: 'always' });

/**
 * Строки таблицы «как копился остаток»: месяцы цепочки в порядке от старого к новому. Суммы без «₽» и без копеек
 * (обзор), перенос со знаком «+»/«−», у нулевого переноса прочерк.
 */
export function monthTableRows(
  months: readonly CategoryMonth[],
  selected: PeriodKey,
  titleOf: (period: PeriodKey) => string,
): MonthTableRow[] {
  return months.map((month) => {
    const title = titleOf(month.period);
    const carry = month.carryIn === 0 ? '—' : signed(month.carryIn);
    const closing =
      month.closing < 0 ? formatMoney(month.closing, { kopecks: 'never', currency: false }) : plain(month.closing);
    return {
      period: month.period,
      title,
      limit: plain(month.limit),
      carry,
      spent: plain(month.spent),
      closing,
      selected: month.period === selected,
      overspent: month.closing < 0,
      spoken: `${title}: лимит ${plain(month.limit)}, ${
        month.carryIn === 0 ? 'без переноса' : `перенос ${carry}`
      }, потрачено ${plain(month.spent)}, ${month.closing < 0 ? `перерасход ${plain(-month.closing)}` : `осталось ${closing}`}`.replaceAll(
        ' ',
        ' ',
      ),
    };
  });
}
