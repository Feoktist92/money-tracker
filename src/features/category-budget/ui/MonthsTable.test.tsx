import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { MonthsTable } from './MonthsTable';

const months = [
  {
    period: '2026-09',
    hasLimit: true,
    limit: 500_000,
    carryIn: 0,
    available: 500_000,
    spent: 440_000,
    closing: 60_000,
  },
  {
    period: '2026-10',
    hasLimit: true,
    limit: 500_000,
    carryIn: 60_000,
    available: 560_000,
    spent: 380_000,
    closing: 180_000,
  },
];
const titleOf = (period: string) => (period === '2026-09' ? 'Сентябрь' : 'Октябрь');

function mount(selected = '2026-10') {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<MonthsTable months={months} selected={selected} titleOf={titleOf} />);
  });
  return tree;
}

describe('MonthsTable', () => {
  it('заголовки столбцов и по строке на месяц', () => {
    const all = mount()
      .root.findAllByType(Text)
      .map((n) => [n.props.children].flat().join(''));
    expect(all.slice(0, 5)).toEqual(['Месяц', 'Лимит', 'Перенос', 'Расход', 'Остаток']);
    expect(all).toEqual(expect.arrayContaining(['Сентябрь', 'Октябрь', '—', '+600']));
  });

  it('выбранный месяц помечен для TalkBack, у каждой строки полная подпись', () => {
    const tree = mount('2026-10');
    const rows = tree.root.findAll(
      (n) =>
        n.props.accessible === true && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityState,
    );
    const byLabel = new Map(
      rows.map((n) => [n.props.accessibilityLabel as string, n.props.accessibilityState.selected]),
    );
    expect(byLabel.get('Сентябрь: лимит 5 000, без переноса, потрачено 4 400, осталось 600')).toBe(false);
    expect(byLabel.get('Октябрь: лимит 5 000, перенос +600, потрачено 3 800, осталось 1 800')).toBe(true);
  });
});
