import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import type { HistoryRow } from '@/entities/transaction';

import { OperationRow } from './TransactionRow';

const NB = '\u00A0';
const row: HistoryRow = {
  id: 'tx1',
  type: 'expense',
  amount: 124000,
  toAmount: null,
  date: '2026-10-28',
  note: 'Пятёрочка',
  fromAccount: { id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' },
  toAccount: null,
  category: { id: 'food', name: 'Продукты', icon: 'shopping-basket', color: 'violet' },
  tags: [{ id: 't1', name: 'еда' }],
};

describe('OperationRow', () => {
  it('название, подпись с комментарием и тегами, сумма; одна читаемая целиком единица для TalkBack', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<OperationRow row={row} today="2026-10-30" />);
    });
    expect(tree.root.findAllByType(Text).map((n) => String(n.props.children))).toEqual([
      'Продукты',
      'Основная · Пятёрочка · #еда',
      `−1${NB}240${NB}₽`,
    ]);
    const labelled = tree.root.findAll(
      (n) => n.props.accessible === true && typeof n.props.accessibilityLabel === 'string',
    );
    // составной View и его хост несут одни и те же свойства: считаем уникальные подписи
    const labels = [...new Set(labelled.map((n) => n.props.accessibilityLabel as string))];
    expect(labels).toHaveLength(1);
    expect(labels[0]).toContain('Продукты, Основная, расход 1 240 рублей');
  });

  it('не нажимается и не свайпается: ни onPress, ни действий', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<OperationRow row={row} today="2026-10-30" />);
    });
    expect(tree.root.findAll((n) => typeof n.props.onPress === 'function')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.accessibilityActions !== undefined)).toHaveLength(0);
  });
});
