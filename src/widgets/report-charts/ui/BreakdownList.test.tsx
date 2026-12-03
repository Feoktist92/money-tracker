import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { delta } from '@/shared/lib/report';

import { type BreakdownRow, BreakdownList } from './BreakdownList';

const NB = '\u00A0';
const row = (patch: Partial<BreakdownRow> = {}): BreakdownRow => ({
  key: 'food',
  title: 'Продукты',
  subtitle: '3 операции',
  marker: '#111111',
  icon: { name: 'shopping-basket', tile: '#eee', strong: '#333' },
  amount: 420_000,
  share: 34,
  delta: delta(420_000, 300_000),
  spoken: 'Продукты: 4 200 рублей, 34 процента',
  ...patch,
});

function mount(rows: BreakdownRow[], type: 'expense' | 'income' = 'expense') {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<BreakdownList rows={rows} type={type} />);
  });
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).join(''));
  return { tree, texts };
}

describe('BreakdownList', () => {
  it('название, число операций, сумма, доля и изменение', () => {
    const { texts } = mount([row()]);
    const all = texts().join('|');
    expect(all).toContain('Продукты');
    expect(all).toContain('3 операции');
    expect(all).toContain(`4${NB}200${NB}₽`);
    expect(all).toContain('34%');
    expect(all).toContain(`+1${NB}200${NB}₽`);
  });

  it('без изменений и без дельты изменение не показывается', () => {
    expect(
      mount([row({ delta: delta(5, 5) })])
        .texts()
        .join('|'),
    ).not.toContain('·');
    expect(
      mount([row({ delta: null })])
        .texts()
        .join('|'),
    ).not.toContain('·');
  });

  it('строка с onPress — кнопка со своей подписью, без — одна читаемая единица', () => {
    const onPress = jest.fn();
    const { tree } = mount([row({ onPress }), row({ key: 'cafe', title: 'Кафе', spoken: 'Кафе: 100 рублей' })]);
    const button = tree.root.findAll(
      (n) =>
        n.props.accessibilityLabel === 'Продукты: 4 200 рублей, 34 процента' && typeof n.props.onPress === 'function',
    )[0]!;
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    const plain = tree.root.findAll((n) => n.props.accessibilityLabel === 'Кафе: 100 рублей');
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.every((n) => typeof n.props.onPress !== 'function')).toBe(true);
  });

  it('тег без значка: значка нет', () => {
    const { tree } = mount([row({ icon: undefined, title: '#еда', key: 'tag' })]);
    expect(tree.root.findAll((n) => n.props.name === 'shopping-basket')).toHaveLength(0);
  });
});
