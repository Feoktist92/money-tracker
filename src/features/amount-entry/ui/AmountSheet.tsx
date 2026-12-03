import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeAmount, expressionFromKopecks, isRecordable } from '@/shared/lib/amount-input';
import { useKeyboardInset } from '@/shared/lib/keyboard';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { longDate, shortDate } from '@/shared/lib/period';
import { fontFamily } from '@/shared/theme/fonts';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { useEntryStore } from '../model/entryStore';
import { previewFits, sheetBottomPadding } from '../model/sheetLayout';
import { startSlideIn } from '../model/slideIn';
import {
  actionLabel,
  afterLine,
  contextLabel,
  type EntryChoices,
  type EntryDraft,
  type EntryInfo,
  type EntrySession,
} from '../model/session';
import { DateSheet } from './DateSheet';
import { Keypad } from './Keypad';
import { PartiesSheet } from './PartiesSheet';

export interface AmountSheetProps {
  /** Цифры для строки «Останется» (обзор бюджета и балансы счетов со страницы). */
  info: EntryInfo;
  /** Самые частые суммы по категории за 30 дней: чипы быстрого выбора. */
  recent: readonly Kopecks[];
  /** Плитка категории над шторкой («поднята»), по введённой сумме показывает приращение. */
  preview?: (amount: Kopecks | null) => ReactNode;
  /** Нажата кнопка «Записать» или «Сохранить»: страница пишет операцию в базу. */
  onRecord: (draft: EntryDraft) => void;
  /**
   * Из чего выбирать счёт и категорию при правке. Без него строка контекста не нажимается: при записи новой операции
   * счёт и категорию задаёт бросок монеты.
   */
  choices?: EntryChoices;
  /**
   * Чья это шторка. Вкладки смонтированы одновременно и читают одно хранилище, поэтому каждая шторка показывается только
   * для своего вида сессии: 'record' — новая запись (главный экран), 'edit' — правка операции (история).
   */
  mode?: 'record' | 'edit';
}

/**
 * Шторка ввода суммы (C · Быстрый ввод): контекст и день, выражение и крупная сумма, «Останется», недавние суммы,
 * комментарий, своя клавиатура, кнопка «Записать». Открывается и закрывается через useEntryStore.
 */
export function AmountSheet({ mode = 'record', ...props }: AmountSheetProps) {
  const session = useEntryStore((state) => state.session);
  const editing = useEntryStore((state) => state.edit !== null);
  const close = useEntryStore((state) => state.close);
  // Modal рисуется поверх всего, включая нижнюю навигацию, и сам обрабатывает кнопку «Назад» (onRequestClose)
  return session && editing === (mode === 'edit') ? (
    <Modal transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <SheetBody session={session} {...props} />
    </Modal>
  ) : null;
}

