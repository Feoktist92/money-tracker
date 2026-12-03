import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '@/shared/theme/useTokens';

import { AppText } from '../AppText';

/** Выбор нескольких вариантов чипами 48 dp (счета и категории в фильтре); нажатие переключает вариант. */
export function MultiChips({
  label,
  options,
  values,
  onChange,
  onSurface = false,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  values: readonly string[];
  onChange: (values: string[]) => void;
  /** Чипы лежат на панели (шторка), а не на фоне экрана: невыбранные берут цвет клавиши. */
  onSurface?: boolean;
}) {
  const t = useTokens();
  const toggle = (value: string) =>
    onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  return (
    <View style={styles.root}>
      <AppText variant="section" color={t.inkSecondary}>
        {label}
      </AppText>
      <View style={styles.row}>
        {options.map((option) => {
          const selected = values.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              onPress={() => toggle(option.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? t.tonal : onSurface ? t.key : t.field,
                  borderColor: selected ? t.accent : 'transparent',
                },
              ]}
            >
              <AppText variant="label" color={selected ? t.onTonal : t.ink}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // рамка есть у всех (прозрачная у невыбранных): размер чипа не меняется, а выбор виден не только по цвету
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 2, justifyContent: 'center' },
});
