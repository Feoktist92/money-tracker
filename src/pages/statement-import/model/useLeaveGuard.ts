import { useCallback, useEffect } from 'react';
import { Alert, BackHandler } from 'react-native';

import { goBack } from '@/shared/lib/navigation';

/**
 * «Назад» с экрана импорта: если есть несохранённые изменения, спрашивает подтверждение — и по кнопке в шапке, и по
 * системной «Назад». Пока идёт запись, уйти нельзя.
 */
export function useLeaveGuard(dirty: boolean, busy: boolean): () => void {
  const leave = useCallback(() => {
    if (busy) return;
    if (!dirty) return goBack();
    Alert.alert('Выйти без импорта?', 'Выбранные категории и правила пропадут.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: goBack },
    ]);
  }, [dirty, busy]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => subscription.remove();
  }, [dirty, busy, leave]);

  return leave;
}
