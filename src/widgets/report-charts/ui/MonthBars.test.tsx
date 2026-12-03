import { Text, View } from 'react-native';
import { act, create } from 'react-test-renderer';

import { type MonthBar, MonthBars } from './MonthBars';

const items: MonthBar[] = [
  {
    period: '2026-10',
    label: 'Окт',
    expense: 1000,
    income: 4000,
    selected: false,
    spoken: 'Октябрь: расходы 10 рублей, доходы 40 рублей',
  },
  {
    period: '2026-11',
    label: 'Ноя',
    expense: 2000,
    income: 0,
    selected: false,
    spoken: 'Ноябрь: расходы 20 рублей, доходов нет',
  },
  { period: '2026-12', label: 'Дек', expense: 0, income: 0, selected: true, spoken: 'Декабрь: операций нет' },
];

function mount(onSelect = jest.fn()) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<MonthBars items={items} height={100} onSelect={onSelect} />);
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  return { tree, button, onSelect };
}

/** Высоты столбцов колонки: [расход, доход]. */
const heights = (tree: ReturnType<typeof create>, period: string) => {
  const column = tree.root.findAll(
    (n) =>
      n.props.accessibilityLabel?.startsWith(items.find((i) => i.period === period)!.spoken.slice(0, 7)) &&
      n.props.onPress,
  )[0]!;
  const bars = column.findAll((n) => n.type === View && StyleHeight(n) !== undefined && StyleWidth(n) === 9);
  return bars.map((n) => StyleHeight(n));
};
const flat = (n: { props: { style?: unknown } }) => Object.assign({}, ...[n.props.style].flat(5).filter(Boolean));
const StyleHeight = (n: { props: { style?: unknown } }) => flat(n).height as number | undefined;
const StyleWidth = (n: { props: { style?: unknown } }) => flat(n).width as number | undefined;

describe('MonthBars', () => {
  it('колонка на период: подпись месяца, кнопка с озвучиванием и состоянием «выбран»', () => {
    const { tree, button } = mount();
    expect(tree.root.findAllByType(Text).map((n) => String(n.props.children))).toEqual(
      expect.arrayContaining(['Окт', 'Ноя', 'Дек', 'Расходы', 'Доходы']),
    );
    expect(button(items[2]!.spoken).props.accessibilityState).toEqual({ selected: true });
    expect(button(items[0]!.spoken).props.accessibilityState).toEqual({ selected: false });
  });

  it('нажатие выбирает период', () => {
    const { button, onSelect } = mount();
    act(() => button(items[0]!.spoken).props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-10');
  });

  it('высоты пропорциональны наибольшей сумме среди всех, ноль — тонкая линия', () => {
    const { tree } = mount();
    expect(heights(tree, '2026-10')).toEqual([25, 100]);
    expect(heights(tree, '2026-11')).toEqual([50, 2]);
    expect(heights(tree, '2026-12')).toEqual([2, 2]);
  });
});
