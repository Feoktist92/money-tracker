import type { CategoryTotal, PeriodTotals, TagTotal } from '@/entities/transaction';
import { delta } from '@/shared/lib/report';

import { categoryRows, donutSegments, monthBars, monthWindow, tagRows } from './reportModel';

const palette = { segments: ['#s0', '#s1', '#s2', '#s3', '#s4'], rest: '#rest' };
const colorOf = (key: string) => ({ tile: `tile-${key}`, fill: `fill-${key}`, strong: `strong-${key}` });
const cat = (id: string | null, name: string, total: number, count = 1): CategoryTotal => ({
  categoryId: id,
  name,
  icon: 'shopping-basket',
  color: 'violet',
  total,
  count,
});

describe('categoryRows', () => {
  const categories = [
    cat('food', 'Продукты', 420_000, 3),
    cat('cafe', 'Кафе', 300_000),
    cat('bus', 'Транспорт', 280_000),
  ];
  const rows = (patch: Partial<Parameters<typeof categoryRows>[0]> = {}) =>
    categoryRows({
      categories,
      previous: [cat('food', 'Продукты', 300_000), cat('cafe', 'Кафе', 300_000)],
      type: 'expense',
      than: 'в ноябре',
      palette,
      colorOf,
      onOpen: jest.fn(),
      ...patch,
    });

  it('порядок как у категорий, доли в сумме 100, маркеры по палитре, число операций', () => {
    const result = rows();
    expect(result.map((r) => [r.title, r.share, r.marker, r.subtitle])).toEqual([
      ['Продукты', 42, '#s0', '3 операции'],
      ['Кафе', 30, '#s1', '1 операция'],
      ['Транспорт', 28, '#s2', '1 операция'],
    ]);
    expect(result.reduce((sum, r) => sum + r.share, 0)).toBe(100);
  });

  it('изменение к прошлому периоду по каждой категории; новой категории нет в прошлом — всё как рост', () => {
    const result = rows();
    expect(result[0]!.delta).toEqual(delta(420_000, 300_000));
    expect(result[1]!.delta).toMatchObject({ direction: 'same' });
    expect(result[2]!.delta).toEqual(delta(280_000, 0));
  });

  it('подпись для TalkBack: сумма словами, доля, операции, изменение', () => {
    expect(rows()[0]!.spoken).toBe(
      'Продукты: 4 200 рублей, 42 процента, 3 операции, на 1 200 рублей больше, чем в ноябре',
    );
    expect(rows()[1]!.spoken).toBe('Кафе: 3 000 рублей, 30 процентов, 1 операция, как в ноябре');
  });

  it('значок в цветах категории по теме', () => {
    expect(rows()[0]!.icon).toEqual({ name: 'shopping-basket', tile: 'tile-violet', strong: 'strong-violet' });
  });

  it('расходная категория нажимается и отдаёт свой id; доходная и «без категории» — нет', () => {
    const onOpen = jest.fn();
    const result = rows({ onOpen });
    result[0]!.onPress!();
    expect(onOpen).toHaveBeenCalledWith('food');
    expect(rows({ type: 'income' }).every((r) => r.onPress === undefined)).toBe(true);
    const withNone = rows({ categories: [cat(null, 'Без категории', 100)], previous: [] });
    expect(withNone[0]).not.toHaveProperty('onPress');
    expect(withNone[0]!.key).toBe('none');
  });

  it('шестая и дальше категории получают цвет «Остальные»', () => {
    const many = Array.from({ length: 8 }, (_, i) => cat(`c${i}`, `К${i}`, 1000 - i));
    const result = categoryRows({
      categories: many,
      previous: [],
      type: 'expense',
      than: 'x',
      palette,
      colorOf,
      onOpen: jest.fn(),
    });
    expect(result.map((r) => r.marker)).toEqual([...palette.segments, '#rest', '#rest', '#rest']);
  });

  it('категории, которых в этом периоде нет, идут в конце строкой с нулём и изменением; сумма изменений сходится с итогом', () => {
    const result = rows({
      categories: [cat('food', 'Продукты', 420_000), cat('cafe', 'Кафе', 100_000)],
      previous: [cat('food', 'Продукты', 300_000), cat('bus', 'Транспорт', 50_000)],
    });
    expect(result.map((r) => r.title)).toEqual(['Продукты', 'Кафе', 'Транспорт']);
    const gone = result[2]!;
    expect(gone).toMatchObject({
      key: 'gone-bus',
      amount: 0,
      share: 0,
      marker: 'transparent',
      subtitle: 'В этом периоде не было',
    });
    expect(gone.delta).toEqual(delta(0, 50_000));
    expect(gone.spoken).toBe('Транспорт: в этом периоде не было, на 500 рублей меньше, чем в ноябре');
    // изменения строк равны изменению итога: (+1 200) + (+1 000) + (−500) = 570 000 − 350 000
    const sum = result.reduce((acc, r) => acc + (r.delta?.amount ?? 0), 0);
    expect(sum).toBe(520_000 - 350_000);
  });

  it('исчезнувшая расходная категория нажимается, у дохода — нет; доли считаются только по текущим', () => {
    const onOpen = jest.fn();
    const result = rows({
      categories: [cat('food', 'Продукты', 100)],
      previous: [cat('bus', 'Транспорт', 50)],
      onOpen,
    });
    result[1]!.onPress!();
    expect(onOpen).toHaveBeenCalledWith('bus');
    expect(result[0]!.share).toBe(100);
    expect(rows({ type: 'income', categories: [], previous: [cat('bus', 'Транспорт', 50)] })[0]).not.toHaveProperty(
      'onPress',
    );
  });

  it('нет категорий и нет прошлого — нет строк', () => {
    expect(rows({ categories: [], previous: [] })).toEqual([]);
  });
});

