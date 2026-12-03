import { Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';

import { LimitFields } from './LimitFields';

const NB = ' ';

function mount(props: Partial<React.ComponentProps<typeof LimitFields>> = {}) {
  const handlers = { onSaveLimit: jest.fn(), onSaveOverride: jest.fn() };
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <LimitFields monthlyLimit={1_800_000} override={null} periodTitle="Декабрь" {...handlers} {...props} />,
    );
  });
  const input = (label: string) =>
    tree.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === label)!;
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  return { tree, input, button, texts, ...handlers };
}

describe('LimitFields', () => {
  it('поля начинаются с сохранённых значений, кнопки «Сохранить» недоступны, пока ничего не менялось', () => {
    const { input, button } = mount({ override: 2_000_000 });
    expect(input('Лимит в месяц, ₽').props.value).toBe('18000');
    expect(input('Только на декабрь, ₽').props.value).toBe('20000');
    expect(button('Сохранить лимит').props.accessibilityState).toEqual({ disabled: true });
    expect(button('Сохранить на месяц').props.accessibilityState).toEqual({ disabled: true });
  });

  it('новый общий лимит сохраняется в копейках', () => {
    const { input, button, onSaveLimit } = mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText('20 000,5'));
    act(() => button('Сохранить лимит').props.onPress());
    expect(onSaveLimit).toHaveBeenCalledWith(2_000_050);
  });

  it('пустой общий лимит — снять лимит (null)', () => {
    const { input, button, onSaveLimit } = mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText(''));
    act(() => button('Сохранить лимит').props.onPress());
    expect(onSaveLimit).toHaveBeenCalledWith(null);
  });

  it('лимит месяца сохраняется отдельно и не трогает общий', () => {
    const { input, button, onSaveLimit, onSaveOverride } = mount();
    act(() => input('Только на декабрь, ₽').props.onChangeText('25000'));
    act(() => button('Сохранить на месяц').props.onPress());
    expect(onSaveOverride).toHaveBeenCalledWith(2_500_000);
    expect(onSaveLimit).not.toHaveBeenCalled();
  });

  it('«Сбросить» доступна только при лимите месяца, очищает поле и снимает переопределение', () => {
    const none = mount();
    expect(none.button('Сбросить').props.accessibilityState).toEqual({ disabled: true });
    const { input, button, onSaveOverride } = mount({ override: 2_000_000 });
    act(() => button('Сбросить').props.onPress());
    expect(onSaveOverride).toHaveBeenCalledWith(null);
    expect(input('Только на декабрь, ₽').props.value).toBe('');
  });

  it('ошибка показывается после ухода из поля, кнопка недоступна сразу', () => {
    const { input, button, texts, onSaveLimit } = mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText('0'));
    expect(texts()).not.toContain('Лимит должен быть больше нуля');
    expect(button('Сохранить лимит').props.accessibilityState).toEqual({ disabled: true });
    act(() => input('Лимит в месяц, ₽').props.onBlur());
    expect(texts()).toContain('Лимит должен быть больше нуля');
    act(() => button('Сохранить лимит').props.onPress());
    expect(onSaveLimit).not.toHaveBeenCalled();
  });

  it('подсказка говорит, какой лимит действует сейчас', () => {
    expect(mount().texts()).toContain(`Сейчас действует общий лимит 18${NB}000${NB}₽`);
    expect(mount({ override: 2_000_000 }).texts()).toContain(`Сейчас действует лимит месяца 20${NB}000${NB}₽`);
    expect(mount({ monthlyLimit: null }).texts()).toContain('Сейчас лимита нет');
  });

  it('то же значение, что сохранено, — не изменение (в том числе с лишними нулями и пробелами)', () => {
    const { input, button } = mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText('18 000,00'));
    expect(button('Сохранить лимит').props.accessibilityState).toEqual({ disabled: true });
  });
});
