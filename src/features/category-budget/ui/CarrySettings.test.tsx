import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { CarrySettings } from './CarrySettings';

function mount(props: Partial<React.ComponentProps<typeof CarrySettings>> = {}) {
  const onChange = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <CarrySettings
        mode="surplus"
        carryStart={null}
        period="2026-12"
        startTitle={null}
        onChange={onChange}
        {...props}
      />,
    );
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  return { button, texts, onChange };
}

describe('CarrySettings', () => {
  it('подпись чипов «Режим»: заголовок раздела «Перенос остатка» страница показывает сама, дубля нет', () => {
    const { texts } = mount();
    expect(texts()).toContain('Режим');
    expect(texts()).not.toContain('Перенос остатка');
  });

  it('три режима, выбранный помечен, под ним пояснение', () => {
    const { button, texts } = mount();
    expect(button('Не переносить')!.props.accessibilityState).toEqual({ selected: false });
    expect(button('Остаток')!.props.accessibilityState).toEqual({ selected: true });
    expect(button('Остаток и долг')!.props.accessibilityState).toEqual({ selected: false });
    expect(texts()).toContain('Неистраченное прибавляется к лимиту следующего месяца. Перерасход не переносится.');
  });

  it('«Не переносить»: «Считать с» не показывается', () => {
    const { button, texts } = mount({ mode: 'none' });
    expect(button('С первой траты')).toBeUndefined();
    expect(texts()).not.toContain('Считать с');
  });

  it('выбор режима применяется сразу и сохраняет начало переноса; «Не переносить» его сбрасывает', () => {
    const { button, onChange } = mount({ carryStart: '2026-09' });
    act(() => button('Остаток и долг')!.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith({ carryMode: 'surplus_debt', carryStart: '2026-09' });
    act(() => button('Не переносить')!.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith({ carryMode: 'none', carryStart: null });
  });

  it('нажатие на уже выбранный режим или «Считать с» ничего не пишет', () => {
    const { button, onChange } = mount({ carryStart: null });
    act(() => button('Остаток')!.props.onPress());
    act(() => button('С первой траты')!.props.onPress());
    expect(onChange).not.toHaveBeenCalled();
    const same = mount({ carryStart: '2026-12' });
    act(() => same.button('С этого месяца')!.props.onPress());
    expect(same.onChange).not.toHaveBeenCalled();
  });

  it('«С первой траты» и «С этого месяца»', () => {
    const { button, onChange } = mount({ carryStart: '2026-09', startTitle: 'Сентябрь' });
    act(() => button('С этого месяца')!.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith({ carryMode: 'surplus', carryStart: '2026-12' });
    act(() => button('С первой траты')!.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith({ carryMode: 'surplus', carryStart: null });
  });

  it('какой чип выбран: первая трата, выбранный месяц или другой месяц (тогда ни один, но подпись)', () => {
    const first = mount({ carryStart: null });
    expect(first.button('С первой траты')!.props.accessibilityState).toEqual({ selected: true });
    const same = mount({ carryStart: '2026-12' });
    expect(same.button('С этого месяца')!.props.accessibilityState).toEqual({ selected: true });
    const other = mount({ carryStart: '2026-09', startTitle: 'Сентябрь' });
    expect(other.button('С этого месяца')!.props.accessibilityState).toEqual({ selected: false });
    expect(other.button('С первой траты')!.props.accessibilityState).toEqual({ selected: false });
    expect(other.texts()).toContain('Сейчас перенос считается с месяца «Сентябрь».');
  });
});
