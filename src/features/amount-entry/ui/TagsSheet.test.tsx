import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import type { Party } from '../model/session';
import { pressable, render, tap, texts } from './testUtils';
import { TagsSheet } from './TagsSheet';

const food = { id: 't1', name: 'еда' };
const home = { id: 't2', name: 'дом' };

function mount(props: Partial<React.ComponentProps<typeof TagsSheet>> = {}) {
  const handlers = {
    onChange: jest.fn(),
    onCreate: jest.fn(async (name: string): Promise<Party> => ({ id: 'new', name })),
    onClose: jest.fn(),
  };
  const tree = render(<TagsSheet tags={[food, home]} selected={['t2']} {...handlers} {...props} />);
  const type = (text: string) =>
    act(() =>
      tree.root
        .findAllByType(TextInput)
        .find((n) => n.props.accessibilityLabel === 'Новый тег')!
        .props.onChangeText(text),
    );
  const add = () => act(async () => pressable(tree, 'Добавить тег').props.onPress());
  return { tree, type, add, ...handlers };
}

describe('TagsSheet', () => {
  it('теги чипами, выбранные помечены; нажатие переключает и отдаёт новый набор', () => {
    const { tree, onChange } = mount();
    expect(pressable(tree, 'дом').props.accessibilityState).toEqual({ selected: true });
    expect(pressable(tree, 'еда').props.accessibilityState).toEqual({ selected: false });
    tap(tree, 'еда');
    expect(onChange).toHaveBeenLastCalledWith(['t2', 't1']);
    tap(tree, 'дом');
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('тегов нет: подсказка вместо чипов', () => {
    const { tree } = mount({ tags: [], selected: [] });
    expect(texts(tree)).toContain('Тегов пока нет. Добавьте первый ниже.');
  });

  it('новый тег: создаётся по нормализованному названию, выбирается, поле очищается', async () => {
    const { tree, type, add, onCreate, onChange } = mount({ tags: [], selected: [] });
    type('  #отпуск ');
    await add();
    expect(onCreate).toHaveBeenCalledWith('отпуск');
    expect(onChange).toHaveBeenCalledWith(['new']);
    expect(
      tree.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === 'Новый тег')!.props.value,
    ).toBe('');
  });

  it('Enter на клавиатуре добавляет тег так же, как кнопка', async () => {
    const { tree, type, onCreate } = mount({ tags: [], selected: [] });
    type('отпуск');
    await act(async () =>
      tree.root
        .findAllByType(TextInput)
        .find((n) => n.props.accessibilityLabel === 'Новый тег')!
        .props.onSubmitEditing(),
    );
    expect(onCreate).toHaveBeenCalledWith('отпуск');
  });

  it('повторное нажатие, пока тег создаётся, создаёт его один раз', async () => {
    let finish!: (tag: Party) => void;
    const onCreate = jest.fn(() => new Promise<Party>((resolve) => (finish = resolve)));
    const { type, tree } = mount({ onCreate });
    type('отпуск');
    const press = () => pressable(tree, 'Добавить тег').props.onPress();
    await act(async () => {
      void press();
      void press();
    });
    expect(onCreate).toHaveBeenCalledTimes(1);
    await act(async () => finish({ id: 'new', name: 'отпуск' }));
  });

  it('пустое название: ошибка под полем, тег не создаётся', async () => {
    const { tree, type, add, onCreate } = mount();
    type('  # ');
    await add();
    expect(texts(tree)).toContain('Введите название тега');
    expect(onCreate).not.toHaveBeenCalled();
    type('е');
    expect(texts(tree)).not.toContain('Введите название тега');
  });

  it('слишком длинное название отклоняется', async () => {
    const { tree, type, add, onCreate } = mount();
    type('я'.repeat(31));
    await add();
    expect(texts(tree)).toContain('Не длиннее 30 символов');
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('сбой создания: понятное сообщение, выбор не меняется', async () => {
    const onCreate = jest.fn().mockRejectedValue(new Error('база'));
    const { tree, type, add, onChange } = mount({ onCreate });
    type('отпуск');
    await add();
    expect(texts(tree)).toContain('Не удалось добавить тег. Попробуйте ещё раз.');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('если такой тег уже есть и выбран, второй раз он не добавляется в выбор', async () => {
    const onCreate = jest.fn(async () => home);
    const { type, add, onChange } = mount({ onCreate });
    type('дом');
    await add();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('«Готово» и затемнение закрывают окно', () => {
    const { tree, onClose } = mount();
    tap(tree, 'Готово');
    tap(tree, 'Закрыть');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
