import { StyleSheet, View } from 'react-native';

import type { CategoryMonth } from '@/shared/lib/carry';
import type { PeriodKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { monthTableRows } from '../model/monthTable';

const COLUMNS = ['Месяц', 'Лимит', 'Перенос', 'Расход', 'Остаток'] as const;

/**
 * Пять столбцов на узком экране: при системном масштабе шрифта 1,3 подписи и суммы не помещались и обрезались («Пере…»,
 * «+12 3…»). Масштаб в таблице ограничен, а текст ячеек при нехватке места сжимается, а не обрезается: цифры денег
 * обрезать нельзя. Строка целиком читается TalkBack, поэтому смысл не страдает.
 */
const MAX_FONT_SCALE = 1.15;
const FIT = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.7,
  maxFontSizeMultiplier: MAX_FONT_SCALE,
};

/**
 * Таблица «как копился остаток»: месяцы цепочки переноса от старого к выбранному, у каждого лимит, перенос, расход и
 * остаток. Выбранный месяц выделен, перерасход окрашен. Каждая строка читается TalkBack одной фразой.
 */
export function MonthsTable({
  months,
  selected,
  titleOf,
}: {
  months: readonly CategoryMonth[];
  selected: PeriodKey;
  titleOf: (period: PeriodKey) => string;
}) {
  const t = useTokens();
  const rows = monthTableRows(months, selected, titleOf);
  return (
    <View style={[styles.table, { backgroundColor: t.surface }]}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {COLUMNS.map((name, index) => (
          <AppText
            key={name}
            variant="caption"
            color={t.inkSecondary}
            {...FIT}
            style={index === 0 ? styles.month : styles.cell}
          >
            {name}
          </AppText>
        ))}
      </View>
      {rows.map((row) => (
        <View
          key={row.period}
          accessible
          accessibilityLabel={row.spoken}
          accessibilityState={{ selected: row.selected }}
          style={[styles.row, row.selected && { backgroundColor: t.tonal }]}
        >
          <AppText variant="caption" numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.month}>
            {row.title}
          </AppText>
          <AppText variant="caption" {...FIT} style={styles.cell}>
            {row.limit}
          </AppText>
          <AppText variant="caption" color={row.carry === '—' ? t.inkSecondary : t.carry} {...FIT} style={styles.cell}>
            {row.carry}
          </AppText>
          <AppText variant="caption" {...FIT} style={styles.cell}>
            {row.spent}
          </AppText>
          <AppText variant="caption" color={row.overspent ? t.over.text : t.ink} {...FIT} style={styles.cell}>
            {row.closing}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { borderRadius: 20, paddingVertical: 8, overflow: 'hidden' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  month: { flex: 1.5 },
  cell: { flex: 1, textAlign: 'right' },
});
