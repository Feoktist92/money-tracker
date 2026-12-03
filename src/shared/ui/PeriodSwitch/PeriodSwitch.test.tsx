import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { PeriodSwitch } from './PeriodSwitch';

function render(props: Partial<React.ComponentProps<typeof PeriodSwitch>> = {}) {
  let tree!: ReturnType<typeof create>;
  const handlers = { onPrev: jest.fn(), onNext: jest.fn() };
  act(() => {
    tree = create(<PeriodSwitch title="Октябрь" canGoNext {...handlers} {...props} />);
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  return { tree, button, ...handlers };
}

describe('PeriodSwitch', () => {
  it('название периода и стрелки листают назад и вперёд', () => {
    const { tree, button, onPrev, onNext } = render();
    expect(tree.root.findAllByType(Text).map((n) => String(n.props.children))).toEqual(['Октябрь']);
    act(() => button('Предыдущий период').props.onPress());
    act(() => button('Следующий период').props.onPress());
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('«вперёд» недоступна на текущем периоде', () => {
    const { button } = render({ canGoNext: false });
    expect(button('Следующий период').props.accessibilityState).toEqual({ disabled: true });
    expect(button('Предыдущий период').props.accessibilityState).toEqual({ disabled: false });
  });

  it('период не выбирается: обе стрелки недоступны', () => {
    const { button } = render({ navigable: false });
    expect(button('Предыдущий период').props.accessibilityState).toEqual({ disabled: true });
    expect(button('Следующий период').props.accessibilityState).toEqual({ disabled: true });
  });
});
