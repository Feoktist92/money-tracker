import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { MonthSummary } from './MonthSummary';

const NB = '\u00A0';
const month = {
  period: '2026-12',
  hasLimit: true,
  limit: 500_000,
  carryIn: 60_000,
  available: 560_000,
  spent: 120_000,
  closing: 440_000,
};

function mount(props: Partial<React.ComponentProps<typeof MonthSummary>> = {}) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <MonthSummary month={month} state="normal" hasLimit hasOverride={false} carryFrom="ноября" {...props} />,
    );
  });
  return tree;
}
const texts = (tree: ReturnType<typeof create>) =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));

describe('MonthSummary', () => {
  it('строки расчёта с переносом', () => {
    expect(texts(mount())).toEqual([
      'Лимит',
      `5${NB}000${NB}₽`,
      'Перенос с ноября',
      `+600${NB}₽`,
      'Доступно',
      `5${NB}600${NB}₽`,
      'Потрачено',
      `1${NB}200${NB}₽`,
      'Осталось',
      `4${NB}400${NB}₽`,
    ]);
  });

  it('лимит месяца: пояснение; перерасход: «Перерасход»', () => {
    const all = texts(mount({ hasOverride: true, state: 'over', month: { ...month, closing: -50_000 } }));
    expect(all).toContain('только на этот месяц');
    expect(all).toContain('Перерасход');
    expect(all).toContain(`500${NB}₽`);
  });

  it('вся карточка — одна единица для TalkBack с полной фразой', () => {
    const tree = mount();
    const accessible = tree.root.findAll(
      (n) => n.props.accessible === true && typeof n.props.accessibilityLabel === 'string',
    );
    const labels = [...new Set(accessible.map((n) => n.props.accessibilityLabel as string))];
    expect(labels).toEqual([
      'Лимит 5 000 ₽, Перенос с ноября +600 ₽, Доступно 5 600 ₽, Потрачено 1 200 ₽, Осталось 4 400 ₽',
    ]);
  });

  it('без лимита: «не задан» и траты', () => {
    expect(texts(mount({ hasLimit: false }))).toEqual(['Лимит', 'не задан', 'Потрачено', `1${NB}200${NB}₽`]);
  });
});
