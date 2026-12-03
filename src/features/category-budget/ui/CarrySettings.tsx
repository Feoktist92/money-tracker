import { StyleSheet, View } from 'react-native';

import type { CarryMode } from '@/entities/category';
import type { PeriodKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
import { Chips } from '@/shared/ui/Chips';

import { CARRY_MODES, carryStartChoice } from '../model/carryModes';

/**
 * Перенос остатка: режим (не переносить, остаток, остаток и долг) с пояснением под выбранным и, если перенос включён,
 * «Считать с» — с первой траты или с выбранного месяца. Выбор применяется сразу: таблица ниже тут же показывает
 * результат. `carryStart` из другого месяца показывается текстом, ни один из двух чипов тогда не выбран.
 */
export function CarrySettings({
  mode,
  carryStart,
  period,
  startTitle,
  onChange,
}: {
  mode: CarryMode;
  carryStart: PeriodKey | null;
  /** Выбранный период. */
  period: PeriodKey;
  /** Название месяца начала переноса, если он не выбранный («Сентябрь 2026»). */
  startTitle: string | null;
  onChange: (carry: { carryMode: CarryMode; carryStart: PeriodKey | null }) => void;
}) {
  const t = useTokens();
  const choice = carryStartChoice(carryStart, period);
  const hint = CARRY_MODES.find((item) => item.value === mode)?.hint;
  return (
    <View style={styles.root}>
      <Chips
        label="Режим"
        options={CARRY_MODES}
        value={mode}
        onChange={(carryMode) => {
          // тот же режим повторно не пишем: запись перезагружает все экраны
          if (carryMode !== mode) onChange({ carryMode, carryStart: carryMode === 'none' ? null : carryStart });
        }}
      />
      <AppText variant="caption" color={t.inkSecondary}>
        {hint}
      </AppText>
      {mode !== 'none' ? (
        <>
          <Chips
            label="Считать с"
            options={[
              { value: 'first', label: 'С первой траты' },
              { value: 'month', label: 'С этого месяца' },
            ]}
            value={choice}
            onChange={(next) => {
              if (next !== choice) onChange({ carryMode: mode, carryStart: next === 'first' ? null : period });
            }}
          />
          {choice === 'other' && startTitle ? (
            <AppText variant="caption" color={t.inkSecondary}>
              {`Сейчас перенос считается с месяца «${startTitle}».`}
            </AppText>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
});
