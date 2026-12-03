import { Keyboard, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { useEntryStore } from '../model/entryStore';
import type { EntrySession } from '../model/session';
import { AmountSheet } from './AmountSheet';
import { pressable, render, tap, texts } from './testUtils';

const NB = '\u00A0';
const MINUS = '−';

const expense: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};
const income: EntrySession = {
  type: 'income',
  category: { id: 'salary', name: 'Зарплата' },
  account: { id: 'main', name: 'Основная' },
};

const open = (session: EntrySession) => act(() => useEntryStore.getState().open(session));
const type = (...keys: string[]) => keys.forEach((key) => act(() => useEntryStore.getState().press(key as never)));

afterEach(() => {
  act(() => useEntryStore.getState().close());
});

describe('AmountSheet', () => {
  it('закрытая шторка ничего не рисует', () => {
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });

  it('открытая: контекст, дни, пустая сумма, кнопка «Записать» недоступна', () => {
    open(expense);
    const tree = render(<AmountSheet info={{ categoryRemaining: 676000 }} recent={[]} onRecord={jest.fn()} />);
    const all = texts(tree);
    expect(all).toContain('Основная → Продукты');
    expect(all).toContain('Сегодня');
    expect(all).toContain('Вчера');
    expect(all).toContain(`0${NB}₽`);
    expect(all).toContain(`Останется: 6${NB}760${NB}₽`);
    const button = pressable(tree, 'Записать');
    expect(button.props.accessibilityState).toEqual({ disabled: true });
  });

  it('набор на клавиатуре: сумма, «Останется» и кнопка обновляются на каждое нажатие', () => {
    open(expense);
    const tree = render(<AmountSheet info={{ categoryRemaining: 676000 }} recent={[]} onRecord={jest.fn()} />);
    tap(tree, '1');
    tap(tree, '2');
    tap(tree, '4');
    tap(tree, '0');
    const all = texts(tree);
    expect(all).toContain(`1${NB}240${NB}₽`);
    expect(all).toContain(`Останется: 5${NB}520${NB}₽`);
    expect(all).toContain(`Записать ${MINUS}1${NB}240${NB}₽`);
  });

  it('выражение: строка «1 000 + 240» над итогом', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    ['1', '0', '0', '0', 'Плюс', '2', '4', '0'].forEach((label) => tap(tree, label));
    const all = texts(tree);
    expect(all).toContain(`1${NB}000 + 240`);
    expect(all).toContain(`1${NB}240${NB}₽`);
  });

  it('«Записать» отдаёт черновик: вид, сумму, день и комментарий', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    ['1', '2', '4', '0'].forEach((label) => tap(tree, label));
    tap(tree, 'Вчера');
    act(() => useEntryStore.getState().setNote('Пятёрочка'));
    tap(tree, `Записать ${MINUS}1${NB}240${NB}₽`);
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord).toHaveBeenCalledWith({
      session: expense,
      amount: 124000,
      dayOffset: -1,
      note: 'Пятёрочка',
      tagIds: [],
    });
  });

  it('деление на ноль: записать нельзя', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    ['5', 'Разделить', '0'].forEach((label) => tap(tree, label));
    expect(pressable(tree, 'Записать').props.accessibilityState).toEqual({ disabled: true });
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('чип недавней суммы подставляет её в ввод', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[50000, 124000]} onRecord={jest.fn()} />);
    tap(tree, `Подставить 1${NB}240${NB}₽`);
    expect(useEntryStore.getState().expression).toBe('1240');
    expect(texts(tree)).toContain(`1${NB}240${NB}₽`);
  });

  it('доход: кнопка со знаком «+» и баланс счёта после зачисления', () => {
    open(income);
    const tree = render(<AmountSheet info={{ targetBalance: 4821500 }} recent={[]} onRecord={jest.fn()} />);
    type('5', '0', '0', '0', '0');
    const all = texts(tree);
    expect(all).toContain(`Записать +50${NB}000${NB}₽`);
    expect(all).toContain(`На счёте будет: 98${NB}215${NB}₽`);
  });

  it('плитка-превью получает введённую сумму (null, пока ничего не набрано)', () => {
    open(expense);
    const preview = jest.fn(() => null);
    const tree = render(<AmountSheet info={{}} recent={[]} preview={preview} onRecord={jest.fn()} />);
    expect(preview).toHaveBeenLastCalledWith(null);
    tap(tree, '7');
    expect(preview).toHaveBeenLastCalledWith(700);
  });

  it('касание плитки-превью поглощается и не доходит до фона', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} preview={() => <Text>превью</Text>} onRecord={jest.fn()} />);
    const wrapper = tree.root.findAll(
      (node) =>
        typeof node.props.onStartShouldSetResponder === 'function' &&
        node.findAllByType(Text).some((text) => text.props.children === 'превью'),
    )[0]!;
    expect(wrapper.props.onStartShouldSetResponder()).toBe(true);
    expect(wrapper.props.pointerEvents).not.toBe('none');
    // нажатие на сам фон по-прежнему закрывает шторку
    tap(tree, 'Закрыть без записи');
    expect(useEntryStore.getState().session).toBeNull();
  });

  it('крупная сумма — «живая область» для скринридера', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    const amount = tree.root.findAll((node) => node.props.accessibilityLabel === 'Сумма 0 рублей')[0]!;
    expect(amount.props.accessibilityLiveRegion).toBe('polite');
  });

  it('превью скрывается, когда шторка с ним не умещается на экране', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} preview={() => <Text>превью</Text>} onRecord={jest.fn()} />);
    expect(texts(tree)).toContain('превью');
    const layoutNode = tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0]!;
    act(() => layoutNode.props.onLayout({ nativeEvent: { layout: { height: 1300 } } }));
    expect(texts(tree)).not.toContain('превью');
    act(() => layoutNode.props.onLayout({ nativeEvent: { layout: { height: 600 } } }));
    expect(texts(tree)).toContain('превью');
  });

  it('содержимое шторки прокручивается: высота ограничена окном без верхнего отступа', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    const scroll = tree.root.findByType(ScrollView);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    const sheet = tree.root.findAll((node) => typeof node.props.onLayout === 'function')[0]!;
    const flat = StyleSheet.flatten(sheet.props.style);
    expect(flat.maxHeight).toBeGreaterThan(0);
  });

  it('нажатие на фон закрывает шторку без записи', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    tap(tree, 'Закрыть без записи');
    expect(useEntryStore.getState().session).toBeNull();
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('комментарий: по нажатию появляется поле ввода, текст попадает в хранилище', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    tap(tree, 'Добавить комментарий');
    const input = tree.root.findByType(TextInput);
    act(() => input.props.onChangeText('кофе'));
    expect(useEntryStore.getState().note).toBe('кофе');
  });

  it('комментарий: поле получает фокус сразу', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    tap(tree, 'Добавить комментарий');
    expect(tree.root.findByType(TextInput).props.autoFocus).toBe(true);
  });

  it('пока поле комментария в фокусе, клавиатура, чипы и превью скрыты, после blur возвращаются', () => {
    open(expense);
    const preview = jest.fn((amount: number | null) => <Text>{`превью ${amount}`}</Text>);
    const tree = render(<AmountSheet info={{}} recent={[50000]} preview={preview} onRecord={jest.fn()} />);
    tap(tree, 'Добавить комментарий');
    const input = tree.root.findByType(TextInput);
    act(() => input.props.onFocus());
    expect(() => pressable(tree, '7')).toThrow();
    expect(() => pressable(tree, `Подставить 500${NB}₽`)).toThrow();
    expect(texts(tree)).not.toContain('превью null');
    act(() => input.props.onBlur());
    expect(() => pressable(tree, '7')).not.toThrow();
    expect(() => pressable(tree, `Подставить 500${NB}₽`)).not.toThrow();
    expect(texts(tree)).toContain('превью null');
  });

  it('скрытие системной клавиатуры снимает фокус с поля, подписка снимается при размонтировании', () => {
    const remove = jest.fn();
    const hideListeners: ((event: never) => void)[] = [];
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, handler) => {
      if (event === 'keyboardDidHide') hideListeners.push(handler as (event: never) => void);
      return { remove } as never;
    });
    try {
      open(expense);
      const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
      tap(tree, 'Добавить комментарий');
      act(() => tree.root.findByType(TextInput).props.onFocus());
      expect(() => pressable(tree, '7')).toThrow();
      act(() => {
        for (const listener of hideListeners) listener({} as never);
      });
      expect(() => pressable(tree, '7')).not.toThrow();
      act(() => tree.unmount());
      expect(remove).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  describe('теги', () => {
    const tags = [
      { id: 't1', name: 'еда' },
      { id: 't2', name: 'дом' },
    ];
    const sheet = (onRecord = jest.fn(), props: Partial<React.ComponentProps<typeof AmountSheet>> = {}) =>
      render(
        <AmountSheet
          info={{}}
          recent={[]}
          tags={tags}
          onCreateTag={async (name) => ({ id: 'new', name })}
          onRecord={onRecord}
          {...props}
        />,
      );

    it('строка «Теги» есть только если переданы теги и создание', () => {
      open(expense);
      expect(pressable(sheet(), 'Добавить теги')).toBeDefined();
      expect(() =>
        pressable(render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />), 'Добавить теги'),
      ).toThrow();
      expect(() =>
        pressable(render(<AmountSheet info={{}} recent={[]} tags={tags} onRecord={jest.fn()} />), 'Добавить теги'),
      ).toThrow();
    });

    it('выбор тегов показывается в строке и уходит в черновик', () => {
      open(expense);
      const onRecord = jest.fn();
      const tree = sheet(onRecord);
      type('1', '0');
      tap(tree, 'Добавить теги');
      tap(tree, 'дом');
      tap(tree, 'еда');
      tap(tree, 'Готово');
      expect(texts(tree)).toContain('#дом #еда');
      expect(pressable(tree, 'Теги: дом, еда, изменить')).toBeDefined();
      tap(tree, `Записать ${MINUS}10${NB}₽`);
      expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ tagIds: ['t2', 't1'] }));
    });

    it('новый тег из окна выбирается и сразу показывается в строке по имени', async () => {
      open(expense);
      const tree = sheet();
      tap(tree, 'Добавить теги');
      act(() =>
        tree.root
          .findAllByType(TextInput)
          .find((n) => n.props.accessibilityLabel === 'Новый тег')!
          .props.onChangeText('отпуск'),
      );
      await act(async () => pressable(tree, 'Добавить тег').props.onPress());
      tap(tree, 'Готово');
      expect(texts(tree)).toContain('#отпуск');
      expect(useEntryStore.getState().tagIds).toEqual(['new']);
    });

    it('при правке теги операции подставлены и меняются; в черновике полный набор', () => {
      act(() =>
        useEntryStore.getState().open(expense, {
          id: 'tx1',
          date: '2026-10-28',
          today: '2026-10-30',
          expression: '1240',
          note: '',
          tagIds: ['t1'],
        }),
      );
      const onRecord = jest.fn();
      const tree = render(
        <AmountSheet
          mode="edit"
          info={{}}
          recent={[]}
          tags={tags}
          onCreateTag={async (name) => ({ id: 'new', name })}
          onRecord={onRecord}
        />,
      );
      expect(texts(tree)).toContain('#еда');
      tap(tree, 'Теги: еда, изменить');
      tap(tree, 'еда');
      tap(tree, 'Готово');
      tap(tree, `Сохранить ${MINUS}1${NB}240${NB}₽`);
      expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ editId: 'tx1', tagIds: [] }));
    });
  });

  describe('правка операции', () => {
    const openEdit = () =>
      act(() =>
        useEntryStore.getState().open(expense, {
          id: 'tx1',
          date: '2026-10-28',
          today: '2026-10-30',
          expression: '1240',
          note: 'Пятёрочка',
          tagIds: [],
        }),
      );

    it('каждая шторка показывается только для своего вида сессии: правка не открывает шторку записи и наоборот', () => {
      openEdit();
      const record = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
      expect(record.root.findAllByType(Text)).toHaveLength(0);
      const edit = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />);
      expect(texts(edit)).toContain('Основная → Продукты');
      act(() => useEntryStore.getState().open(expense));
      expect(
        render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />).root.findAllByType(Text),
      ).toHaveLength(0);
    });

    it('подставлена текущая сумма и комментарий, вместо «Сегодня / Вчера» — дата операции, кнопка «Сохранить»', () => {
      openEdit();
      const tree = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />);
      const all = texts(tree);
      expect(all).toContain(`1${NB}240${NB}₽`);
      expect(all).toContain('28 окт');
      expect(all).not.toContain('Сегодня');
      expect(all).not.toContain('Вчера');
      expect(all).toContain(`Сохранить ${MINUS}1${NB}240${NB}₽`);
      expect(tree.root.findByType(TextInput).props.value).toBe('Пятёрочка');
    });

    it('у операции с комментарием поле открыто, но не в фокусе: цифровая клавиатура видна, а не системная', () => {
      openEdit();
      const tree = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />);
      expect(tree.root.findByType(TextInput).props.autoFocus).toBe(false);
      expect(() => pressable(tree, '7')).not.toThrow();
    });

    it('«Сохранить» отдаёт черновик с id операции и новой суммой', () => {
      openEdit();
      const onRecord = jest.fn();
      const tree = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={onRecord} />);
      tap(tree, 'Стереть');
      tap(tree, '5');
      tap(tree, `Сохранить ${MINUS}1${NB}245${NB}₽`);
      expect(onRecord).toHaveBeenCalledWith({
        session: expense,
        amount: 124500,
        dayOffset: 0,
        note: 'Пятёрочка',
        tagIds: [],
        editId: 'tx1',
        editDate: '2026-10-28',
      });
    });

    describe('дата, счёт и категория', () => {
      const cafe = { id: 'cafe', name: 'Кафе' };
      const choices = {
        accounts: [
          { id: 'main', name: 'Основная' },
          { id: 'savings', name: 'Накопления' },
        ],
        expenseCategories: [{ id: 'food', name: 'Продукты' }, cafe],
        incomeCategories: [{ id: 'salary', name: 'Зарплата' }],
      };
      const sheet = (onRecord = jest.fn()) =>
        render(<AmountSheet mode="edit" info={{}} recent={[]} choices={choices} onRecord={onRecord} />);

      it('дата — кнопка с полной датой в подписи; нажатие открывает календарь выбранного месяца', () => {
        openEdit();
        const tree = sheet();
        expect(pressable(tree, 'Дата операции 28 октября 2026, изменить')).toBeDefined();
        expect(texts(tree)).not.toContain('Октябрь 2026');
        tap(tree, 'Дата операции 28 октября 2026, изменить');
        expect(texts(tree)).toContain('Октябрь 2026');
      });

      it('выбор дня в календаре меняет дату в шторке и в черновике, календарь закрывается', () => {
        openEdit();
        const onRecord = jest.fn();
        const tree = sheet(onRecord);
        tap(tree, 'Дата операции 28 октября 2026, изменить');
        tap(tree, '5 октября 2026');
        expect(texts(tree)).not.toContain('Октябрь 2026');
        expect(texts(tree)).toContain('5 окт');
        tap(tree, `Сохранить ${MINUS}1${NB}240${NB}₽`);
        expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ editId: 'tx1', editDate: '2026-10-05' }));
      });

      it('строка контекста — кнопка, если переданы варианты; выбор категории и счёта меняет сессию и черновик', () => {
        openEdit();
        const onRecord = jest.fn();
        const tree = sheet(onRecord);
        tap(tree, 'Счёт и категория: Основная → Продукты, изменить');
        tap(tree, 'Кафе');
        tap(tree, 'Накопления');
        tap(tree, 'Готово');
        expect(texts(tree)).toContain('Накопления → Кафе');
        tap(tree, `Сохранить ${MINUS}1${NB}240${NB}₽`);
        expect(onRecord).toHaveBeenCalledWith(
          expect.objectContaining({
            session: {
              type: 'expense',
              account: { id: 'savings', name: 'Накопления' },
              category: cafe,
            },
          }),
        );
      });

      it('без вариантов выбора строка контекста обычный текст, а дата всё равно меняется', () => {
        openEdit();
        const tree = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />);
        expect(() => pressable(tree, 'Счёт и категория: Основная → Продукты, изменить')).toThrow();
        expect(pressable(tree, 'Дата операции 28 октября 2026, изменить')).toBeDefined();
      });

      it('при записи новой операции ни дата, ни контекст не нажимаются', () => {
        open(expense);
        const tree = render(<AmountSheet info={{}} recent={[]} choices={choices} onRecord={jest.fn()} />);
        expect(() => pressable(tree, 'Счёт и категория: Основная → Продукты, изменить')).toThrow();
        expect(() => pressable(tree, 'Дата операции 28 октября 2026, изменить')).toThrow();
      });
    });

    it('сумму можно стереть и ввести заново; пока пусто, «Сохранить» недоступна', () => {
      openEdit();
      const tree = render(<AmountSheet mode="edit" info={{}} recent={[]} onRecord={jest.fn()} />);
      act(() => useEntryStore.getState().press('clear'));
      expect(pressable(tree, 'Сохранить').props.accessibilityState).toEqual({ disabled: true });
    });
  });
});
