import type { HistoryParty, HistoryRow } from './history';
import { activeFilterCount, ALL_TIME, EMPTY_FILTER, filterRows, type HistoryFilter } from './historyFilter';

const party = (id: string, name: string): HistoryParty => ({ id, name, icon: 'wallet', color: 'violet' });
const MAIN = party('a1', 'Основная');
const SAVINGS = party('a2', 'Накопления');
const FOOD = party('c1', 'Продукты');
const CAFE = party('c2', 'Кафе');
const SALARY = party('c3', 'Зарплата');

const row = (patch: Partial<HistoryRow> & Pick<HistoryRow, 'id'>): HistoryRow => ({
  type: 'expense',
  amount: 100,
  toAmount: null,
  date: '2026-10-05',
  note: null,
  fromAccount: MAIN,
  toAccount: null,
  category: FOOD,
  tags: [],
  ...patch,
});

const EAT = { id: 't1', name: 'еда' };
const HOME = { id: 't2', name: 'дом' };

const rows: HistoryRow[] = [
  row({ id: 'food', amount: 124000, note: 'Пятёрочка, молоко', tags: [EAT, HOME] }),
  row({ id: 'cafe', amount: 35050, category: CAFE, note: 'Кофе Ёлка', tags: [EAT] }),
  row({ id: 'salary', type: 'income', amount: 5_000_000, fromAccount: null, toAccount: MAIN, category: SALARY }),
  row({ id: 'move', type: 'transfer', amount: 100_000, fromAccount: MAIN, toAccount: SAVINGS, category: null }),
];

const ids = (found: readonly HistoryRow[]) => found.map((r) => r.id);
const filter = (patch: Partial<HistoryFilter>): HistoryFilter => ({ ...EMPTY_FILTER, ...patch });

describe('filterRows: без условий', () => {
  it('пустой запрос и пустой фильтр возвращают тот же массив', () => {
    expect(filterRows(rows, EMPTY_FILTER, '')).toBe(rows);
    expect(filterRows(rows, EMPTY_FILTER, '   ')).toBe(rows);
  });

  it('«за всё время» строки не отбирает: это условие периода, а не строки', () => {
    expect(filterRows(rows, filter({ allTime: true }), '')).toBe(rows);
  });
});

describe('filterRows: поиск', () => {
  it('по комментарию без учёта регистра и «е/ё»', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, 'ПЯТЕРОЧКА'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'елка'))).toEqual(['cafe']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'ёлка'))).toEqual(['cafe']);
  });

  it('по названию категории и счёта (у перевода — оба счёта)', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, 'зарпл'))).toEqual(['salary']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'накоп'))).toEqual(['move']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'основная'))).toEqual(['food', 'cafe', 'salary', 'move']);
  });

  it('по сумме: рубли и рубли с копейками, точка как запятая', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, '1240'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '350,5'))).toEqual(['cafe']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '350.50'))).toEqual(['cafe']);
  });

  it('несколько слов — операция должна содержать все', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, 'кофе кафе'))).toEqual(['cafe']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'кофе молоко'))).toEqual([]);
  });

  it('по названию тега, с «#» или без', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, 'дом'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, 'еда'))).toEqual(['food', 'cafe']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '#еда'))).toEqual(['food', 'cafe']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '##дом'))).toEqual(['food']);
  });

  it('ищется то, что видно в строке списка: сумма со знаком «−»/«+» и «₽»', () => {
    expect(ids(filterRows(rows, EMPTY_FILTER, '\u22121240'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '-1240'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '+50000'))).toEqual(['salary']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '1240\u00A0₽'))).toEqual(['food']);
    expect(ids(filterRows(rows, EMPTY_FILTER, '1240₽'))).toEqual(['food']);
  });

  it('точка в комментарии остаётся точкой, а в сумме читается как запятая', () => {
    const withDot = [row({ id: 'street', amount: 100, note: 'ул. Ленина' }), ...rows];
    expect(ids(filterRows(withDot, EMPTY_FILTER, 'ул.'))).toEqual(['street']);
    expect(ids(filterRows(withDot, EMPTY_FILTER, '350.50'))).toEqual(['cafe']);
  });

  it('запрос из одних знаков («#», «−») ничего не отбирает: слов не осталось', () => {
    expect(filterRows(rows, EMPTY_FILTER, '# \u2212')).toBe(rows);
  });

  it('ничего не нашлось — пустой список', () => {
    expect(filterRows(rows, EMPTY_FILTER, 'такси')).toEqual([]);
  });
});

