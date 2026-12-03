import { StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
import { PeriodSwitch } from '@/shared/ui/PeriodSwitch';

const MINUS = '−';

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
      <PeriodSwitch title={title} canGoNext={canGoNext} navigable={navigable} onPrev={onPrev} onNext={onNext} />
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
