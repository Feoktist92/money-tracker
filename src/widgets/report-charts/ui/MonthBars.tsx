import { Pressable, StyleSheet, View } from 'react-native';

import type { PeriodKey } from '@/shared/lib/period';
import { useChartPalette, useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

export interface MonthBar {
  period: PeriodKey;
  /** Короткая подпись под столбцами: «Дек» (при старте периода не с 1-го — месяц, в котором он начался). */
  label: string;
  expense: number;
  income: number;
  selected: boolean;
  /** Подпись столбцов для TalkBack: «Ноябрь: расходы 12 000 рублей, доходы 50 000 рублей». */
  spoken: string;
}

const MIN_BAR = 2;

/**
 * Расходы и доходы по периодам парами столбцов (колонка ≥ 48 dp на экране шире 300 dp); выбранный период выделен. Высота столбцов пропорциональна наибольшей
 * сумме среди всех показанных. Нажатие на столбец выбирает период. Суммы на столбцах не подписаны (нет места): их
 * читает TalkBack, а для выбранного периода они есть в итоге страницы. Нулевой период — тонкая линия, не пустота.
 */
export function MonthBars({
  items,
  height = 120,
  onSelect,
}: {
  items: readonly MonthBar[];
  height?: number;
  onSelect: (period: PeriodKey) => void;
}) {
  const t = useTokens();
  const palette = useChartPalette();
  const expenseColor = palette.segments[0]!;
  const incomeColor = palette.segments[1]!;
  const max = Math.max(1, ...items.flatMap((item) => [item.expense, item.income]));
  const bar = (value: number) => Math.max(MIN_BAR, Math.round((value / max) * height));
  return (
    <View>
      <View style={styles.row}>
        {items.map((item) => (
          <Pressable
            key={item.period}
            accessibilityRole="button"
            accessibilityLabel={item.spoken}
            accessibilityState={{ selected: item.selected }}
            onPress={() => onSelect(item.period)}
            style={[styles.column, item.selected && { backgroundColor: t.tonal }]}
          >
            <View style={[styles.bars, { height }]}>
              <View style={[styles.bar, { height: bar(item.expense), backgroundColor: expenseColor }]} />
              <View style={[styles.bar, { height: bar(item.income), backgroundColor: incomeColor }]} />
            </View>
            <AppText
              variant="caption"
              weight={item.selected ? 600 : 400}
              color={item.selected ? t.onTonal : t.inkSecondary}
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
            >
              {item.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Legend color={expenseColor} label="Расходы" />
        <Legend color={incomeColor} label="Доходы" />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const t = useTokens();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.marker, { backgroundColor: color }]} />
      <AppText variant="caption" color={t.inkSecondary}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  column: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 16,
  },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 9, borderRadius: 3 },
  legend: { flexDirection: 'row', gap: 16, paddingTop: 8, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  marker: { width: 10, height: 10, borderRadius: 5 },
});
