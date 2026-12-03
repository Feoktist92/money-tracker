import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { checkTagName } from '@/entities/transaction';
import { useTokens } from '@/shared/theme/useTokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { AppText } from '@/shared/ui/AppText';
import { Field } from '@/shared/ui/Field';
import { MultiChips } from '@/shared/ui/MultiChips';

import type { Party } from '../model/session';
import { PickerSheet } from './PickerSheet';

/**
 * Выбор тегов операции: чипы существующих (несколько) и поле «Новый тег». Новый тег создаётся и сразу выбирается; если
 * такой уже есть (без учёта регистра), выбирается он. Выбор применяется сразу, «Готово» закрывает окно.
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
  // Созданные здесь теги видны сразу, не дожидаясь, пока страница перечитает список
  const [created, setCreated] = useState<Party[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const all = [...tags, ...created.filter((tag) => !tags.some((known) => known.id === tag.id))];

  const add = async () => {
    const check = checkTagName(name);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const tag = await onCreate(check.name);
      setCreated((current) => (current.some((known) => known.id === tag.id) ? current : [...current, tag]));
      if (!selected.includes(tag.id)) onChange([...selected, tag.id]);
      setName('');
      setError(null);
    } catch {
      setError('Не удалось добавить тег. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PickerSheet title="Теги" onClose={onClose}>
      {all.length > 0 ? (
        <ScrollView style={{ maxHeight: height * 0.35 }} contentContainerStyle={styles.chips}>
          <MultiChips
            label="Выбрать"
            options={all.map(({ id, name: label }) => ({ value: id, label }))}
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
        error={error}
        onSurface
        accessory={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Добавить тег"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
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
