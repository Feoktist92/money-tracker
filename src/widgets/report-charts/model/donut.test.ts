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
