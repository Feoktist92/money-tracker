import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import type { HistoryRow } from '@/entities/transaction';

import { HistoryList } from './HistoryList';

const NB = '\u00A0';
const MINUS = '−';
const TODAY = '2026-10-30';

const party = (id: string, name: string) => ({ id, name, icon: 'house', color: 'violet' });
const row = (id: string, date: string, amount: number, patch: Partial<HistoryRow> = {}): HistoryRow => ({
  id,
  type: 'expense',
  amount,
  toAmount: null,
  date,
  note: null,
  fromAccount: party('main', 'Основная'),
  toAccount: null,
  category: party('food', 'Продукты'),
  tags: [],
  ...patch,
});

function render(rows: HistoryRow[], props: Partial<React.ComponentProps<typeof HistoryList>> = {}) {
  let tree!: ReturnType<typeof create>;
  const handlers = { onOpen: jest.fn(), onDelete: jest.fn() };
  act(() => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 28, left: 0, right: 0, bottom: 0 },
        }}
      >
        <HistoryList rows={rows} today={TODAY} emptyTitle="Пусто" emptyHint="Подсказка" {...handlers} {...props} />
      </SafeAreaProvider>,
    );
  });
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  const byLabel = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  return { tree, texts, byLabel, ...handlers };
}

describe('HistoryList', () => {
  const rows = [
    row('a', '2026-10-30', 124000, { note: 'Пятёрочка' }),
    row('b', '2026-10-30', 50000, {
      type: 'income',
      fromAccount: null,
      toAccount: party('main', 'Основная'),
      category: party('s', 'Зарплата'),
    }),
    row('c', '2026-10-28', 30000),
  ];

  it('секции по дням: заголовок с подписью дня и итогом, строки внутри', () => {
    const { texts } = render(rows);
    const all = texts();
    expect(all).toEqual(
      expect.arrayContaining(['Сегодня, 30 октября', `${MINUS}740${NB}₽`, '28 октября, ср', `${MINUS}300${NB}₽`]),
    );
    expect(all).toEqual(
      expect.arrayContaining(['Продукты', 'Основная · Пятёрочка', `${MINUS}1${NB}240${NB}₽`, 'Зарплата', `+500${NB}₽`]),
    );
  });

  it('нажатие на строку открывает правку, действие «Удалить» удаляет', () => {
    const { tree, onOpen, onDelete } = render(rows);
    const first = tree.root.findAll(
      (n) =>
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith('Продукты, Основная, расход 1 240 рублей'),
    )[0]!;
    act(() => first.props.onPress());
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    act(() => first.props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    act(() => first.props.onAccessibilityAction({ nativeEvent: { actionName: 'edit' } }));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('красная панель «Удалить» удаляет ту же строку', () => {
    const { byLabel, onDelete } = render(rows);
    act(() => byLabel('Удалить: Продукты')!.props.onPress());
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('пусто: заголовок и подсказка; шапка рисуется и над пустым списком', () => {
    const { texts } = render([], { header: <Text>Шапка</Text> });
    expect(texts()).toEqual(expect.arrayContaining(['Пусто', 'Подсказка', 'Шапка']));
  });

  it('заголовок дня доступен как заголовок с итогом для TalkBack', () => {
    const { tree } = render(rows);
    const header = tree.root.findAll((n) => n.props.accessibilityRole === 'header')[0]!;
    expect(header.props.accessibilityLabel).toBe(`Сегодня, 30 октября, итог дня ${MINUS}740 ₽`);
  });

  it('день только из переводов — заголовок без итога', () => {
    const { texts } = render([
      row('t', '2026-10-30', 10000, { type: 'transfer', category: null, toAccount: party('sav', 'Накопления') }),
    ]);
    expect(texts()).toContain('Сегодня, 30 октября');
    expect(texts()).toContain('Перевод');
    expect(texts().filter((x) => x.includes('₽')).length).toBe(1);
  });
});
