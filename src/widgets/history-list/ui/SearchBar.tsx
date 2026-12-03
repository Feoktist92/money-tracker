import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { fontFamily } from '@/shared/theme/fonts';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

/**
 * Строка поиска над списком операций: поле с крестиком очистки и кнопка «Фильтры» с числом заданных условий.
 * Состояние (запрос и фильтры) и сама шторка фильтров снаружи: виджет только рисует и сообщает о действиях.
 */
export function SearchBar({
  query,
  onQueryChange,
  activeCount,
  onOpenFilters,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  /** Сколько групп фильтров задано; 0 — бейджа нет. */
  activeCount: number;
  onOpenFilters: () => void;
}) {
  const t = useTokens();
  return (
    <View style={styles.root}>
      <View style={[styles.field, { backgroundColor: t.field }]}>
        <AppIcon name="search" size={20} color={t.inkSecondary} />
        <TextInput
          accessibilityLabel="Поиск"
          placeholder="Поиск операций"
          accessibilityHint="Ищет по комментарию, категории, счёту, тегам и сумме"
          placeholderTextColor={t.inkSecondary}
          value={query}
          onChangeText={onQueryChange}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={100}
          style={[styles.input, { color: t.ink, fontFamily: fontFamily[400] }]}
        />
        {query !== '' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Очистить поиск"
            onPress={() => onQueryChange('')}
            style={styles.clear}
          >
            <AppIcon name="x" size={20} color={t.inkSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={activeCount > 0 ? `Фильтры, выбрано ${activeCount}` : 'Фильтры'}
        onPress={onOpenFilters}
        style={[styles.filters, { backgroundColor: activeCount > 0 ? t.tonal : t.field }]}
      >
        <AppIcon name="sliders-horizontal" size={22} color={activeCount > 0 ? t.onTonal : t.ink} />
        {activeCount > 0 ? (
          <View style={[styles.badge, { backgroundColor: t.accent }]}>
            <AppText variant="caption" color={t.onAccent} style={styles.badgeText}>
              {activeCount}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 },
  field: { flex: 1, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 10, fontSize: 16 },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  filters: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 20,
    minHeight: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, lineHeight: 16 },
});
