import { DateSheet } from './DateSheet';
import { pressable, render, tap, texts } from './testUtils';

function mount(props: Partial<React.ComponentProps<typeof DateSheet>> = {}) {
  const handlers = { onSelect: jest.fn(), onClose: jest.fn() };
  const tree = render(<DateSheet value="2026-10-28" today="2026-10-30" {...handlers} {...props} />);
  return { tree, ...handlers };
}

describe('DateSheet', () => {
  it('открывается на месяце выбранной даты: заголовок, дни недели, дни месяца', () => {
    const { tree } = mount();
    const all = texts(tree);
    expect(all).toContain('Октябрь 2026');
    expect(all).toEqual(expect.arrayContaining(['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс', '1', '31']));
  });

  it('выбранный день помечен, остальные нет', () => {
    const { tree } = mount();
    expect(pressable(tree, '28 октября 2026').props.accessibilityState).toEqual({ selected: true, disabled: false });
    expect(pressable(tree, '27 октября 2026').props.accessibilityState).toEqual({ selected: false, disabled: false });
  });

  it('дни позже сегодня недоступны, сегодня доступен', () => {
    const { tree } = mount();
    expect(pressable(tree, '31 октября 2026').props.accessibilityState).toMatchObject({ disabled: true });
    expect(pressable(tree, '30 октября 2026, сегодня').props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('заголовок месяца — live region (TalkBack объявляет новый месяц после стрелки), сегодняшний день подписан «сегодня»', () => {
    const { tree } = mount();
    const title = tree.root.findAll(
      (n) => n.props.accessibilityRole === 'header' && n.props.accessibilityLiveRegion,
    )[0];
    expect(title?.props.accessibilityLiveRegion).toBe('polite');
    expect(() => pressable(tree, '30 октября 2026')).toThrow();
    expect(pressable(tree, '29 октября 2026')).toBeDefined();
  });

  it('нажатие на день отдаёт дату и закрывает окно', () => {
    const { tree, onSelect, onClose } = mount();
    tap(tree, '5 октября 2026');
    expect(onSelect).toHaveBeenCalledWith('2026-10-05');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('недоступный день не выбирается', () => {
    const { tree, onSelect } = mount();
    expect(pressable(tree, '31 октября 2026').props.disabled).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('стрелки листают месяцы; в текущем месяце «вперёд» недоступна', () => {
    const { tree } = mount();
    expect(pressable(tree, 'Следующий месяц').props.accessibilityState).toEqual({ disabled: true });
    tap(tree, 'Предыдущий месяц');
    expect(texts(tree)).toContain('Сентябрь 2026');
    expect(pressable(tree, '30 сентября 2026').props.accessibilityState).toMatchObject({ disabled: false });
    expect(pressable(tree, 'Следующий месяц').props.accessibilityState).toEqual({ disabled: false });
    tap(tree, 'Следующий месяц');
    expect(texts(tree)).toContain('Октябрь 2026');
  });

  it('можно уйти в прошлый год: заголовок с годом', () => {
    const { tree } = mount({ value: '2026-01-10', today: '2026-01-15' });
    tap(tree, 'Предыдущий месяц');
    expect(texts(tree)).toContain('Декабрь 2025');
  });

  it('затемнение закрывает окно без выбора', () => {
    const { tree, onSelect, onClose } = mount();
    tap(tree, 'Закрыть');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
