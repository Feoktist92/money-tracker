import { AmountSheet } from '@/features/amount-entry';
import { HistoryList, PeriodBar } from '@/widgets/history-list';
import { Screen } from '@/shared/ui/Screen';

import { useHistoryActions } from '../model/useHistoryActions';
import { useHistoryScreen } from '../model/useHistoryScreen';

/** Вкладка «Операции»: период со сводкой, список по дням, правка суммы шторкой, удаление свайпом с отменой. */
export function HistoryPage() {
  const { data, canGoNext, goPrev, goNext } = useHistoryScreen();
  const actions = useHistoryActions(data?.today);
  if (!data) return <Screen />;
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
        rows={data.rows}
        today={data.today}
        onOpen={actions.open}
        onDelete={(row) => void actions.remove(row)}
        emptyTitle="В этом периоде операций нет"
        emptyHint="Перетащите монету на плитку на главном экране, чтобы записать расход."
      />
      <AmountSheet mode="edit" info={{}} recent={[]} onRecord={(draft) => void actions.save(draft)} />
    </Screen>
  );
}