describe('donutSegments', () => {
  it('до пяти категорий — каждая своим сегментом, без «Остальных»', () => {
    const segments = donutSegments([cat('a', 'A', 300), cat('b', 'B', 200)], palette);
    expect(segments).toEqual([
      { value: 300, color: '#s0' },
      { value: 200, color: '#s1' },
    ]);
  });

  it('больше пяти — пять сегментов и «Остальные» суммой хвоста', () => {
    const many = Array.from({ length: 9 }, (_, i) => cat(`c${i}`, `К${i}`, 100 - i));
    const segments = donutSegments(many, palette);
    expect(segments).toHaveLength(6);
    // девять категорий 100…92: хвост — четыре последних (95…92)
    expect(segments[5]).toEqual({ value: 95 + 94 + 93 + 92, color: '#rest' });
    expect(segments.slice(0, 5).map((s) => s.color)).toEqual(palette.segments);
  });

  it('сумма сегментов равна сумме категорий', () => {
    const many = Array.from({ length: 9 }, (_, i) => cat(`c${i}`, `К${i}`, 100 - i));
    expect(donutSegments(many, palette).reduce((s, x) => s + x.value, 0)).toBe(many.reduce((s, x) => s + x.total, 0));
  });
});

describe('tagRows', () => {
  const tag = (id: string | null, name: string | null, total: number, count = 1): TagTotal => ({
    tagId: id,
    name,
    total,
    count,
  });

  it('«#название», доля от общего итога, «Без тега» отдельной строкой', () => {
    const rows = tagRows({
      tags: [tag('t1', 'еда', 500), tag('t2', 'дом', 300), tag(null, null, 50)],
      overall: 700,
    });
    expect(rows.map((r) => [r.title, r.share])).toEqual([
      ['#еда', 71],
      ['#дом', 43],
      ['Без тега', 7],
    ]);
    expect(rows.every((r) => r.delta === null)).toBe(true);
  });

  it('доли тегов могут в сумме превышать 100% (операция в нескольких тегах)', () => {
    const rows = tagRows({ tags: [tag('a', 'а', 700), tag('b', 'б', 700)], overall: 700 });
    expect(rows.reduce((s, r) => s + r.share, 0)).toBe(200);
  });

  it('подпись для TalkBack и нулевой итог', () => {
    expect(tagRows({ tags: [tag('t1', 'еда', 124_000, 2)], overall: 124_000 })[0]!.spoken).toBe(
      '#еда: 1 240 рублей, 100 процентов, 2 операции',
    );
    expect(tagRows({ tags: [tag('t1', 'еда', 0)], overall: 0 })[0]!.share).toBe(0);
  });

  it('у тегов маркера нет: кольца для тегов нет, а цвета палитры совпали бы с категориями', () => {
    const rows = tagRows({
      tags: [
        tag('t1', 'еда', 500),
        tag(null, null, 50),
        ...Array.from({ length: 6 }, (_, i) => tag(`t${i + 2}`, `т${i}`, 10)),
      ],
      overall: 700,
    });
    expect(rows.every((r) => r.marker === null)).toBe(true);
  });
});

