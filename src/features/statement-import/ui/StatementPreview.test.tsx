import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance } from 'react-test-renderer';

import type { ParsedRow } from '@/shared/lib/bankStatement';

import { EMPTY_STATE, type PreviewContext, type PreviewState } from '../model/preview';
import { StatementPreview, type StatementPreviewProps } from './StatementPreview';

const row = (amount: number, text: string, merchant: string | null = null): ParsedRow => ({
  date: '2026-11-05',
  time: '12:00:00',
  amount,
  text,
  merchant,
  externalId: null,
  balanceAfter: null,
});

const CONTEXT: PreviewContext = {
  rows: [
    row(-10_000, 'Оплата товаров по карте 0000', 'MAGAZIN 17'),
    row(-20_000, 'Оплата товаров по карте 0000', 'MAGAZIN 24'),
    row(-30_000, 'Перевод собственных средств'),
    row(-40_000, 'Взнос наличных денежных средств по карте 0000'),
    row(500_000, 'Для зачисления на счет. Выплата заработной платы'),
  ],
  rules: [
    { pattern: 'перевод собственных средств', matchField: 'description', action: 'skip', categoryId: null },
    { pattern: 'оплата товаров', matchField: 'description', action: 'categorize', categoryId: null },
    { pattern: 'для зачисления', matchField: 'description', action: 'categorize', categoryId: null },
  ],
  categories: [
    { id: 'food', name: 'Продукты', kind: 'expense', icon: 'shopping-basket', color: 'violet' },
    { id: 'none', name: 'Без категории', kind: 'expense', icon: 'shapes', color: 'slate' },
    { id: 'salary', name: 'Зарплата', kind: 'income', icon: 'laptop', color: 'violet' },
  ],
  duplicates: new Set(),
};

const accounts = [
  { value: 'a1', label: 'Основная' },
  { value: 'a2', label: 'Накопления' },
];

const mounted: ReturnType<typeof create>[] = [];
afterEach(() => act(() => mounted.splice(0).forEach((t) => t.unmount())));

/** Предпросмотр с настоящим состоянием: выбор пользователя возвращается в него пропсом, как на странице. */
function render(over: Partial<StatementPreviewProps> = {}) {
  const onConfirm = jest.fn();
  const onAccountChange = jest.fn();
  let state: PreviewState = EMPTY_STATE;
  function Harness() {
    const [current, setCurrent] = useState<PreviewState>(EMPTY_STATE);
    state = current;
    return (
      <StatementPreview
        caption="5 операций"
        context={CONTEXT}
        state={current}
        onStateChange={setCurrent}
        accounts={accounts}
        accountId="a1"
        onAccountChange={onAccountChange}
        busy={false}
        onConfirm={onConfirm}
        today="2026-12-04"
        {...over}
      />
    );
  }
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 28, left: 0, right: 0, bottom: 0 },
        }}
      >
        <Harness />
      </SafeAreaProvider>,
    );
  });
  mounted.push(tree);
  const find = (label: string | RegExp) =>
    tree.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        (typeof label === 'string'
          ? n.props.accessibilityLabel === label
          : label.test(String(n.props.accessibilityLabel))),
    );
  const button = (label: string | RegExp) => find(label)[0]!;
  const press = (label: string | RegExp) => act(() => button(label).props.onPress());
  const texts = () =>
    tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join('').replaceAll('\u00A0', ' '));
  /** Во сколько строк показывается надпись с таким текстом. */
  const lines = (value: string) =>
    tree.root.findAllByType(Text).find((n) => n.props.children === value)?.props.numberOfLines;
  return { button, find, press, texts, lines, onConfirm, onAccountChange, state: () => state };
}

/** Лежит ли узел внутри прокручиваемой области. */
function scrolls(node: ReactTestInstance) {
  for (let parent = node.parent; parent; parent = parent.parent) if (parent.type === ScrollView) return true;
  return false;
}

