import { donutArcs, MIN_ARC_SHARE } from './donut';

const CIRC = 1000;

describe('donutArcs', () => {
  it('длина пропорциональна значению, дуги идут подряд от верхней точки', () => {
    const arcs = donutArcs(
      [
        { value: 50, color: 'a' },
        { value: 30, color: 'b' },
        { value: 20, color: 'c' },
      ],
      CIRC,
      0,
    );
    expect(arcs.map((a) => [a.color, a.length, a.start])).toEqual([
      ['a', 500, 0],
      ['b', 300, 500],
      ['c', 200, 800],
    ]);
  });

  it('зазор вычитается из длины, начала не сдвигаются', () => {
    const arcs = donutArcs(
      [
        { value: 50, color: 'a' },
        { value: 50, color: 'b' },
      ],
      CIRC,
      10,
    );
    expect(arcs).toEqual([
      { color: 'a', length: 490, start: 0 },
      { color: 'b', length: 490, start: 500 },
    ]);
  });

  it('нулевые сегменты не рисуются', () => {
    const arcs = donutArcs(
      [
        { value: 0, color: 'a' },
        { value: 10, color: 'b' },
        { value: 0, color: 'c' },
      ],
      CIRC,
      10,
    );
    expect(arcs.map((a) => a.color)).toEqual(['b']);
  });

  it('единственный сегмент — сплошное кольцо без зазора', () => {
    expect(donutArcs([{ value: 7, color: 'a' }], CIRC, 10)).toEqual([{ color: 'a', length: CIRC, start: 0 }]);
  });

  it('мелкий сегмент не короче минимальной доли окружности', () => {
    const arcs = donutArcs(
      [
        { value: 1_000_000, color: 'big' },
        { value: 1, color: 'tiny' },
      ],
      CIRC,
      0,
    );
    expect(arcs[1]!.length).toBe(MIN_ARC_SHARE * CIRC);
  });

  it('несколько мелких сегментов: дуги не выходят за окружность и не наезжают на начало первой', () => {
    // аренда и пять копеечных категорий: каждая мелкая поднимается до минимума, крупная отдаёт им место
    const segments = [
      { value: 970_000, color: 'rent' },
      ...[1, 2, 3, 4, 5].map((n) => ({ value: 600 + n, color: `tiny${n}` })),
    ];
    const gap = 2;
    const arcs = donutArcs(segments, CIRC, gap);
    const last = arcs.at(-1)!;
    expect(last.start + last.length + gap).toBeLessThanOrEqual(CIRC + 1e-9);
    // дуги идут встык: начало следующей не раньше конца предыдущей
    for (let i = 1; i < arcs.length; i += 1) {
      expect(arcs[i]!.start).toBeGreaterThanOrEqual(arcs[i - 1]!.start + arcs[i - 1]!.length - 1e-9);
    }
    // мелкие всё ещё видны (не короче минимальной доли за вычетом зазора)
    expect(arcs.slice(1).every((arc) => arc.length >= MIN_ARC_SHARE * CIRC - gap - 1e-9)).toBe(true);
  });

  it('сумма начал и длин всегда укладывается в окружность на любых наборах', () => {
    const sets = [
      [1, 1, 1, 1, 1, 1],
      [1_000_000, 1, 1, 1, 1, 1, 1, 1],
      [50, 30, 10, 5, 3, 2],
      [999, 1],
      [1, 1],
    ];
    for (const values of sets) {
      const arcs = donutArcs(
        values.map((value, i) => ({ value, color: `c${i}` })),
        CIRC,
        2,
      );
      const last = arcs.at(-1)!;
      expect(last.start + last.length).toBeLessThanOrEqual(CIRC + 1e-9);
    }
  });

  it('больше мелких сегментов, чем помещается на минимумах: окружность делится поровну', () => {
    const segments = Array.from({ length: 150 }, (_, i) => ({ value: 1, color: `c${i}` }));
    const arcs = donutArcs(segments, CIRC, 0);
    expect(arcs).toHaveLength(150);
    const last = arcs.at(-1)!;
    expect(last.start + last.length).toBeCloseTo(CIRC, 6);
  });

  it('нулевой итог и пустой список — нет дуг', () => {
    expect(donutArcs([], CIRC, 5)).toEqual([]);
    expect(donutArcs([{ value: 0, color: 'a' }], CIRC, 5)).toEqual([]);
  });

  it('дуга не короче одной точки даже при большом зазоре', () => {
    const arcs = donutArcs(
      [
        { value: 1, color: 'a' },
        { value: 99, color: 'b' },
      ],
      100,
      50,
    );
    expect(arcs[0]!.length).toBeGreaterThanOrEqual(1);
  });
});
