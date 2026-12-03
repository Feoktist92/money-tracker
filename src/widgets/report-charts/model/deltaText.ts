import type { ReportType } from '@/entities/transaction';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import type { Delta } from '@/shared/lib/report';
import { formatRublesSpoken } from '@/shared/lib/spoken';

/** Хорошо или плохо изменение для пользователя: расходы выросли — плохо, доходы выросли — хорошо. */
export type DeltaTone = 'good' | 'bad' | 'neutral';

export function deltaTone(delta: Delta, type: ReportType): DeltaTone {
  if (delta.direction === 'same') return 'neutral';
  const up = delta.direction === 'up';
  return (type === 'expense') === up ? 'bad' : 'good';
}

const money = (value: Kopecks) => formatMoney(Math.abs(value), { kopecks: 'auto' });

/**
 * Процент со знаком: «+11%», «−8%» (знак «−» типографский, как в суммах). Изменение меньше процента при ненулевой
 * сумме — «<1%», а не «0%» (ноль рядом с «больше на 1 ₽» вводил бы в заблуждение).
 */
function signedPercent(percent: number, direction: Delta['direction']): string {
  if (percent === 0 && direction !== 'same') return '<1%';
  return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)}%`;
}

/**
 * Фраза про изменение к прошлому периоду: «На 1 200 ₽ больше, чем 1–3 ноября (+11%)». `than` — что после «чем»
 * («в ноябре», «1–3 ноября»). Без изменений — «Как в ноябре». Процент пропускается, если в прошлом ничего не было.
 */
export function deltaSentence(delta: Delta, than: string): string {
  if (delta.direction === 'same') return `Как ${than}`;
  const more = delta.direction === 'up';
  const percent = delta.percent === null ? '' : ` (${signedPercent(delta.percent, delta.direction)})`;
  return `На ${money(delta.amount)} ${more ? 'больше' : 'меньше'}, чем ${than}${percent}`;
}

/** Короткое изменение для строки списка: «+1 200 ₽», «−300 ₽», «без изменений». */
export function deltaShort(delta: Delta): string {
  if (delta.direction === 'same') return 'без изменений';
  return `${delta.direction === 'up' ? '+' : '−'}${money(delta.amount)}`;
}

/** То же словами для TalkBack: «на 1 200 рублей больше, чем в ноябре» (процент не читается: он повторяет сумму). */
export function deltaSpoken(delta: Delta, than: string): string {
  if (delta.direction === 'same') return `как ${than}`;
  return `на ${formatRublesSpoken(delta.amount)} ${delta.direction === 'up' ? 'больше' : 'меньше'}, чем ${than}`;
}
