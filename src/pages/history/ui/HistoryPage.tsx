import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { activeFilterCount, filterRows, summarizePeriod } from '@/entities/transaction';
import { AmountSheet, useEntryStore } from '@/features/amount-entry';
import { FilterSheet } from '@/features/history-filter';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { HistoryList, PeriodBar, SearchBar } from '@/widgets/history-list';

import { useHistoryActions } from '../model/useHistoryActions';
import { useHistoryOptions } from '../model/useHistoryOptions';
import { useHistoryScreen } from '../model/useHistoryScreen';
import { useHistorySearch } from '../model/useHistorySearch';

/**
 * Вкладка «Операции»: период, поиск и фильтры, список по дням со сводкой найденного, правка суммы шторкой, удаление
 * свайпом с отменой.
 */
export function HistoryPage() {
  const search = useHistorySearch();
  const { allTime } = search.filter;
  const { data, error, canGoNext, goPrev, goNext } = useHistoryScreen(allTime);
  const editing = useEntryStore((state) => state.edit !== null);
  const options = useHistoryOptions(search.sheetOpen || editing);
  const actions = useHistoryActions(data?.today);
  const rows = useMemo(
    () => (data ? filterRows(data.rows, search.filter, search.query) : []),
    [data, search.filter, search.query],
  );
  const summary = useMemo(() => summarizePeriod(rows), [rows]);
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);
  if (!data) {
    if (!error) return <Screen />;
    return (
      <Screen>
        <View style={styles.message}>
          <AppText>Не удалось загрузить операции. Закройте приложение и откройте снова.</AppText>
        </View>
      </Screen>
    );
  }
  const filtering = search.query.trim() !== '' || activeFilterCount({ ...search.filter, allTime: false }) > 0;
  const dragHint = 'Перетащите монету на плитку на главном экране, чтобы записать расход.';
  const empty = filtering
    ? { title: 'Ничего не найдено', hint: 'Измените запрос или сбросьте фильтры.' }
    : allTime
      ? { title: 'Операций пока нет', hint: dragHint }
      : { title: 'В этом периоде операций нет', hint: canGoNext ? undefined : dragHint };
  return (
    <Screen>
      <PeriodBar
        title={data.title}
        canGoNext={canGoNext}
        navigable={!allTime}
        onPrev={goPrev}
        onNext={goNext}
        expense={summary.expense}
        income={summary.income}
      />
      <SearchBar
        query={search.query}
        onQueryChange={search.setQuery}
        activeCount={activeFilterCount(search.filter)}
        onOpenFilters={search.openSheet}
      />
      <HistoryList
        // Свой список на каждый период: прокрутка прошлого периода не переходит на следующий
        key={allTime ? 'all' : data.period}
        rows={rows}
        today={data.today}
        onOpen={actions.open}
        onDelete={(row) => void actions.remove(row)}
        emptyTitle={empty.title}
        emptyHint={empty.hint}
      />
      <AmountSheet
        mode="edit"
        info={{}}
        recent={[]}
        choices={options.choices}
        tags={options.tags}
        onCreateTag={actions.addTag}
        onRecord={(draft) => void actions.save(draft)}
      />
      <FilterSheet
        visible={search.sheetOpen}
        value={search.filter}
        {...options.filter}
        onApply={search.applyFilter}
        onClose={search.closeSheet}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
});
