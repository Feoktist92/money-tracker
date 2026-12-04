import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  comparePeriods,
  type DateKey,
  longDate,
  monthGrid,
  monthOf,
  monthTitle,
  shiftPeriod,
  WEEKDAY_HEADERS,
} from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';
import { PickerSheet } from '@/shared/ui/PickerSheet';

function MonthArrow({
  label,
  direction,
  disabled,
  onPress,
}: {
  label: string;
  direction: 'prev' | 'next';
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.arrow, disabled && styles.disabled]}
    >
      <AppIcon name={direction === 'prev' ? 'chevron-left' : 'chevron-right'} size={24} color={t.ink} />
    </Pressable>
  );
}

/**
 * Календарь для смены даты операции: месяц сеткой с понедельника, стрелки листают месяцы (дальше текущего нельзя),
 * дни позже сегодня недоступны. Нажатие на день выбирает его и закрывает окно.
 */
export function DateSheet({
  value,
  today,
  onSelect,
  onClose,
}: {
  value: DateKey;
  today: DateKey;
  onSelect: (date: DateKey) => void;
  onClose: () => void;
}) {
  const t = useTokens();
  const [month, setMonth] = useState(() => monthOf(value));
  const canNext = comparePeriods(month, monthOf(today)) < 0;
  return (
    <PickerSheet onClose={onClose}>
      <View style={styles.nav}>
        <MonthArrow
          label="Предыдущий месяц"
          direction="prev"
          disabled={false}
          onPress={() => setMonth((current) => shiftPeriod(current, -1))}
        />
        <AppText variant="titleApp" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>
          {monthTitle(month)}
        </AppText>
        <MonthArrow
          label="Следующий месяц"
          direction="next"
          disabled={!canNext}
          onPress={() => setMonth((current) => shiftPeriod(current, 1))}
        />
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAY_HEADERS.map((day) => (
          <View key={day} style={styles.cell}>
            <AppText variant="caption" color={t.inkSecondary}>
              {day}
            </AppText>
          </View>
        ))}
      </View>
      {monthGrid(month).map((week) => (
        <View key={week.find(Boolean) ?? 'empty'} style={styles.week}>
          {week.map((date, index) => {
            if (date === null) return <View key={`blank-${index}`} style={styles.cell} />;
            const selected = date === value;
            const isToday = date === today;
            const future = date > today;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={isToday ? `${longDate(date)}, сегодня` : longDate(date)}
                accessibilityState={{ selected, disabled: future }}
                disabled={future}
                onPress={() => {
                  onSelect(date);
                  onClose();
                }}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.day,
                    selected && { backgroundColor: t.accent },
                    !selected && isToday && { borderWidth: 2, borderColor: t.accent },
                  ]}
                >
                  <AppText
                    variant="label"
                    color={selected ? t.onAccent : future ? t.inkSecondary : t.ink}
                    style={future ? styles.disabled : undefined}
                  >
                    {Number(date.slice(8))}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  disabled: { opacity: 0.35 },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
