import type { HistoryRow } from '@/entities/transaction';

import { dayTotalText, rowView } from './rowView';

const NB = '\u00A0';
const MINUS = '−';
const TODAY = '2026-10-30';

const party = (id: string, name: string) => ({ id, name, icon: 'house', color: 'violet' });
const base = (patch: Partial<HistoryRow>): HistoryRow => ({
  id: 't',
  type: 'expense',
  amount: 124000,
  toAmount: null,
  date: '2026-10-30',
  note: null,
  fromAccount: party('a', 'Основная'),
  toAccount: null,
  category: party('c', 'Продукты'),
  tags: [],
  ...patch,
});

describe('rowView', () => {
  it('расход: категория, счёт, сумма со знаком «минус»', () => {
    expect(rowView(base({}), TODAY)).toMatchObject({
      title: 'Продукты',
      subtitle: 'Основная',
      amountText: `${MINUS}1${NB}240${NB}₽`,
      tone: 'expense',
    });
  });

  it('комментарий добавляется во вторую строку через « · », пробелы по краям обрезаются', () => {
    expect(rowView(base({ note: '  Пятёрочка ' }), TODAY).subtitle).toBe('Основная · Пятёрочка');
    expect(rowView(base({ note: '   ' }), TODAY).subtitle).toBe('Основная');
  });

  it('теги идут после комментария через « · » с «#», TalkBack читает их без «#»', () => {
    const tags = [
      { id: 't2', name: 'дом' },
      { id: 't1', name: 'еда' },
    ];
    const view = rowView(base({ note: 'Пятёрочка', tags }), TODAY);
    expect(view.subtitle).toBe('Основная · Пятёрочка · #дом #еда');
    expect(view.label).toContain('комментарий: Пятёрочка, теги: дом, еда');
    expect(rowView(base({ tags }), TODAY).subtitle).toBe('Основная · #дом #еда');
  });

  it('без тегов во второй строке и подписи ничего лишнего', () => {
    const view = rowView(base({}), TODAY);
    expect(view.subtitle).toBe('Основная');
    expect(view.label).not.toContain('теги');
  });

  it('доход: «+» и счёт-получатель', () => {
    const view = rowView(
      base({
        type: 'income',
        amount: 5_000_000,
        fromAccount: null,
        toAccount: party('a', 'Основная'),
        category: party('s', 'Зарплата'),
      }),
      TODAY,
    );
    expect(view).toMatchObject({
      title: 'Зарплата',
      subtitle: 'Основная',
      amountText: `+50${NB}000${NB}₽`,
      tone: 'income',
    });
  });

  it('перевод: «Перевод», счёт → счёт, сумма без знака', () => {
    const view = rowView(
      base({ type: 'transfer', amount: 100_000, category: null, toAccount: party('b', 'Накопления') }),
      TODAY,
    );
    expect(view).toMatchObject({
      title: 'Перевод',
      subtitle: 'Основная → Накопления',
      amountText: `1${NB}000${NB}₽`,
      tone: 'transfer',
    });
  });

  it('копейки показываются, если есть', () => {
    expect(rowView(base({ amount: 12050 }), TODAY).amountText).toBe(`${MINUS}120,50${NB}₽`);
  });

  it('нет категории или счёта (данные повреждены) — запасные названия, без падения', () => {
    expect(rowView(base({ category: null, fromAccount: null }), TODAY)).toMatchObject({
      title: 'Расход',
      subtitle: '',
    });
    expect(rowView(base({ type: 'income', category: null, fromAccount: null }), TODAY).title).toBe('Доход');
    expect(
      rowView(base({ type: 'transfer', category: null, fromAccount: null, toAccount: null }), TODAY).subtitle,
    ).toBe('? → ?');
  });

  it('подпись для TalkBack: название, счёт, вид и сумма словами, день, комментарий', () => {
    expect(rowView(base({ note: 'Пятёрочка' }), TODAY).label).toBe(
      'Продукты, Основная, расход 1 240 рублей, Сегодня, 30 октября, комментарий: Пятёрочка',
    );
    expect(rowView(base({ amount: 10100, date: '2026-10-28' }), TODAY).label).toBe(
      'Продукты, Основная, расход 101 рубль, 28 октября, ср',
    );
  });

  it.each([
    [100, '1 рубль'],
    [200, '2 рубля'],
    [500, '5 рублей'],
    [1100, '11 рублей'],
    [2100, '21 рубль'],
    [11100, '111 рублей'],
    [150, '1,50 рубля'],
  ])('сумма %p коп. озвучивается «%s»', (amount, spokenAmount) => {
    expect(rowView(base({ amount }), TODAY).label).toContain(`расход ${spokenAmount}`);
  });
});

describe('dayTotalText', () => {
  it('со знаком; нет итога — null', () => {
    expect(dayTotalText(400_000)).toBe(`+4${NB}000${NB}₽`);
    expect(dayTotalText(-30_000)).toBe(`${MINUS}300${NB}₽`);
    expect(dayTotalText(0)).toBe(`0${NB}₽`);
    expect(dayTotalText(null)).toBeNull();
  });
});
