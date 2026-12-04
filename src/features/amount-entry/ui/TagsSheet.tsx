import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { checkTagName } from '@/entities/transaction';
import { useTokens } from '@/shared/theme/useTokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { AppText } from '@/shared/ui/AppText';
import { Field } from '@/shared/ui/Field';
import { MultiChips } from '@/shared/ui/MultiChips';
import { PickerSheet } from '@/shared/ui/PickerSheet';

import type { Party } from '../model/session';

/**
 * Выбор тегов операции: чипы существующих (несколько) и поле «Новый тег». Новый тег создаётся и сразу выбирается; если
 * такой уже есть (без учёта регистра), выбирается он. Выбор применяется сразу, «Готово» закрывает окно. `tags` —
 * полный список, включая только что созданные: вызывающий добавляет их сам (иначе новый тег не появился бы чипом).
 */
export function TagsSheet({
  tags,
  selected,
  onChange,
  onCreate,
  onClose,
}: {
  tags: readonly Party[];
  selected: readonly string[];
  onChange: (tagIds: string[]) => void;
  /** Создаёт тег по названию (страница пишет в базу) и возвращает его. */
  onCreate: (name: string) => Promise<Party>;
  onClose: () => void;
}) {
  const t = useTokens();
  const { height } = useWindowDimensions();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Ref, а не состояние: второе нажатие в том же кадре видит занятость сразу, до перерисовки
  const busy = useRef(false);
  const [adding, setAdding] = useState(false);

  const add = async () => {
    const check = checkTagName(name);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setAdding(true);
    try {
      const tag = await onCreate(check.name);
      if (!selected.includes(tag.id)) onChange([...selected, tag.id]);
      setName('');
      setError(null);
    } catch {
      setError('Не удалось добавить тег. Попробуйте ещё раз.');
    } finally {
      busy.current = false;
      setAdding(false);
    }
  };

  return (
    <PickerSheet title="Теги" onClose={onClose}>
      {tags.length > 0 ? (
        <ScrollView style={{ maxHeight: height * 0.35 }} contentContainerStyle={styles.chips}>
          <MultiChips
            label="Все теги"
            options={tags.map(({ id, name: label }) => ({ value: id, label }))}
            values={selected}
            onChange={onChange}
            onSurface
          />
        </ScrollView>
      ) : (
        <AppText color={t.inkSecondary}>Тегов пока нет. Добавьте первый ниже.</AppText>
      )}
      <Field
        label="Новый тег"
        placeholder="например, отпуск"
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (error) setError(null);
        }}
        maxLength={40}
        returnKeyType="done"
        onSubmitEditing={() => void add()}
        error={error}
        onSurface
        accessory={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Добавить тег"
            accessibilityState={{ disabled: adding }}
            disabled={adding}
            onPress={() => void add()}
            style={[styles.add, { backgroundColor: t.tonal }]}
          >
            <AppText variant="label" color={t.onTonal}>
              Добавить
            </AppText>
          </Pressable>
        }
      />
      <View style={styles.done}>
        <ActionButton label="Готово" onPress={onClose} />
      </View>
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  chips: { paddingBottom: 4 },
  add: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, justifyContent: 'center' },
  done: { paddingTop: 4 },
});
