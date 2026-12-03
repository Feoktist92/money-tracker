import { Pressable, StyleSheet, View } from 'react-native';

import type { ReportType } from '@/entities/transaction';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import type { Delta } from '@/shared/lib/report';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { deltaShort, deltaTone } from '../model/deltaText';

export interface BreakdownRow {
  key: string;
  title: string;
  /** Вторая строка: «3 операции». */
  subtitle?: string;
  /** Цвет маркера: тот же, что у сегмента кольца; 'transparent' — место под маркер сохраняется (строка без сегмента), null — маркера нет (теги). */
  marker: string | null;
  /** Значок категории в кружке её цвета; у тегов нет. */
  icon?: { name: string; tile: string; strong: string };
  amount: Kopecks;
  /** Доля в целых процентах. */
  share: number;
  /** Изменение к прошлому периоду; null — не показывать. */
  delta: Delta | null;
  /** Строка целиком для TalkBack. */
  spoken: string;
  onPress?: () => void;
}

/**
 * Список строк разбивки (категории или теги): маркер цвета сегмента, значок, название, сумма, доля и изменение к
 * прошлому периоду. Строка с `onPress` — кнопка, иначе одна читаемая единица. Цвет изменения (хорошо/плохо) дублируется
 * знаком и словами в подписи TalkBack.
 */
export function BreakdownList({ rows, type }: { rows: readonly BreakdownRow[]; type: ReportType }) {
  const t = useTokens();
  return (
    <View style={[styles.list, { backgroundColor: t.surface }]}>
      {rows.map((row) => {
        const tone = row.delta ? deltaTone(row.delta, type) : 'neutral';
        const deltaColor = tone === 'bad' ? t.over.text : tone === 'good' ? t.accent : t.inkSecondary;
        const body = (
          <>
            {row.marker === null ? null : <View style={[styles.marker, { backgroundColor: row.marker }]} />}
            {row.icon ? (
              <View style={[styles.badge, { backgroundColor: row.icon.tile }]}>
                <AppIcon name={row.icon.name} size={18} color={row.icon.strong} />
              </View>
            ) : null}
            <View style={styles.text}>
              <AppText variant="label" numberOfLines={1}>
                {row.title}
              </AppText>
              {row.subtitle ? (
                <AppText variant="caption" color={t.inkSecondary} numberOfLines={1}>
                  {row.subtitle}
                </AppText>
              ) : null}
            </View>
            <View style={styles.numbers}>
              <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {formatMoney(row.amount, { kopecks: 'auto' })}
              </AppText>
              <AppText variant="caption" color={t.inkSecondary} numberOfLines={2} style={styles.numbersCaption}>
                {`${row.share}%`}
                {row.delta && row.delta.direction !== 'same' ? (
                  <AppText variant="caption" color={deltaColor}>
                    {` · ${deltaShort(row.delta)}`}
                  </AppText>
                ) : null}
              </AppText>
            </View>
          </>
        );
        return row.onPress ? (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={row.spoken}
            onPress={row.onPress}
            style={styles.row}
          >
            {body}
          </Pressable>
        ) : (
          <View key={row.key} accessible accessibilityLabel={row.spoken} style={styles.row}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: 20, paddingVertical: 4, overflow: 'hidden' },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  marker: { width: 10, height: 10, borderRadius: 5 },
  badge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  numbers: { alignItems: 'flex-end', gap: 2, maxWidth: '48%' },
  numbersCaption: { textAlign: 'right' },
});
