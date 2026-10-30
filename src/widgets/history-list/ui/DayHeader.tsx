import { StyleSheet, View } from 'react-native';

import type { Kopecks } from '@/shared/lib/money';
import { dayLabel, type DateKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { dayTotalText } from '../model/rowView';

/** Заголовок дня: «Сегодня, 30 октября» слева, итог дня справа. Липкий: его закрепляет список. */
export function DayHeader({ date, total, today }: { date: DateKey; total: Kopecks | null; today: DateKey }) {
  const t = useTokens();
  const totalText = dayTotalText(total);
  const label = dayLabel(date, today);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={totalText ? `${label}, итог дня ${totalText}`.replaceAll('\u00A0', ' ') : label}
      style={[styles.root, { backgroundColor: t.ground }]}
    >
      <AppText variant="section" color={t.inkSecondary} style={styles.label}>
        {label}
      </AppText>
      {totalText ? (
        <AppText variant="section" color={t.inkSecondary}>
          {totalText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  label: { flex: 1 },
});