describe('StatementPreview', () => {
  it('группы с числом строк; пропускаемые свёрнуты и раскрываются по нажатию', () => {
    const { texts, press, find } = render();
    expect(texts()).toEqual(expect.arrayContaining(['5 операций', 'Проверьте · 1', 'Новые · 3', 'Пропускаются · 1']));
    expect(texts()).not.toContain('Перевод собственных средств');
    expect(find(/^Уже есть/)).toHaveLength(0);
    press('Пропускаются · 1, показать');
    expect(texts()).toContain('Перевод собственных средств');
  });

  it('итог и кнопка «Добавить»; без счёта записать нельзя', () => {
    const ready = render();
    expect(ready.texts()).toContain('Добавим 4 операции: расходы 700 ₽, доходы 5 000 ₽.');
    ready.press('Добавить 4');
    expect(ready.onConfirm).toHaveBeenCalledTimes(1);

    const noAccount = render({ accountId: null });
    expect(noAccount.button('Добавить 4').props.accessibilityState).toEqual({ disabled: true });
    expect(noAccount.texts()).toContain('Выберите счёт, на который записать операции.');
    noAccount.press('Накопления');
    expect(noAccount.onAccountChange).toHaveBeenCalledWith('a2');
  });

  it('пока идёт запись, кнопка недоступна', () => {
    expect(render({ busy: true }).button('Добавить 4').props.accessibilityState).toEqual({ disabled: true });
  });

  it('строка: выбор категории только для неё', () => {
    const { press, state } = render();
    press(/^MAGAZIN 17,/);
    press('Продукты');
    press('Готово');
    expect(state()).toEqual({ choices: { 0: { action: 'import', categoryId: 'food' } }, newRules: [] });
  });

  it('«Для всех таких» создаёт правило и применяет его к обеим покупкам', () => {
    const { press, state, texts } = render();
    press(/^MAGAZIN 17,/);
    press('Продукты');
    expect(texts()).toContain('2 операции в выписке; запомнится для следующих');
    press('Для всех таких: «MAGAZIN»');
    press('Готово');
    expect(state().newRules).toEqual([
      { matchField: 'merchant', pattern: 'MAGAZIN', action: 'categorize', categoryId: 'food' },
    ]);
    expect(texts().filter((t) => t.endsWith('Продукты'))).toHaveLength(2);
  });

  it('непонятную строку можно пропустить: итог и группы пересчитываются', () => {
    const { press, texts } = render();
    press(/^Взнос наличных/);
    press('Пропустить');
    press('Готово');
    expect(texts()).toEqual(expect.arrayContaining(['Пропускаются · 2']));
    expect(texts()).not.toContain('Проверьте · 1');
    expect(texts()).toContain('Добавим 3 операции: расходы 300 ₽, доходы 5 000 ₽.');
  });

  it('в окне дохода — категории доходов и «Прочие доходы»; у расхода «Без категории» не двоится', () => {
    const { press, find } = render();
    press(/^Для зачисления/);
    expect(find('Прочие доходы')).not.toHaveLength(0);
    expect(find('Зарплата')).not.toHaveLength(0);
    expect(find('Продукты')).toHaveLength(0);
    press('Закрыть');
    press(/^MAGAZIN 17,/);
    // один чип: пункт по умолчанию, одноимённая категория из базы отдельно не показывается
    expect(find('Без категории')).toHaveLength(find('Продукты').length);
  });

  it('«Для всех таких» не прокручивается вместе с категориями: оно всегда на виду над «Готово»', () => {
    const { press, button } = render();
    press(/^MAGAZIN 17,/);
    press('Продукты');
    expect(scrolls(button('Продукты'))).toBe(true);
    expect(scrolls(button('Для всех таких: «MAGAZIN»'))).toBe(false);
  });

  it('назначение без магазина занимает две строки, чтобы было видно получателя; магазин — одну', () => {
    const { lines } = render();
    expect(lines('Взнос наличных денежных средств по карте 0000')).toBe(2);
    expect(lines('MAGAZIN 17')).toBe(1);
  });

  it('если записывать нечего, подвал говорит об этом словами, а не «Добавим 0 операций»', () => {
    // строка 2 пропускается правилом, остальные уже записаны
    const { texts, button } = render({ context: { ...CONTEXT, duplicates: new Set([0, 1, 3, 4]) } });
    expect(texts()).toContain('Добавлять нечего.');
    expect(texts().filter((t) => t.startsWith('Добавим'))).toHaveLength(0);
    expect(button('Добавить 0').props.accessibilityState).toEqual({ disabled: true });
  });

  it('уже записанные строки не открываются', () => {
    const { press, find } = render({ context: { ...CONTEXT, duplicates: new Set([0]) } });
    press('Уже есть · 1, показать');
    expect(find(/^MAGAZIN 17,/)).toHaveLength(0);
  });
});
