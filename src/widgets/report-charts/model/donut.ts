export interface DonutSegment {
  value: number;
  color: string;
}

export interface DonutArc {
  color: string;
  /** Длина дуги вдоль окружности. */
  length: number;
  /** Сдвиг начала дуги от верхней точки по часовой стрелке. */
  start: number;
}

/** Минимальная доля окружности для ненулевого сегмента: иначе мелкая категория исчезла бы с диаграммы. */
export const MIN_ARC_SHARE = 0.01;

/**
 * Доли окружности для значений: пропорциональны значению, но ненулевая не меньше `MIN_ARC_SHARE`. Недостающее мелким
 * забирается у крупных пропорционально их размеру, поэтому сумма долей всегда ровно 1 и дуги не наезжают друг на друга
 * (иначе последний сегмент рисовался бы поверх начала первого).
 */
function arcShares(values: readonly number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  const raw = values.map((value) => value / total);
  const smallCount = raw.filter((share) => share < MIN_ARC_SHARE).length;
  const bigTotal = raw.filter((share) => share >= MIN_ARC_SHARE).reduce((sum, share) => sum + share, 0);
  const budget = 1 - smallCount * MIN_ARC_SHARE;
  // слишком много мелких сегментов (на минимумах не умещаются): делим окружность поровну между всеми
  if (budget <= 0 || bigTotal === 0) return values.map(() => 1 / values.length);
  return raw.map((share) => (share < MIN_ARC_SHARE ? MIN_ARC_SHARE : (share / bigTotal) * budget));
}

/**
 * Дуги кольца для сегментов: длина пропорциональна значению, начало — сразу после предыдущей. Нулевые сегменты не
 * рисуются; ненулевой не короче `MIN_ARC_SHARE` окружности (за счёт крупных). Зазор между дугами `gap` вычитается из
 * длины (дуга не становится короче одной точки). Нулевой итог — пустой список (рисуется только трек).
 */
export function donutArcs(segments: readonly DonutSegment[], circumference: number, gap: number): DonutArc[] {
  const visible = segments.filter((segment) => segment.value > 0);
  if (visible.length === 0) return [];
  const shares = arcShares(visible.map((segment) => segment.value));
  const arcs: DonutArc[] = [];
  let start = 0;
  visible.forEach((segment, index) => {
    const full = shares[index]! * circumference;
    // единственный сегмент — сплошное кольцо без зазора
    const length = visible.length === 1 ? full : Math.max(full - gap, 1);
    arcs.push({ color: segment.color, length, start });
    start += full;
  });
  return arcs;
}
