import type { Kopecks } from '../money';

/**
 * Доли в целых процентах, в сумме ровно 100 (метод наибольших остатков: недостающие проценты получают элементы с
 * наибольшей дробной частью, при равенстве — более ранние). Нулевой или пустой итог — все нули. Значения неотрицательные.
 */
export function shares(values: readonly Kopecks[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (value * 100) / total);
  const result = raw.map(Math.floor);
  let missing = 100 - result.reduce((sum, value) => sum + value, 0);
  const byRemainder = raw
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (missing <= 0) break;
    result[index]! += 1;
    missing -= 1;
  }
  return result;
}

export interface TopWithRest<T> {
  /** Крупнейшие элементы в исходном порядке (список уже отсортирован по убыванию). */
  top: T[];
  /** Всё остальное одним итогом; null — элементов не больше `limit`. */
  rest: { total: Kopecks; count: number } | null;
}

/** До `limit` крупнейших элементов и остальные одним итогом («Остальные» на диаграмме). Список — по убыванию суммы. */
export function topWithRest<T extends { total: Kopecks }>(items: readonly T[], limit: number): TopWithRest<T> {
  if (items.length <= limit) return { top: [...items], rest: null };
  const tail = items.slice(limit);
  return {
    top: items.slice(0, limit),
    rest: { total: tail.reduce((sum, item) => sum + item.total, 0), count: tail.length },
  };
}

export type Direction = 'up' | 'down' | 'same';

export interface Delta {
  /** current − previous в копейках. */
  amount: Kopecks;
  /** Изменение в целых процентах относительно прошлого; null — в прошлом ничего не было (процент не определён). */
  percent: number | null;
  direction: Direction;
}

/** Изменение суммы к прошлому периоду. */
export function delta(current: Kopecks, previous: Kopecks): Delta {
  const amount = current - previous;
  // округляется модуль, потом ставится знак: +1,5% → +2%, −1,5% → −2% (Math.round отрицательных половин округляет вверх)
  const percent = previous === 0 ? null : (amount < 0 ? -1 : 1) * Math.round((Math.abs(amount) / previous) * 100);
  return {
    amount,
    percent: percent === 0 ? 0 : percent,
    direction: amount > 0 ? 'up' : amount < 0 ? 'down' : 'same',
  };
}
