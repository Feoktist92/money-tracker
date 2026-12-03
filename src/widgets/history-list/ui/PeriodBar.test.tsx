import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { PeriodBar } from './PeriodBar';

const NB = '\u00A0';
const MINUS = '−';

function render(props: Partial<React.ComponentProps<typeof PeriodBar>> = {}) {
  let tree!: ReturnType<typeof create>;
  const handlers = { onPrev: jest.fn(), onNext: jest.fn() };
  act(() => {
    tree = create(<PeriodBar title="Октябрь" canGoNext expense={1248000} income={5000000} {...handlers} {...props} />);
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
  return { button, texts, ...handlers };
}

describe('PeriodBar', () => {
  it('название периода и сводка: расходы со знаком «минус», доходы с «+»', () => {
    const { texts } = render();
    expect(texts()).toEqual(
      expect.arrayContaining(['Октябрь', 'Расходы', `${MINUS}12${NB}480${NB}₽`, 'Доходы', `+50${NB}000${NB}₽`]),
    );
  });

  it('пустой период: нули без знаков', () => {
    const { texts } = render({ expense: 0, income: 0 });
    expect(texts().filter((x) => x === `0${NB}₽`)).toHaveLength(2);
  });

  it('период не выбирается: обе стрелки недоступны и не листают', () => {
    const { button, onPrev, onNext } = render({ navigable: false, canGoNext: true });
    expect(button('Предыдущий период').props.accessibilityState).toEqual({ disabled: true });
    expect(button('Следующий период').props.accessibilityState).toEqual({ disabled: true });
    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('стрелки листают периоды; «вперёд» недоступна на текущем', () => {
    const { button, onPrev, onNext } = render({ canGoNext: false });
    act(() => button('Предыдущий период').props.onPress());
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(button('Следующий период').props.accessibilityState).toEqual({ disabled: true });
    expect(onNext).not.toHaveBeenCalled();
  });

  it('когда «вперёд» доступна, нажатие работает', () => {
    const { button, onNext } = render({ canGoNext: true });
    act(() => button('Следующий период').props.onPress());
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('сводка озвучивается одной строкой', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <PeriodBar
          title="Октябрь"
          canGoNext
          expense={1248000}
          income={5000000}
          onPrev={jest.fn()}
          onNext={jest.fn()}
        />,
      );
    });
    const summary = tree.root.findAll(
      (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Расходы'),
    )[0]!;
    expect(summary.props.accessibilityLabel).toBe(`Расходы ${MINUS}12 480 ₽, доходы +50 000 ₽`);
  });
});
