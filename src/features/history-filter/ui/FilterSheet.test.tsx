import { Keyboard, Text, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { EMPTY_FILTER, type HistoryFilter } from '@/entities/transaction';

import { FilterSheet, type FilterSheetProps } from './FilterSheet';

const options = {
  accounts: [
    { value: 'a1', label: 'Основная' },
    { value: 'a2', label: 'Старая карта (в архиве)' },
  ],
  expenseCategories: [
    { value: 'c1', label: 'Продукты' },
    { value: 'c2', label: 'Кафе' },
  ],
  incomeCategories: [{ value: 'c3', label: 'Зарплата' }],
};

function element(props: Partial<FilterSheetProps>) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 28, left: 0, right: 0, bottom: 0 },
      }}
    >
      <FilterSheet visible value={EMPTY_FILTER} onApply={jest.fn()} onClose={jest.fn()} {...options} {...props} />
    </SafeAreaProvider>
  );
}

function render(props: Partial<FilterSheetProps> = {}) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(element(props));
  });
  const press = (label: string) =>
    act(() =>
      tree.root
        .findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!
        .props.onPress(),
    );
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  const input = (label: string) =>
    tree.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === label)!;
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  return { tree, press, button, input, texts };
}

describe('FilterSheet', () => {
  it('закрытая шторка ничего не рисует', () => {
    const { texts } = render({ visible: false });
    expect(texts()).toEqual([]);
  });

  it('открывается с применёнными фильтрами: выбранное помечено', () => {
    const value: HistoryFilter = {
      ...EMPTY_FILTER,
      type: 'expense',
      accountIds: ['a2'],
      categoryIds: ['c3'],
      amountMin: 124050,
      allTime: true,
    };
    const { button, input } = render({ value });
    expect(button('Расходы').props.accessibilityState).toEqual({ selected: true });
    expect(button('За всё время').props.accessibilityState).toEqual({ selected: true });
    expect(button('Старая карта (в архиве)').props.accessibilityState).toEqual({ selected: true });
    expect(button('Основная').props.accessibilityState).toEqual({ selected: false });
    expect(button('Зарплата').props.accessibilityState).toEqual({ selected: true });
    expect(input('Сумма от, ₽').props.value).toBe('1240,50');
    expect(input('Сумма до, ₽').props.value).toBe('');
  });

  it('«Применить» отдаёт выбранные тип, период, счета, категории и суммы в копейках', () => {
    const onApply = jest.fn();
    const { press, input } = render({ onApply });
    press('Доходы');
    press('За всё время');
    press('Основная');
    press('Кафе');
    press('Зарплата');
    act(() => input('Сумма от, ₽').props.onChangeText('100'));
    act(() => input('Сумма до, ₽').props.onChangeText('5 000,5'));
    press('Применить');
    expect(onApply).toHaveBeenCalledWith({
      type: 'income',
      allTime: true,
      accountIds: ['a1'],
      categoryIds: ['c2', 'c3'],
      tagIds: [],
      amountMin: 10000,
      amountMax: 500050,
    });
  });

  it('счёт можно выбрать и снять', () => {
    const onApply = jest.fn();
    const { press } = render({ onApply });
    press('Основная');
    press('Основная');
    press('Применить');
    expect(onApply).toHaveBeenCalledWith(EMPTY_FILTER);
  });

  it('«Сбросить» очищает форму, но фильтр не применяет, пока не нажато «Применить»', () => {
    const onApply = jest.fn();
    const value: HistoryFilter = { ...EMPTY_FILTER, type: 'income', accountIds: ['a1'], amountMax: 100 };
    const { press, button, input } = render({ value, onApply });
    press('Сбросить');
    expect(onApply).not.toHaveBeenCalled();
    expect(button('Все').props.accessibilityState).toEqual({ selected: true });
    expect(button('Основная').props.accessibilityState).toEqual({ selected: false });
    expect(input('Сумма до, ₽').props.value).toBe('');
    press('Применить');
    expect(onApply).toHaveBeenCalledWith(EMPTY_FILTER);
  });

  it('неверная сумма: ошибка под полем, «Применить» недоступна', () => {
    const onApply = jest.fn();
    const { press, button, input, texts } = render({ onApply });
    act(() => input('Сумма от, ₽').props.onChangeText('abc'));
    // пока из поля не ушли, ошибки нет (иначе её озвучивали бы на каждую цифру), но кнопка уже недоступна
    expect(texts()).not.toContain('Введите сумму, например 1 240');
    expect(button('Применить').props.accessibilityState).toEqual({ disabled: true });
    act(() => input('Сумма от, ₽').props.onBlur());
    expect(texts()).toContain('Введите сумму, например 1 240');
    press('Применить');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('«от» больше «до»: ошибка у «до»', () => {
    const { input, texts, button } = render();
    act(() => input('Сумма от, ₽').props.onChangeText('500'));
    act(() => input('Сумма до, ₽').props.onChangeText('100'));
    expect(texts()).not.toContain('Не меньше, чем «от»');
    act(() => input('Сумма до, ₽').props.onBlur());
    expect(texts()).toContain('Не меньше, чем «от»');
    expect(button('Применить').props.accessibilityState).toEqual({ disabled: true });
  });

  it('«Назад» закрывает шторку, ничего не применяя', () => {
    const onApply = jest.fn();
    const onClose = jest.fn();
    const { press } = render({ onApply, onClose });
    press('Доходы');
    press('Назад');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('при повторном открытии форма снова начинается с применённых фильтров, а не с прошлого черновика', () => {
    const { tree, press, button } = render();
    press('Доходы');
    act(() => tree.update(element({ visible: false })));
    act(() => tree.update(element({ visible: true })));
    expect(button('Все').props.accessibilityState).toEqual({ selected: true });
    expect(button('Доходы').props.accessibilityState).toEqual({ selected: false });
  });

  it('пока открыта клавиатура, кнопки спрятаны (иначе они под ней), после скрытия возвращаются', () => {
    const handlers: Record<string, (event: { endCoordinates: { height: number } }) => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, handler: never) => {
      handlers[name] = handler;
      return { remove: jest.fn() };
    }) as never);
    const { button } = render();
    expect(button('Применить')).toBeDefined();
    act(() => handlers['keyboardDidShow']!({ endCoordinates: { height: 300 } }));
    expect(button('Применить')).toBeUndefined();
    expect(button('Сбросить')).toBeUndefined();
    act(() => handlers['keyboardDidHide']!({ endCoordinates: { height: 0 } }));
    expect(button('Применить')).toBeDefined();
    jest.restoreAllMocks();
  });

  it('раздел «Теги»: теги выбираются и попадают в фильтр; без тегов раздела нет', () => {
    const onApply = jest.fn();
    const withTags = render({
      onApply,
      tags: [
        { value: 't1', label: 'еда' },
        { value: 't2', label: 'дом' },
      ],
    });
    expect(withTags.texts()).toContain('Теги');
    withTags.press('дом');
    withTags.press('Применить');
    expect(onApply).toHaveBeenCalledWith({ ...EMPTY_FILTER, tagIds: ['t2'] });
    expect(render().texts()).not.toContain('Теги');
  });

  it('без счетов и категорий соответствующие разделы не показываются', () => {
    const { texts } = render({ accounts: [], expenseCategories: [], incomeCategories: [] });
    expect(texts()).not.toContain('Счета');
    expect(texts()).not.toContain('Категории расходов');
    expect(texts()).not.toContain('Категории доходов');
  });
});
