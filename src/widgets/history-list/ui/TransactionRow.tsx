import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';

import type { HistoryRow } from '@/entities/transaction';
import type { DateKey } from '@/shared/lib/period';
import { useCategoryColor, useCoinColors, useCoinIconColors, useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { rowView } from '../model/rowView';

const ACTIONS = [
  { name: 'edit', label: 'Изменить' },
  { name: 'delete', label: 'Удалить' },
];

/** Значок строки: у расхода и дохода — категория в кружке её цвета, у перевода — нейтральный значок перевода. */
function RowIcon({ row }: { row: HistoryRow }) {
  const category = useCategoryColor(row.category?.color ?? 'violet');
  const fills = useCoinColors();
  const onFill = useCoinIconColors();
  if (row.type === 'transfer') {
    const key = Object.hasOwn(fills, row.fromAccount?.color ?? '')
      ? (row.fromAccount!.color as keyof typeof fills)
      : 'violet';
    return (
      <View style={[styles.badge, { backgroundColor: fills[key] }]}>
        <AppIcon name={row.fromAccount?.icon ?? 'credit-card'} size={20} color={onFill[key]} />
      </View>
    );
  }
  return (
    <View style={[styles.badge, { backgroundColor: category.tile }]}>
      <AppIcon name={row.category?.icon ?? 'shapes'} size={20} color={category.strong} />
    </View>
  );
}

/** Содержимое строки: значок, название и подпись слева, сумма справа. */
function RowBody({ row, today }: { row: HistoryRow; today: DateKey }) {
  const t = useTokens();
  const view = rowView(row, today);
  const amountColor = view.tone === 'income' ? t.accent : view.tone === 'transfer' ? t.inkSecondary : t.ink;
  return (
    <>
      <RowIcon row={row} />
      <View style={styles.text}>
        <AppText variant="label" numberOfLines={1}>
          {view.title}
        </AppText>
        {view.subtitle ? (
          <AppText variant="caption" color={t.inkSecondary} numberOfLines={1}>
            {view.subtitle}
          </AppText>
        ) : null}
      </View>
      <AppText variant="label" color={amountColor} style={styles.amount} numberOfLines={1}>
        {view.amountText}
      </AppText>
    </>
  );
}

/** Строка операции только для чтения (без нажатия и свайпа): список операций на экране категории. Для TalkBack читается целиком. */
export function OperationRow({ row, today }: { row: HistoryRow; today: DateKey }) {
  const t = useTokens();
  return (
    <View
      accessible
      accessibilityLabel={rowView(row, today).label}
      style={[styles.row, { backgroundColor: t.surface }]}
    >
      <RowBody row={row} today={today} />
    </View>
  );
}

/**
 * Строка истории: значок, название и подпись слева, сумма справа. Нажатие — правка; свайп влево открывает красную
 * кнопку «Удалить». Для TalkBack те же действия («Изменить», «Удалить») доступны меню действий строки.
 */
export function TransactionRow({
  row,
  today,
  onOpen,
  onDelete,
}: {
  row: HistoryRow;
  today: DateKey;
  onOpen: (row: HistoryRow) => void;
  onDelete: (row: HistoryRow) => void;
}) {
  const t = useTokens();
  const swipe = useRef<Swipeable>(null);
  const view = rowView(row, today);

  return (
    <Swipeable
      ref={swipe}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Удалить: ${view.title}`}
          onPress={() => {
            swipe.current?.close();
            onDelete(row);
          }}
          style={[styles.delete, { backgroundColor: t.over.tile }]}
        >
          <AppIcon name="trash" size={20} color={t.over.text} />
          <AppText variant="label" color={t.over.text}>
            Удалить
          </AppText>
        </Pressable>
      )}
    >
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={view.label}
        accessibilityHint="Изменить сумму и комментарий"
        accessibilityActions={ACTIONS}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') onDelete(row);
          else onOpen(row);
        }}
        onPress={() => onOpen(row)}
        style={[styles.row, { backgroundColor: t.surface }]}
      >
        <RowBody row={row} today={today} />
      </Pressable>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  amount: { flexShrink: 0, maxWidth: '45%' },
  delete: { width: 96, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