function SheetBody({
  session,
  info,
  recent,
  preview,
  onRecord,
  choices,
}: AmountSheetProps & { session: EntrySession }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // 1 — шторка за нижним краем, 0 — на месте
  const slide = useSharedValue(reduceMotion ? 0 : 1);
  useEffect(() => {
    startSlideIn(slide, reduceMotion);
  }, [slide, reduceMotion]);
  const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateY: slide.value * windowHeight }] }));
  // Естественная высота шторки (с учётом maxHeight): по ней решаем, поместится ли плитка-превью над ней
  const [sheetHeight, setSheetHeight] = useState(0);
  const expression = useEntryStore((state) => state.expression);
  const dayOffset = useEntryStore((state) => state.dayOffset);
  const note = useEntryStore((state) => state.note);
  const edit = useEntryStore((state) => state.edit);
  const { press, setExpression, setDayOffset, setNote, setEditDate, retarget, close } = useEntryStore.getState();
  // Какое окно выбора открыто поверх шторки (правка операции): календарь или счёт и категория
  const [picker, setPicker] = useState<'date' | 'parties' | null>(null);
  // Поле открыто сразу, если комментарий уже есть (правка операции), но в фокус оно встаёт только по нажатию на кнопку:
  // иначе системная клавиатура сразу прячет цифровую
  const [noteOpen, setNoteOpen] = useState(note.length > 0);
  const [focusNote, setFocusNote] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const noteInput = useRef<TextInput>(null);
  // Системную клавиатуру можно скрыть Back или свайпом (Android): поле при этом остаётся в фокусе без onBlur, снимаем фокус сами
  useEffect(() => {
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      noteInput.current?.blur();
      setNoteFocused(false);
    });
    return () => hide.remove();
  }, []);

  const view = describeAmount(expression);
  const amount = view.value !== null && view.value > 0 ? view.value : null;
  const recordable = isRecordable(view);
  const after = afterLine(session, info, amount);

  return (
    <View style={styles.root} accessibilityViewIsModal>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Закрыть без записи"
        onPress={close}
        style={styles.scrim}
      />
      {preview && !noteFocused && previewFits({ windowHeight, insetTop: insets.top, sheetHeight }) && (
        // Поглощает касания: нажатие на поднятую плитку не должно проваливаться в фон и закрывать шторку
        <View onStartShouldSetResponder={() => true} style={styles.preview}>
          {preview(amount)}
        </View>
      )}
      <Animated.View
        onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
        style={[styles.sheet, { backgroundColor: t.surface, maxHeight: windowHeight - insets.top }, slideStyle]}
      >
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: sheetBottomPadding(insets.bottom, keyboard) }]}
        >
          <View style={styles.contextRow}>
            {edit && choices ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Счёт и категория: ${contextLabel(session)}, изменить`}
                onPress={() => setPicker('parties')}
                style={styles.contextButton}
              >
                <AppText variant="label" numberOfLines={1} style={styles.contextText}>
                  {contextLabel(session)}
                </AppText>
                <AppIcon name="chevron-down" size={18} color={t.inkSecondary} />
              </Pressable>
            ) : (
              <AppText variant="label" numberOfLines={1} style={styles.context}>
                {contextLabel(session)}
              </AppText>
            )}
            {edit ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Дата операции ${longDate(edit.date)}, изменить`}
                onPress={() => setPicker('date')}
                style={styles.dateButton}
              >
                <AppText variant="label" color={t.inkSecondary}>
                  {shortDate(edit.date, edit.today)}
                </AppText>
                <AppIcon name="chevron-down" size={18} color={t.inkSecondary} />
              </Pressable>
            ) : (
              <>
                <DayChip label="Сегодня" selected={dayOffset === 0} onPress={() => setDayOffset(0)} />
                <DayChip label="Вчера" selected={dayOffset === -1} onPress={() => setDayOffset(-1)} />
              </>
            )}
          </View>

          <AppText
            variant="caption"
            color={t.inkSecondary}
            numberOfLines={1}
            ellipsizeMode="head"
            style={styles.expression}
          >
            {view.expression ?? ' '}
          </AppText>
          <AppText
            variant="amountInput"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            accessibilityLabel={`Сумма ${view.display} рублей`}
            accessibilityLiveRegion="polite"
          >
            {view.display}
            {'\u00A0'}₽
          </AppText>
          <AppText variant="caption" color={t.inkSecondary} style={styles.after}>
            {after ?? ' '}
          </AppText>

          {recent.length > 0 && !noteFocused && (
            <View style={styles.chips}>
              {recent.map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={`Подставить ${formatMoney(value, { kopecks: 'auto' })}`}
                  onPress={() => setExpression(expressionFromKopecks(value))}
                  style={[styles.chip, { backgroundColor: t.tonal }]}
                >
                  <AppText variant="label" color={t.onTonal}>
                    {formatMoney(value, { kopecks: 'auto' })}
                  </AppText>
                </Pressable>
              ))}
            </View>
          )}

          {noteOpen ? (
            <TextInput
              ref={noteInput}
              autoFocus={focusNote}
              accessibilityLabel="Комментарий"
              placeholder="Комментарий"
              placeholderTextColor={t.inkSecondary}
              value={note}
              onChangeText={setNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              maxLength={200}
              returnKeyType="done"
              style={[styles.noteInput, { backgroundColor: t.key, color: t.ink, fontFamily: fontFamily[400] }]}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить комментарий"
              onPress={() => {
                setFocusNote(true);
                setNoteOpen(true);
              }}
              style={[styles.noteButton, { backgroundColor: t.key }]}
            >
              <AppIcon name="message-square" size={18} color={t.inkSecondary} />
              <AppText variant="label" color={t.inkSecondary}>
                Комментарий
              </AppText>
            </Pressable>
          )}

          {!noteFocused && <Keypad onPress={press} />}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel(session, amount, edit !== null)}
            accessibilityState={{ disabled: !recordable }}
            disabled={!recordable}
            onPress={() => {
              if (amount !== null) {
                onRecord({
                  session,
                  amount,
                  dayOffset,
                  note,
                  ...(edit ? { editId: edit.id, editDate: edit.date } : {}),
                });
              }
            }}
            style={[styles.action, { backgroundColor: recordable ? t.accent : t.divider }]}
          >
            <AppText variant="titleApp" color={recordable ? t.onAccent : t.inkSecondary}>
              {actionLabel(session, amount, edit !== null)}
            </AppText>
          </Pressable>
        </ScrollView>
      </Animated.View>
      {picker === 'date' && edit ? (
        <DateSheet value={edit.date} today={edit.today} onSelect={setEditDate} onClose={() => setPicker(null)} />
      ) : null}
      {picker === 'parties' && choices ? (
        <PartiesSheet session={session} choices={choices} onChange={retarget} onClose={() => setPicker(null)} />
      ) : null}
    </View>
  );
}

function DayChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.dayChip, { backgroundColor: selected ? t.tonal : 'transparent' }]}
    >
      <AppText variant="label" color={selected ? t.onTonal : t.inkSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  preview: { paddingHorizontal: 12, paddingBottom: 8 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 },
  context: { flex: 1 },
  contextText: { flexShrink: 1 },
  contextButton: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 8 },
  dayChip: { minHeight: 48, paddingHorizontal: 12, borderRadius: 24, justifyContent: 'center' },
  expression: { minHeight: 16 },
  after: { minHeight: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, justifyContent: 'center' },
  noteButton: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteInput: { minHeight: 48, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  action: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
