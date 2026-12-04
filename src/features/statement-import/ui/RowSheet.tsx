import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { formatMoney } from '@/shared/lib/money';
import { type DateKey, dayLabel } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';
import { useTokens } from '@/shared/theme/useTokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';
import { Chips } from '@/shared/ui/Chips';
import { PickerSheet } from '@/shared/ui/PickerSheet';

import { DEFAULT_CATEGORY } from '../model/defaults';
import {
  applyToSimilar,
  type Choice,
  choose,
  directionOf,
  matchingRows,
  type PreviewContext,
  type PreviewRow,
  type PreviewState,
  similarPattern,
  similarRule,
} from '../model/preview';

const ACTIONS = [
  { value: 'import', label: 'Импортировать' },
  { value: 'skip', label: 'Пропустить' },
] as const;

/**
 * Окно строки выписки: импортировать или пропустить, категория и «Для всех таких». Выбор действует после «Готово»;
 * закрытие окна ничего не меняет.
 */
export function RowSheet({
  item,
  context,
  state,
  today,
  onChange,
  onClose,
}: {
  item: PreviewRow;
  context: PreviewContext;
  state: PreviewState;
  today: DateKey;
  onChange: (next: PreviewState) => void;
  onClose: () => void;
}) {
  const t = useTokens();
  const { height } = useWindowDimensions();
  const direction = directionOf(item.row);
  const fallback = DEFAULT_CATEGORY[direction].name;
  const categories = context.categories.filter((c) => c.kind === direction);
  const options = [
    { value: '', label: fallback },
    // категория с тем же названием, что и пункт по умолчанию, — это он и есть
    ...categories.filter((c) => c.name !== fallback).map((c) => ({ value: c.id, label: c.name })),
  ];

  const [action, setAction] = useState<Choice['action']>(item.action);
  const [categoryId, setCategoryId] = useState(() =>
    options.some((o) => o.value === item.categoryId) ? item.categoryId! : '',
  );
  const [forAll, setForAll] = useState(false);

  const choice: Choice = { action, categoryId: action === 'import' && categoryId !== '' ? categoryId : null };
  const rule = similarRule(item.row, choice);
  const count = rule ? matchingRows(context, rule).length : 0;

  const apply = () => {
    onChange(forAll && rule ? applyToSimilar(context, state, rule) : choose(state, item.index, choice));
    onClose();
  };

  return (
    <PickerSheet
      title={`${formatMoney(item.row.amount, { sign: 'always' })} · ${dayLabel(item.row.date, today)}`}
      onClose={onClose}
    >
      <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={styles.body}>
        <AppText variant="caption" color={t.inkSecondary}>
          {item.row.text}
        </AppText>
        <Chips label="Действие" options={ACTIONS} value={action} onChange={setAction} onSurface />
        {action === 'import' ? (
          <Chips label="Категория" options={options} value={categoryId} onChange={setCategoryId} onSurface />
        ) : null}
      </ScrollView>
      {/* вне прокрутки: под длинным списком категорий флажок оставался бы за краем окна */}
      {similarPattern(item.row) ? (
        // высота одна и с подсказкой, и с флажком: иначе после выбора категории окно подпрыгивает под пальцем
        <View style={styles.similar}>
          {rule ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`Для всех таких: «${rule.pattern}»`}
              accessibilityState={{ checked: forAll }}
              onPress={() => setForAll((v) => !v)}
              style={styles.forAll}
            >
              <View style={[styles.box, { borderColor: t.accent, backgroundColor: forAll ? t.accent : 'transparent' }]}>
                {forAll ? <AppIcon name="check" size={16} color={t.onAccent} /> : null}
              </View>
              <View style={styles.forAllText}>
                <AppText variant="label" numberOfLines={2}>{`Для всех таких: «${rule.pattern}»`}</AppText>
                <AppText variant="caption" color={t.inkSecondary}>
                  {`${count} ${pluralRu(count, ['операция', 'операции', 'операций'])} в выписке; запомнится для следующих`}
                </AppText>
              </View>
            </Pressable>
          ) : (
            <AppText variant="caption" color={t.inkSecondary}>
              Выберите категорию, чтобы запомнить её для таких же операций.
            </AppText>
          )}
        </View>
      ) : null}
      <ActionButton label="Готово" onPress={apply} />
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingBottom: 4 },
  similar: { minHeight: 80, justifyContent: 'center' },
  forAll: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  forAllText: { flex: 1, gap: 2 },
});