describe('monthWindow', () => {
  it('выбран один из последних шести — окно кончается текущим периодом, выбор окно не сдвигает', () => {
    const expected = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    expect(monthWindow('2026-12', '2026-12')).toEqual(expected);
    expect(monthWindow('2026-10', '2026-12')).toEqual(expected);
    expect(monthWindow('2026-07', '2026-12')).toEqual(expected);
  });

  it('выбран период давнее — окно кончается им', () => {
    expect(monthWindow('2026-06', '2026-12')).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
    ]);
  });

  it('закреплённый конец окна: выбранный период в нём — окно не меняется', () => {
    // ушли далеко назад: окно [2025-11 … 2026-04]; нажали столбец 2026-01 — окно остаётся
    expect(monthWindow('2026-01', '2026-12', 6, '2026-04')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ]);
  });

  it('закреплённое окно не содержит выбранный период — окно по правилу (выбор сдвигает его)', () => {
    expect(monthWindow('2025-06', '2026-12', 6, '2026-04')[5]).toBe('2025-06');
    expect(monthWindow('2026-12', '2026-12', 6, '2026-04')[5]).toBe('2026-12');
  });

  it('через границу года и другой размер окна', () => {
    expect(monthWindow('2026-02', '2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('monthBars', () => {
  const months: PeriodTotals[] = [
    { period: '2026-10', expense: 1_200_000, income: 5_000_000 },
    { period: '2026-11', expense: 0, income: 100 },
    { period: '2026-12', expense: 500, income: 0 },
    { period: '2026-09', expense: 0, income: 0 },
  ];
  const result = monthBars({
    months,
    selected: '2026-12',
    labelOf: (p) => `м${p.slice(5)}`,
    titleOf: (p) => `Период ${p}`,
  });

  it('подписи, выбранный период и суммы как есть', () => {
    expect(result.map((b) => [b.period, b.label, b.selected])).toEqual([
      ['2026-10', 'м10', false],
      ['2026-11', 'м11', false],
      ['2026-12', 'м12', true],
      ['2026-09', 'м09', false],
    ]);
    expect(result[0]).toMatchObject({ expense: 1_200_000, income: 5_000_000 });
  });

  it('озвучивание: суммы словами, «нет» для нуля, «операций нет» для пустого периода', () => {
    expect(result[0]!.spoken).toBe('Период 2026-10: расходы 12 000 рублей, доходы 50 000 рублей');
    expect(result[1]!.spoken).toBe('Период 2026-11: расходов нет, доходы 1 рубль');
    expect(result[2]!.spoken).toBe('Период 2026-12: расходы 5 рублей, доходов нет');
    expect(result[3]!.spoken).toBe('Период 2026-09: операций нет');
  });
});
