import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardInset } from '@/shared/lib/keyboard';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { sheetBottomPadding } from '../model/sheetLayout';

/**
 * Нижнее окно выбора поверх шторки суммы (дата, счёт и категория, теги): затемнение закрывает окно, «Назад» тоже.
 * Монтируется только пока открыто: состояние содержимого каждый раз начинается заново.
 */
export function PickerSheet({
  title,
  onClose,
  children,
}: {
  title?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  // Окно с полем ввода (новый тег): на Android 16 окно не сжимается, поэтому поднимаем его над клавиатурой
  const keyboard = useKeyboardInset();
  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.root} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={onClose} style={styles.scrim} />
        <View
          style={[
            styles.panel,
            { backgroundColor: t.surface, paddingBottom: sheetBottomPadding(insets.bottom, keyboard) },
          ]}
        >
          {title ? (
            <AppText variant="titleApp" accessibilityRole="header">
              {title}
            </AppText>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  panel: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 20, gap: 12 },
});
