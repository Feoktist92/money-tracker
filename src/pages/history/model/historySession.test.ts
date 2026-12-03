import type { HistoryRow } from '@/entities/transaction';

import { editFromRow, sessionFromRow } from './historySession';

const party = (id: string, name: string) => ({ id, name, icon: 'house', color: 'violet' });
const row = (patch: Partial<HistoryRow>): HistoryRow => ({
  id: 'tx1',
  type: 'expense',
  amount: 124000,
  toAmount: null,
  date: '2026-10-28',
  note: 'Пятёрочка',
  fromAccount: party('main', 'Основная'),
  toAccount: null,
  category: party('food', 'Продукты'),
  tags: [],
  ...patch,
});

describe('sessionFromRow', () => {
  it('расход, доход и перевод собираются в те же сессии, что и при записи', () => {
    expect(sessionFromRow(row({}))).toEqual({
      type: 'expense',
      account: { id: 'main', name: 'Основная' },
      category: { id: 'food', name: 'Продукты' },
    });
    expect(
      sessionFromRow(
        row({
          type: 'income',
          fromAccount: null,
          toAccount: party('main', 'Основная'),
          category: party('s', 'Зарплата'),
        }),
      ),
    ).toEqual({ type: 'income', category: { id: 's', name: 'Зарплата' }, account: { id: 'main', name: 'Основная' } });
    expect(sessionFromRow(row({ type: 'transfer', category: null, toAccount: party('sav', 'Накопления') }))).toEqual({
      type: 'transfer',
      from: { id: 'main', name: 'Основная' },
      to: { id: 'sav', name: 'Накопления' },
    });
  });

  it('повреждённые данные (нет счёта или категории) — null, править нельзя', () => {
    expect(sessionFromRow(row({ category: null }))).toBeNull();
    expect(sessionFromRow(row({ fromAccount: null }))).toBeNull();
    expect(sessionFromRow(row({ type: 'income', toAccount: null }))).toBeNull();
    expect(sessionFromRow(row({ type: 'transfer', category: null, toAccount: null }))).toBeNull();
  });
});

describe('editFromRow', () => {
  it('id, дата операции, сегодня, сумма выражением и комментарий', () => {
    expect(editFromRow(row({}), '2026-10-30')).toEqual({
      id: 'tx1',
      date: '2026-10-28',
      today: '2026-10-30',
      expression: '1240',
      note: 'Пятёрочка',
      tagIds: [],
    });
  });

  it('копейки и пустой комментарий', () => {
    expect(editFromRow(row({ amount: 12050, note: null }), '2026-10-30')).toMatchObject({
      expression: '120,5',
      note: '',
    });
  });

  it('дата берётся у операции, а не равна сегодняшней', () => {
    expect(editFromRow(row({ date: '2025-12-31' }), '2026-10-30')).toMatchObject({
      date: '2025-12-31',
      today: '2026-10-30',
    });
  });
});
