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
 * Дуги кольца для сегментов: длина пропорциональна значению, начало — сразу после предыдущей. Нулевые сегменты не
 * рисуются; ненулевой не короче `MIN_ARC_SHARE` окружности. Зазор между дугами `gap` вычитается из длины (дуга не
 * становится короче одной точки). Нулевой итог — пустой список (рисуется только трек).
 */
export function donutArcs(segments: readonly DonutSegment[], circumference: number, gap: number): DonutArc[] {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  if (total <= 0) return [];
  const arcs: DonutArc[] = [];
  let start = 0;
  for (const segment of segments) {
    if (segment.value <= 0) continue;
    const share = Math.max(segment.value / total, MIN_ARC_SHARE);
    const full = share * circumference;
    // единственный сегмент — сплошное кольцо без зазора
    const length = segments.filter((s) => s.value > 0).length === 1 ? full : Math.max(full - gap, 1);
    arcs.push({ color: segment.color, length, start });
    start += full;
  }
  return arcs;
}
