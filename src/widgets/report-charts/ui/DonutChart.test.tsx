import { Text } from 'react-native';
import { Circle } from 'react-native-svg';
import { act, create } from 'react-test-renderer';

import { DonutChart } from './DonutChart';

function mount(segments: { value: number; color: string }[]) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <DonutChart segments={segments} size={100} thickness={20}>
        <Text>итог</Text>
      </DonutChart>,
    );
  });
  return tree;
}

describe('DonutChart', () => {
  it('трек и по одной дуге на ненулевой сегмент, цвета по порядку', () => {
    const circles = mount([
      { value: 60, color: '#111111' },
      { value: 0, color: '#222222' },
      { value: 40, color: '#333333' },
    ]).root.findAllByType(Circle);
    // первый круг — трек
    expect(circles).toHaveLength(3);
    expect(circles.slice(1).map((c) => c.props.stroke)).toEqual(['#111111', '#333333']);
  });

  it('дуги идут подряд: смещение второй равно длине первой с учётом зазора', () => {
    const [, first, second] = mount([
      { value: 50, color: '#aaaaaa' },
      { value: 50, color: '#bbbbbb' },
    ]).root.findAllByType(Circle);
    const circumference = 2 * Math.PI * 40;
    expect(-first!.props.strokeDashoffset).toBe(0);
    expect(-second!.props.strokeDashoffset).toBeCloseTo(circumference / 2, 5);
  });

  it('без данных — только трек', () => {
    expect(mount([]).root.findAllByType(Circle)).toHaveLength(1);
  });

  it('содержимое показывается в центре, а кольцо скрыто от TalkBack', () => {
    const tree = mount([{ value: 1, color: '#aaaaaa' }]);
    expect(tree.root.findAllByType(Text).map((n) => String(n.props.children))).toEqual(['итог']);
    const hidden = tree.root.findAll((n) => n.props.accessibilityElementsHidden === true);
    expect(hidden.length).toBeGreaterThan(0);
  });
});
