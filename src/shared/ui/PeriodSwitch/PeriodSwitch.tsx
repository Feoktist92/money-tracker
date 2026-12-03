import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '@/shared/theme/useTokens';

import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';

function ArrowButton({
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
 * Переключатель периода «‹ Октябрь ›»: стрелки 48 dp и название по центру. `canGoNext` — можно ли вперёд (дальше
 * текущего периода нельзя); `navigable: false` отключает обе стрелки (период не выбирается).
 */
export function PeriodSwitch({
  title,
  canGoNext,
  navigable = true,
  onPrev,
  onNext,
}: {
  title: string;
  canGoNext: boolean;
  navigable?: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.root}>
      <ArrowButton label="Предыдущий период" direction="prev" disabled={!navigable} onPress={onPrev} />
      <AppText variant="titleApp" style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      <ArrowButton label="Следующий период" direction="next" disabled={!navigable || !canGoNext} onPress={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  title: { flex: 1, textAlign: 'center' },
});