describe('filterRows: фильтры', () => {
  it('по типу', () => {
    expect(ids(filterRows(rows, filter({ type: 'expense' }), ''))).toEqual(['food', 'cafe']);
    expect(ids(filterRows(rows, filter({ type: 'income' }), ''))).toEqual(['salary']);
    expect(ids(filterRows(rows, filter({ type: 'transfer' }), ''))).toEqual(['move']);
  });

  it('по счёту: подходит и источник, и получатель', () => {
    expect(ids(filterRows(rows, filter({ accountIds: ['a2'] }), ''))).toEqual(['move']);
    expect(ids(filterRows(rows, filter({ accountIds: ['a1'] }), ''))).toEqual(['food', 'cafe', 'salary', 'move']);
    expect(ids(filterRows(rows, filter({ accountIds: ['a2', 'a1'] }), ''))).toHaveLength(4);
  });

  it('по категории: несколько вариантов сразу, переводы скрываются', () => {
    expect(ids(filterRows(rows, filter({ categoryIds: ['c2', 'c3'] }), ''))).toEqual(['cafe', 'salary']);
    expect(ids(filterRows(rows, filter({ categoryIds: ['c1', 'c2', 'c3'] }), ''))).not.toContain('move');
  });

  it('по тегам: подходит операция хотя бы с одним из выбранных, без тегов не подходят', () => {
    expect(ids(filterRows(rows, filter({ tagIds: ['t2'] }), ''))).toEqual(['food']);
    expect(ids(filterRows(rows, filter({ tagIds: ['t1'] }), ''))).toEqual(['food', 'cafe']);
    expect(ids(filterRows(rows, filter({ tagIds: ['t2', 't1'] }), ''))).toEqual(['food', 'cafe']);
    expect(ids(filterRows(rows, filter({ tagIds: ['нет'] }), ''))).toEqual([]);
  });

  it('по сумме включительно, можно задать одну границу', () => {
    expect(ids(filterRows(rows, filter({ amountMin: 124000 }), ''))).toEqual(['food', 'salary']);
    expect(ids(filterRows(rows, filter({ amountMax: 124000 }), ''))).toEqual(['food', 'cafe', 'move']);
    expect(ids(filterRows(rows, filter({ amountMin: 35050, amountMax: 124000 }), ''))).toEqual([
      'food',
      'cafe',
      'move',
    ]);
    expect(ids(filterRows(rows, filter({ amountMin: 124001, amountMax: 124999 }), ''))).toEqual([]);
  });

  it('условия складываются через «И», вместе с поиском', () => {
    expect(ids(filterRows(rows, filter({ type: 'expense', accountIds: ['a1'], amountMin: 100000 }), ''))).toEqual([
      'food',
    ]);
    expect(ids(filterRows(rows, filter({ type: 'expense' }), 'кофе'))).toEqual(['cafe']);
    expect(ids(filterRows(rows, filter({ type: 'income' }), 'кофе'))).toEqual([]);
  });
});

describe('activeFilterCount', () => {
  it('считает группы условий, а не значения', () => {
    expect(activeFilterCount(EMPTY_FILTER)).toBe(0);
    expect(activeFilterCount(filter({ type: 'income' }))).toBe(1);
    expect(activeFilterCount(filter({ accountIds: ['a1', 'a2'], categoryIds: ['c1'] }))).toBe(2);
    expect(activeFilterCount(filter({ tagIds: ['t1', 't2'] }))).toBe(1);
    expect(activeFilterCount(filter({ amountMin: 1 }))).toBe(1);
    expect(activeFilterCount(filter({ amountMin: 1, amountMax: 2 }))).toBe(1);
    expect(
      activeFilterCount({
        type: 'expense',
        accountIds: ['a1'],
        categoryIds: ['c1'],
        tagIds: ['t1'],
        amountMin: 1,
        amountMax: null,
        allTime: true,
      }),
    ).toBe(6);
  });
});

describe('ALL_TIME', () => {
  it('накрывает любые даты приложения', () => {
    expect('2026-10-05' >= ALL_TIME.start && '2026-10-05' < ALL_TIME.endExclusive).toBe(true);
    expect('1999-01-01' >= ALL_TIME.start && '2999-12-31' < ALL_TIME.endExclusive).toBe(true);
  });
});
