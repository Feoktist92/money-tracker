import { pressable, render, tap, texts } from './testUtils';
import type { EntryChoices, EntrySession } from '../model/session';
import { PartiesSheet } from './PartiesSheet';

const choices: EntryChoices = {
  accounts: [
    { id: 'main', name: 'Основная' },
    { id: 'savings', name: 'Накопления' },
    { id: 'card', name: 'Карта' },
  ],
  expenseCategories: [
    { id: 'food', name: 'Продукты' },
    { id: 'cafe', name: 'Кафе' },
  ],
  incomeCategories: [
    { id: 'salary', name: 'Зарплата' },
    { id: 'side', name: 'Подработка' },
  ],
};
const expense: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};

function mount(session: EntrySession) {
  const handlers = { onChange: jest.fn(), onClose: jest.fn() };
  const tree = render(<PartiesSheet session={session} choices={choices} {...handlers} />);
  return { tree, ...handlers };
}

describe('PartiesSheet', () => {
  it('расход: счёт и категории расходов, выбранные помечены', () => {
    const { tree } = mount(expense);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Счёт', 'Категория']));
    expect(pressable(tree, 'Основная').props.accessibilityState).toEqual({ selected: true });
    expect(pressable(tree, 'Накопления').props.accessibilityState).toEqual({ selected: false });
    expect(pressable(tree, 'Продукты').props.accessibilityState).toEqual({ selected: true });
    expect(() => pressable(tree, 'Зарплата')).toThrow();
  });

  it('расход: выбор категории и счёта отдаёт новую сессию того же вида', () => {
    const { tree, onChange } = mount(expense);
    tap(tree, 'Кафе');
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'expense',
      account: { id: 'main', name: 'Основная' },
      category: { id: 'cafe', name: 'Кафе' },
    });
    tap(tree, 'Карта');
    expect(onChange).toHaveBeenLastCalledWith({
      type: 'expense',
      account: { id: 'card', name: 'Карта' },
      category: { id: 'food', name: 'Продукты' },
    });
  });

  it('доход: категории доходов, расходных нет', () => {
    const { tree, onChange } = mount({
      type: 'income',
      category: { id: 'salary', name: 'Зарплата' },
      account: { id: 'main', name: 'Основная' },
    });
    expect(() => pressable(tree, 'Продукты')).toThrow();
    tap(tree, 'Подработка');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'income', category: { id: 'side', name: 'Подработка' } }),
    );
  });

  it('перевод: «Со счёта» и «На счёт», счёт другой стороны недоступен', () => {
    const { tree, onChange } = mount({
      type: 'transfer',
      from: { id: 'main', name: 'Основная' },
      to: { id: 'savings', name: 'Накопления' },
    });
    expect(texts(tree)).toEqual(expect.arrayContaining(['Со счёта', 'На счёт']));
    // «Накопления» есть только в «На счёт», «Основная» — только в «Со счёта»: выбрать один счёт дважды нельзя
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Основная' && typeof n.props.onPress === 'function'),
    ).toHaveLength(1);
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Накопления' && typeof n.props.onPress === 'function'),
    ).toHaveLength(1);
    tap(tree, 'Карта');
    expect(onChange).toHaveBeenCalled();
  });

  it('текущий архивный счёт виден с пометкой и выбирается как есть', () => {
    const { tree } = mount({ ...expense, account: { id: 'old', name: 'Старая карта' } });
    expect(pressable(tree, 'Старая карта (в архиве)').props.accessibilityState).toEqual({ selected: true });
  });

  it('«Готово» и затемнение закрывают окно', () => {
    const { tree, onClose } = mount(expense);
    tap(tree, 'Готово');
    tap(tree, 'Закрыть');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
