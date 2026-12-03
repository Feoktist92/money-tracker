import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { ActionButton } from '@/shared/ui/ActionButton';
import { Field } from '@/shared/ui/Field';

import { checkLimit, limitText } from '../model/limitForm';

/**
 * Поле лимита с кнопкой сохранения. Держит свой черновик: родитель пересоздаёт поле (`key`) только когда изменилось
 * его собственное сохранённое значение, поэтому сохранение соседнего поля чужой черновик не стирает. Кнопка недоступна,
 * пока значение не изменилось; при неверном вводе она активна, а нажатие показывает ошибку (на Android нажатие кнопки не
 * снимает фокус с поля, и ошибка «после ухода из поля» иначе не появилась бы).
 */
function LimitField({
  label,
  hint,
  saved,
  saveLabel,
  onSave,
}: {
  label: string;
  hint: string;
  saved: Kopecks | null;
  saveLabel: string;
  onSave: (value: Kopecks | null) => void;
}) {
  const [text, setText] = useState(() => limitText(saved));
  const [touched, setTouched] = useState(false);
  const check = checkLimit(text);
  const unchanged = check.ok && check.value === saved;
  return (
    <View style={styles.group}>
      <Field
        label={label}
        hint={hint}
        keyboardType="numeric"
        value={text}
        onChangeText={setText}
        onBlur={() => setTouched(true)}
        error={touched && !check.ok ? check.error : undefined}
      />
      <ActionButton
        label={saveLabel}
        variant="secondary"
        disabled={unchanged}
        onPress={() => (check.ok ? onSave(check.value) : setTouched(true))}
      />
    </View>
  );
}

/**
 * Лимиты категории: общий («Лимит в месяц») и только на выбранный месяц. Каждый сохраняется своей кнопкой; пустой общий
 * лимит — без лимита, пустой лимит месяца (или «Сбросить») возвращает общий. Поля начинаются с сохранённых значений.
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
  const acting = override === null ? monthlyLimit : override;
  const actingHint =
    acting === null
      ? 'Сейчас лимита нет'
      : override === null
        ? `Сейчас действует общий лимит ${formatMoney(acting, { kopecks: 'auto' })}`
        : `Сейчас действует лимит месяца ${formatMoney(acting, { kopecks: 'auto' })}`;

  return (
    <View style={styles.root}>
      <LimitField
        key={`limit-${monthlyLimit}`}
        label="Лимит в месяц, ₽"
        hint="Пусто — без лимита"
        saved={monthlyLimit}
        saveLabel="Сохранить лимит"
        onSave={onSaveLimit}
      />
      <MonthLimit
        // «Сбросить» очищает поле: оно пересоздаётся вместе со сменой сохранённого значения
        key={`month-${override}`}
        label={`Только на ${periodTitle.toLowerCase()}, ₽`}
        hint={actingHint}
        saved={override}
        onSave={onSaveOverride}
      />
    </View>
  );
}

/** Лимит месяца: поле, «Сохранить на месяц» и «Сбросить» (снимает переопределение). */
function MonthLimit({
  label,
  hint,
  saved,
  onSave,
}: {
  label: string;
  hint: string;
  saved: Kopecks | null;
  onSave: (value: Kopecks | null) => void;
}) {
  return (
    <View style={styles.group}>
      <LimitField label={label} hint={hint} saved={saved} saveLabel="Сохранить на месяц" onSave={onSave} />
      <ActionButton label="Сбросить" variant="secondary" disabled={saved === null} onPress={() => onSave(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 20 },
  group: { gap: 12 },
});
