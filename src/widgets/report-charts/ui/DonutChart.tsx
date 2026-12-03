import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTokens } from '@/shared/theme/useTokens';

import { donutArcs, type DonutSegment } from '../model/donut';

const GAP = 2;

/**
 * Кольцо долей: сегменты по порядку от верхней точки по часовой стрелке, в центре `children` (итог). Без данных — только
 * трек. Это картинка: всё, что на ней, повторяет список под ней, поэтому для TalkBack кольцо скрыто целиком.
 */
export function DonutChart({
  segments,
  size = 176,
  thickness = 24,
  children,
}: {
  segments: readonly DonutSegment[];
  size?: number;
  thickness?: number;
  children?: ReactNode;
}) {
  const t = useTokens();
  const radius = (size - thickness) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const arcs = donutArcs(segments, circumference, GAP);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={radius} stroke={t.divider} strokeWidth={thickness} fill="none" />
        {arcs.map((arc, index) => (
          <Circle
            key={`${index}-${arc.color}`}
            cx={center}
            cy={center}
            r={radius}
            stroke={arc.color}
            strokeWidth={thickness}
            fill="none"
            strokeDasharray={`${arc.length} ${circumference - arc.length}`}
            strokeDashoffset={-arc.start}
            transform={`rotate(-90 ${center} ${center})`}
          />
        ))}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 28 },
});
