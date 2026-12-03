import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { ActionButton } from '@/shared/ui/ActionButton';
import { Field } from '@/shared/ui/Field';

import { checkLimit, limitText } from '../model/limitForm';

/**
 * Лимиты категории: общий («Лимит в месяц») и только на выбранный месяц. Каждый сохраняется своей кнопкой; пустой общий
 * лимит — без лимита, пустой лимит месяца (или «Сбросить») возвращает общий. Поля начинаются с сохранённых значений,
 * поэтому при смене месяца страница создаёт компонент заново (`key`). Ошибка показывается, когда из поля ушли.
 */
export function LimitFields({
  monthlyLimit,
  override,
  periodTitle,
  onSaveLimit,
  onSaveOverride,
}: {
  monthlyLimit: Kopecks | null;
  override: Kopecks | null;
  /** Название выбранного периода («Декабрь»): подпись поля лимита месяца. */
  periodTitle: string;
  onSaveLimit: (limit: Kopecks | null) => void;
  onSaveOverride: (amount: Kopecks | null) => void;
}) {
  const [limit, setLimit] = useState(() => limitText(monthlyLimit));
  const [month, setMonth] = useState(() => limitText(override));
  const [touched, setTouched] = useState({ limit: false, month: false });
  const limitCheck = checkLimit(limit);
  const monthCheck = checkLimit(month);
  const limitChanged = limitCheck.ok && limitCheck.value !== monthlyLimit;
  const monthChanged = monthCheck.ok && monthCheck.value !== override;
  const touch = (field: 'limit' | 'month') => setTouched((current) => ({ ...current, [field]: true }));

  const acting = override === null ? monthlyLimit : override;
  const actingHint =
    acting === null
      ? 'Сейчас лимита нет'
      : override === null
        ? `Сейчас действует общий лимит ${formatMoney(acting, { kopecks: 'auto' })}`
        : `Сейчас действует лимит месяца ${formatMoney(acting, { kopecks: 'auto' })}`;

  return (
    <View style={styles.root}>
      <Field
        label="Лимит в месяц, ₽"
        hint="Пусто — без лимита"
        keyboardType="numeric"
        value={limit}
        onChangeText={setLimit}
        onBlur={() => touch('limit')}
        error={touched.limit && !limitCheck.ok ? limitCheck.error : undefined}
      />
      <ActionButton
        label="Сохранить лимит"
        variant="secondary"
        disabled={!limitChanged}
        onPress={() => {
          if (limitCheck.ok) onSaveLimit(limitCheck.value);
        }}
      />
      <Field
        label={`Только на ${periodTitle.toLowerCase()}, ₽`}
        hint={actingHint}
        keyboardType="numeric"
        value={month}
        onChangeText={setMonth}
        onBlur={() => touch('month')}
        error={touched.month && !monthCheck.ok ? monthCheck.error : undefined}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <ActionButton
            label="Сохранить на месяц"
            variant="secondary"
            disabled={!monthChanged}
            onPress={() => {
              if (monthCheck.ok) onSaveOverride(monthCheck.value);
            }}
          />
        </View>
        <View style={styles.half}>
          <ActionButton
            label="Сбросить"
            variant="secondary"
            disabled={override === null}
            onPress={() => {
              setMonth('');
              onSaveOverride(null);
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});
