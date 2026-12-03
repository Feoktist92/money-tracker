import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { delta } from '@/shared/lib/report';

import { DeltaText } from './DeltaText';

function mount(props: React.ComponentProps<typeof DeltaText>) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<DeltaText {...props} />);
  });
  return tree.root.findByType(Text);
}

describe('DeltaText', () => {
  it('фраза и озвучивание словами, без процента в озвучивании', () => {
    const text = mount({ delta: delta(1_320_000, 1_200_000), type: 'expense', than: 'в ноябре' });
    expect(String(text.props.children)).toContain('больше, чем в ноябре (+10%)');
    expect(text.props.accessibilityLabel).toBe('Изменение: на 1 200 рублей больше, чем в ноябре');
  });

  it('рост расходов и падение доходов — цвет перерасхода, одинаковый; рост доходов — другой', () => {
    const color = (props: React.ComponentProps<typeof DeltaText>) =>
      Object.assign({}, ...[mount(props).props.style].flat(5).filter(Boolean)).color;
    const bad1 = color({ delta: delta(2, 1), type: 'expense', than: 'x' });
    const bad2 = color({ delta: delta(1, 2), type: 'income', than: 'x' });
    const good = color({ delta: delta(2, 1), type: 'income', than: 'x' });
    expect(bad1).toBe(bad2);
    expect(good).not.toBe(bad1);
  });
});
