import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { EMPTY_FILTER, type HistoryFilter } from '@/entities/transaction';
import { useKeyboardInset } from '@/shared/lib/keyboard';
import { ActionButton } from '@/shared/ui/ActionButton';
import { Chips } from '@/shared/ui/Chips';
import { Field } from '@/shared/ui/Field';
import { KeyboardAwareScroll } from '@/shared/ui/KeyboardAwareScroll';
import { MultiChips } from '@/shared/ui/MultiChips';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

import { draftFromFilter, type FilterDraft, validateFilterDraft } from '../model/filterForm';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSheetProps {
  visible: boolean;
  /** Применённые сейчас фильтры: форма открывается с ними. */
  value: HistoryFilter;
  accounts: readonly FilterOption[];
  expenseCategories: readonly FilterOption[];
  incomeCategories: readonly FilterOption[];
  /** Все теги; без них раздел «Теги» не показывается. */
  tags?: readonly FilterOption[];
  onApply: (filter: HistoryFilter) => void;
  onClose: () => void;
}

const TYPES = [
  { value: 'all', label: 'Все' },
  { value: 'expense', label: 'Расходы' },
  { value: 'income', label: 'Доходы' },
  { value: 'transfer', label: 'Переводы' },
] as const;

const SCOPES = [
  { value: 'period', label: 'Выбранный период' },
  { value: 'all', label: 'За всё время' },
] as const;

/**
 * Шторка «Фильтры» во весь экран: тип, период, счета, категории, теги, сумма «от / до». Форма держит черновик и отдаёт
 * фильтр только по «Применить»; «Назад» закрывает шторку без изменений. О базе не знает: варианты приходят пропсами.
 * Ошибка суммы показывается, когда из поля ушли: иначе она (live region) появлялась и озвучивалась бы на каждую цифру.
 */
export function FilterSheet({ visible, ...props }: FilterSheetProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={props.onClose}
    >
      {/* форма монтируется при каждом открытии: черновик всегда начинается с применённых фильтров */}
      {visible ? <FilterForm {...props} /> : null}
    </Modal>
  );
}

function FilterForm({
  value,
  accounts,
  expenseCategories,
  incomeCategories,
  tags = [],
  onApply,
  onClose,
}: Omit<FilterSheetProps, 'visible'>) {
  const [draft, setDraft] = useState<FilterDraft>(() => draftFromFilter(value));
  // На Android 16 окно не сжимается: пока открыта клавиатура, кнопки оказались бы под ней, поэтому прячем их до «OK» или «Назад»
  const keyboardOpen = useKeyboardInset() > 0;
  const [touched, setTouched] = useState({ amountMin: false, amountMax: false });
  const patch = (changes: Partial<FilterDraft>) => setDraft((current) => ({ ...current, ...changes }));
  const validation = validateFilterDraft(draft);
  const errors = validation.ok ? {} : validation.errors;
  const touch = (field: 'amountMin' | 'amountMax') => setTouched((current) => ({ ...current, [field]: true }));

  return (
    <Screen bottomInset>
      <ScreenHeader title="Фильтры" onBack={onClose} />
      <KeyboardAwareScroll contentContainerStyle={styles.content}>
        <Chips label="Тип" options={TYPES} value={draft.type} onChange={(type) => patch({ type })} />
        <Chips
          label="Период"
          options={SCOPES}
          value={draft.allTime ? 'all' : 'period'}
          onChange={(scope) => patch({ allTime: scope === 'all' })}
        />
        {accounts.length > 0 ? (
          <MultiChips
            label="Счета"
            options={accounts}
            values={draft.accountIds}
            onChange={(accountIds) => patch({ accountIds })}
          />
        ) : null}
        {expenseCategories.length > 0 ? (
          <MultiChips
            label="Категории расходов"
            options={expenseCategories}
            values={draft.categoryIds}
            onChange={(categoryIds) => patch({ categoryIds })}
          />
        ) : null}
        {incomeCategories.length > 0 ? (
          <MultiChips
            label="Категории доходов"
            options={incomeCategories}
            values={draft.categoryIds}
            onChange={(categoryIds) => patch({ categoryIds })}
          />
        ) : null}
        {tags.length > 0 ? (
          <MultiChips label="Теги" options={tags} values={draft.tagIds} onChange={(tagIds) => patch({ tagIds })} />
        ) : null}
        <View style={styles.amounts}>
          <View style={styles.amount}>
            <Field
              label="Сумма от, ₽"
              keyboardType="numeric"
              value={draft.amountMin}
              onChangeText={(amountMin) => patch({ amountMin })}
              onBlur={() => touch('amountMin')}
              error={touched.amountMin ? errors.amountMin : undefined}
            />
          </View>
          <View style={styles.amount}>
            <Field
              label="Сумма до, ₽"
              keyboardType="numeric"
              value={draft.amountMax}
              onChangeText={(amountMax) => patch({ amountMax })}
              onBlur={() => touch('amountMax')}
              error={touched.amountMax ? errors.amountMax : undefined}
            />
          </View>
        </View>
      </KeyboardAwareScroll>
      {keyboardOpen ? null : (
        <View style={styles.footer}>
          <View style={styles.button}>
            <ActionButton
              label="Сбросить"
              variant="secondary"
              onPress={() => setDraft(draftFromFilter(EMPTY_FILTER))}
            />
          </View>
          <View style={styles.button}>
            <ActionButton
              label="Применить"
              disabled={!validation.ok}
              onPress={() => {
                if (validation.ok) onApply(validation.value);
              }}
            />
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 24 },
  amounts: { flexDirection: 'row', gap: 12 },
  amount: { flex: 1 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  button: { flex: 1 },
});
