import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

const MINUS = '−';

function ArrowButton({
  label,
  direction,
  disabled,
  onPress,
}: {
  label: string;
  direction: 'prev' | 'next';
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.arrow, disabled && styles.disabled]}
    >
      <AppIcon name={direction === 'prev' ? 'chevron-left' : 'chevron-right'} size={24} color={t.ink} />
    </Pressable>
  );
}

/**
 * Шапка истории: «‹ Октябрь ›» листает периоды (вперёд нельзя дальше текущего), под ней сводка периода «Расходы · Доходы».
 * Переводы между своими счетами в сводку не входят.
 */
export function PeriodBar({
  title,
  canGoNext,
  navigable = true,
  onPrev,
  onNext,
  expense,
  income,
}: {
  title: string;
  canGoNext: boolean;
  /** false — период не выбирается (поиск «за всё время»): обе стрелки неактивны. */
  navigable?: boolean;
  onPrev: () => void;
  onNext: () => void;
  expense: Kopecks;
  income: Kopecks;
}) {
  const t = useTokens();
  const expenseText = `${expense === 0 ? '' : MINUS}${formatMoney(expense, { kopecks: 'never', sign: 'never' })}`;
  const incomeText = `${income === 0 ? '' : '+'}${formatMoney(income, { kopecks: 'never', sign: 'never' })}`;
  return (
    <View style={styles.root}>
      <View style={styles.nav}>
        <ArrowButton label="Предыдущий период" direction="prev" disabled={!navigable} onPress={onPrev} />
        <AppText variant="titleApp" style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </AppText>
        <ArrowButton label="Следующий период" direction="next" disabled={!navigable || !canGoNext} onPress={onNext} />
      </View>
      <View
        accessible
        accessibilityLabel={`Расходы ${expenseText}, доходы ${incomeText}`.replaceAll('\u00A0', ' ')}
        style={[styles.summary, { backgroundColor: t.surface }]}
      >
        <View style={styles.cell}>
          <AppText variant="caption" color={t.inkSecondary}>
            Расходы
          </AppText>
          <AppText variant="label">{expenseText}</AppText>
        </View>
        <View style={styles.cell}>
          <AppText variant="caption" color={t.inkSecondary}>
            Доходы
          </AppText>
          <AppText variant="label" color={t.accent}>
            {incomeText}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8, paddingBottom: 4 },
  nav: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  title: { flex: 1, textAlign: 'center' },
  summary: {
    marginHorizontal: 12,
    borderRadius: 20,
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 16,
  },
  cell: { flex: 1, gap: 2 },
});
