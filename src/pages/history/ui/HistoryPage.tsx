import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountSheet } from '@/features/amount-entry';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { HistoryList, PeriodBar } from '@/widgets/history-list';

import { useHistoryActions } from '../model/useHistoryActions';
import { useHistoryScreen } from '../model/useHistoryScreen';

/** Вкладка «Операции»: период со сводкой, список по дням, правка суммы шторкой, удаление свайпом с отменой. */
export function HistoryPage() {
  const { data, error, canGoNext, goPrev, goNext } = useHistoryScreen();
  const actions = useHistoryActions(data?.today);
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
  return (
    <Screen>
      <PeriodBar
        title={data.title}
        canGoNext={canGoNext}
        onPrev={goPrev}
        onNext={goNext}
        expense={data.expense}
        income={data.income}
      />
      <HistoryList
        // Свой список на каждый период: прокрутка прошлого периода не переходит на следующий
        key={data.period}
        rows={data.rows}
        today={data.today}
        onOpen={actions.open}
        onDelete={(row) => void actions.remove(row)}
        emptyTitle="В этом периоде операций нет"
        emptyHint={canGoNext ? undefined : 'Перетащите монету на плитку на главном экране, чтобы записать расход.'}
      />
      <AmountSheet mode="edit" info={{}} recent={[]} onRecord={(draft) => void actions.save(draft)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
});
