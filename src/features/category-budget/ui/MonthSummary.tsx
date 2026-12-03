import { StyleSheet, View } from 'react-native';

import type { TileState } from '@/entities/budget';
import type { CategoryMonth } from '@/shared/lib/carry';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { spokenSummary, summaryRows } from '../model/monthSummary';

/** Расчёт выбранного месяца карточкой: лимит, перенос, доступно, потрачено, осталось (цвет по состоянию). Для TalkBack — одной фразой. */
export function MonthSummary(props: {
  month: CategoryMonth;
  state: TileState;
  hasLimit: boolean;
  hasOverride: boolean;
  carryFrom: string;
}) {
  const t = useTokens();
  const rows = summaryRows(props);
  const colors = { normal: t.ink, carry: t.carry, near: t.near.text, over: t.over.text };
  return (
    <View accessible accessibilityLabel={spokenSummary(rows)} style={[styles.card, { backgroundColor: t.surface }]}>
      {rows.map((row) => (
        <View key={row.key} style={styles.row}>
          <View style={styles.label}>
            <AppText variant={row.key === 'remaining' ? 'label' : 'caption'} color={t.inkSecondary}>
              {row.label}
            </AppText>
            {row.note ? (
              <AppText variant="caption" color={t.inkSecondary}>
                {row.note}
              </AppText>
            ) : null}
          </View>
          <AppText variant="label" color={colors[row.tone]} numberOfLines={1} style={styles.value}>
            {row.value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { flex: 1 },
  value: { flexShrink: 0, textAlign: 'right' },
});
