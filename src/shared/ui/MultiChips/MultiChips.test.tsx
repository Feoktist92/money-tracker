import { act, create } from 'react-test-renderer';

import { MultiChips } from './MultiChips';

function render(values: string[] = []) {
  let tree!: ReturnType<typeof create>;
  const onChange = jest.fn();
  act(() => {
    tree = create(
      <MultiChips
        label="Счета"
        options={[
          { value: 'a', label: 'Основная' },
          { value: 'b', label: 'Накопления' },
        ]}
        values={values}
        onChange={onChange}
      />,
    );
  });
  const chip = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  return { chip, onChange };
}

describe('MultiChips', () => {
  it('выбранные варианты помечены, остальные нет', () => {
    const { chip } = render(['b']);
    expect(chip('Накопления').props.accessibilityState).toEqual({ selected: true });
    expect(chip('Основная').props.accessibilityState).toEqual({ selected: false });
  });

  it('нажатие добавляет вариант к выбранным, сохраняя порядок выбора', () => {
    const { chip, onChange } = render(['b']);
    act(() => chip('Основная').props.onPress());
    expect(onChange).toHaveBeenCalledWith(['b', 'a']);
  });

  it('повторное нажатие снимает вариант', () => {
    const { chip, onChange } = render(['a', 'b']);
    act(() => chip('Основная').props.onPress());
    expect(onChange).toHaveBeenCalledWith(['b']);
  });
});
