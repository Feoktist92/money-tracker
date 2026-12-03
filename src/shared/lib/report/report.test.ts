import { delta, shares, topWithRest } from './report';

describe('shares', () => {
  it('целые проценты, в сумме ровно 100', () => {
    for (const values of [
      [1, 1, 1],
      [1, 2, 3],
      [333, 333, 334],
      [7, 7, 7, 7, 7, 7, 7],
      [1, 99_999],
      [5, 1_000_000, 3],
    ]) {
      const result = shares(values);
      expect(result.reduce((a, b) => a + b, 0)).toBe(100);
      expect(result.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
    }
  });

  it('три равные доли: 34 + 33 + 33, лишний процент — первому', () => {
    expect(shares([100, 100, 100])).toEqual([34, 33, 33]);
  });

  it('обычные доли без округления', () => {
    expect(shares([50, 30, 20])).toEqual([50, 30, 20]);
  });

  it('наибольший остаток получает недостающий процент', () => {
    expect(shares([1, 2, 3])).toEqual([17, 33, 50]);
  });

  it('нулевой и пустой итог — нули', () => {
    expect(shares([0, 0])).toEqual([0, 0]);
    expect(shares([])).toEqual([]);
  });

  it('один элемент — 100, мелочь рядом с большим — 0 и 100', () => {
    expect(shares([42])).toEqual([100]);
    expect(shares([1, 1_000_000])).toEqual([0, 100]);
  });

  it('порядок значений сохраняется', () => {
    expect(shares([10, 90])).toEqual([10, 90]);
    expect(shares([90, 10])).toEqual([90, 10]);
  });
});

describe('topWithRest', () => {
  const items = [500, 300, 100, 60, 30, 10].map((total, index) => ({ total, id: index }));

  it('не больше limit — все элементы, остатка нет', () => {
    expect(topWithRest(items, 6)).toEqual({ top: items, rest: null });
    expect(topWithRest(items, 10).rest).toBeNull();
    expect(topWithRest([], 6)).toEqual({ top: [], rest: null });
  });

  it('больше limit — первые limit и остальные одним итогом с числом элементов', () => {
    const result = topWithRest(items, 3);
    expect(result.top.map((i) => i.id)).toEqual([0, 1, 2]);
    expect(result.rest).toEqual({ total: 100, count: 3 });
  });

  it('исходный массив не меняется', () => {
    const copy = [...items];
    topWithRest(items, 2);
    expect(items).toEqual(copy);
  });
});

describe('delta', () => {
  it('больше, меньше, поровну', () => {
    expect(delta(1200, 1000)).toEqual({ amount: 200, percent: 20, direction: 'up' });
    expect(delta(800, 1000)).toEqual({ amount: -200, percent: -20, direction: 'down' });
    expect(delta(1000, 1000)).toEqual({ amount: 0, percent: 0, direction: 'same' });
  });

  it('в прошлом ничего не было: процент не определён', () => {
    expect(delta(500, 0)).toEqual({ amount: 500, percent: null, direction: 'up' });
    expect(delta(0, 0)).toEqual({ amount: 0, percent: null, direction: 'same' });
  });

  it('ушло всё: −100%', () => {
    expect(delta(0, 400)).toEqual({ amount: -400, percent: -100, direction: 'down' });
  });

  it('половины процента округляются симметрично: +1,5% → +2%, −1,5% → −2%', () => {
    expect(delta(10_150, 10_000).percent).toBe(2);
    expect(delta(9_850, 10_000).percent).toBe(-2);
    expect(delta(10_050, 10_000).percent).toBe(1);
    expect(delta(9_950, 10_000).percent).toBe(-1);
  });

  it('ничтожное изменение: процент 0, а направление не «поровну»; −0 не появляется', () => {
    expect(delta(100_100, 100_000)).toEqual({ amount: 100, percent: 0, direction: 'up' });
    expect(delta(99_900, 100_000)).toEqual({ amount: -100, percent: 0, direction: 'down' });
    expect(Object.is(delta(99_900, 100_000).percent, -0)).toBe(false);
  });

  it('процент округляется до целого', () => {
    expect(delta(1001, 1000).percent).toBe(0);
    expect(delta(1005, 1000).percent).toBe(1);
    expect(delta(2, 3).percent).toBe(-33);
  });
});
