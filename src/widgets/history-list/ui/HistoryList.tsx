import { type ReactElement, useMemo } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';

import { groupByDay, type HistoryRow } from '@/entities/transaction';
import type { DateKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { DayHeader } from './DayHeader';
import { TransactionRow } from './TransactionRow';

/**
 * Список операций по дням: липкие заголовки с итогом дня, строки со свайпом. Данных и базы не знает: строки и
 * обработчики приходят пропсами; `header` кладётся над списком и прокручивается вместе с ним (сводка периода).
 */
export function HistoryList({
  rows,
  today,
  onOpen,
  onDelete,
  header,
  emptyTitle,
  emptyHint,
  bottomPadding = 24,
}: {
  rows: readonly HistoryRow[];
  today: DateKey;
  onOpen: (row: HistoryRow) => void;
  onDelete: (row: HistoryRow) => void;
  header?: ReactElement | null;
  emptyTitle: string;
  emptyHint?: string;
  bottomPadding?: number;
}) {
  const t = useTokens();
  const sections = useMemo(() => groupByDay(rows).map((day) => ({ ...day, key: day.date, data: day.rows })), [rows]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(row) => row.id}
      stickySectionHeadersEnabled
      // Поле поиска над списком: тап по строке и свайп работают при открытой клавиатуре, прокрутка её прячет
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={header}
      renderSectionHeader={({ section }) => <DayHeader date={section.date} total={section.total} today={today} />}
      renderItem={({ item, index, section }) => (
        <View style={[styles.item, index === section.data.length - 1 && styles.lastItem]}>
          <TransactionRow row={item} today={today} onOpen={onOpen} onDelete={onDelete} />
        </View>
      )}
      ListEmptyComponent={
        <View style={styles.empty}>
          <AppText variant="titleApp" style={styles.emptyText}>
            {emptyTitle}
          </AppText>
          {emptyHint ? (
            <AppText color={t.inkSecondary} style={styles.emptyText}>
              {emptyHint}
            </AppText>
          ) : null}
        </View>
      }
      contentContainerStyle={{ paddingBottom: bottomPadding }}
    />
  );
}

const styles = StyleSheet.create({
  item: { paddingHorizontal: 12, paddingBottom: 2, overflow: 'hidden' },
  lastItem: { paddingBottom: 8 },
  empty: { paddingHorizontal: 32, paddingTop: 64, gap: 8, alignItems: 'center' },
  emptyText: { textAlign: 'center' },
});
