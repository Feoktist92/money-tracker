import { Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';

import { SearchBar } from './SearchBar';

function render(props: Partial<React.ComponentProps<typeof SearchBar>> = {}) {
  let tree!: ReturnType<typeof create>;
  const handlers = { onQueryChange: jest.fn(), onOpenFilters: jest.fn() };
  act(() => {
    tree = create(<SearchBar query="" activeCount={0} {...handlers} {...props} />);
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
  return { tree, button, texts, ...handlers };
}

describe('SearchBar', () => {
  it('ввод в поле сообщает новый запрос', () => {
    const { tree, onQueryChange } = render();
    act(() => tree.root.findByType(TextInput).props.onChangeText('кофе'));
    expect(onQueryChange).toHaveBeenCalledWith('кофе');
  });

  it('крестик очистки есть только при непустом запросе и сбрасывает его', () => {
    expect(render().button('Очистить поиск')).toBeUndefined();
    const { button, onQueryChange } = render({ query: 'кофе' });
    act(() => button('Очистить поиск')!.props.onPress());
    expect(onQueryChange).toHaveBeenCalledWith('');
  });

  it('без фильтров на кнопке нет бейджа, подпись короткая', () => {
    const { button, texts } = render();
    expect(button('Фильтры')).toBeDefined();
    expect(texts()).toEqual([]);
  });

  it('с фильтрами на кнопке число условий, подпись его озвучивает', () => {
    const { button, texts, onOpenFilters } = render({ activeCount: 2 });
    expect(texts()).toEqual(['2']);
    act(() => button('Фильтры, выбрано 2')!.props.onPress());
    expect(onOpenFilters).toHaveBeenCalledTimes(1);
  });
});
