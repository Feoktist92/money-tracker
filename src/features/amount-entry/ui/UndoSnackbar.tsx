import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { UNDO_MS, type UndoEntry, useUndoStore } from '../model/undoStore';

const TITLES = { recorded: 'Записано', deleted: 'Удалено' } as const;

/**
 * Snackbar «Записано · Отменить» или «Удалено · Отменить» на 5 секунд (DESIGN.md). Лежит над нижней навигацией;
 * onUndo получает запись и откатывает её (для записанного — мягкое удаление, для удалённого — возврат), саму панель
 * закрывает компонент.
 */
export function UndoSnackbar({ onUndo }: { onUndo: (entry: UndoEntry) => void }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const entry = useUndoStore((state) => state.entry);
  const token = useUndoStore((state) => state.token);

  useEffect(() => {
    if (!entry) return;
    AccessibilityInfo.announceForAccessibility(`${TITLES[entry.kind]}: ${entry.label}`);
    const dismiss = () => useUndoStore.getState().dismiss();
    let timer = setTimeout(dismiss, UNDO_MS);
    let cancelled = false;
    // TalkBack, «Время на действие» и подобное: система может рекомендовать больше времени, чем наши 5 секунд (на iOS и
    // там, где такой настройки нет, вернётся то же значение). Основной таймер стартует сразу, а при большем значении
    // заменяется: без специальных возможностей поведение синхронное и не зависит от ответа системы.
    AccessibilityInfo.getRecommendedTimeoutMillis(UNDO_MS).then(
      (recommended) => {
        if (cancelled || !(recommended > UNDO_MS)) return;
        clearTimeout(timer);
        timer = setTimeout(dismiss, recommended);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [entry, token]);

  if (!entry) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: layout.nav + insets.bottom + 12 }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bar, { backgroundColor: t.ink }]}>
        <AppText
          variant="label"
          color={t.ground}
          style={styles.text}
          accessibilityLabel={`${TITLES[entry.kind]}: ${entry.label}`}
        >
          {TITLES[entry.kind]}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={entry.kind === 'deleted' ? 'Вернуть операцию' : 'Отменить запись'}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => undefined);
            useUndoStore.getState().dismiss();
            onUndo(entry);
          }}
          style={styles.action}
        >
          <AppText variant="label" color={t.fill}>
            Отменить
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12 },
  bar: {
    minHeight: 56,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
  },
  text: { flex: 1 },
  action: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
});
