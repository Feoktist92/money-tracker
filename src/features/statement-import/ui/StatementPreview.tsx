import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { formatMoney } from '@/shared/lib/money';
import { type DateKey, dayLabel, shortDate } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';
import { formatRublesSpoken } from '@/shared/lib/spoken';
import { useCategoryColorOf, useTokens } from '@/shared/theme/useTokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';
import { Chips } from '@/shared/ui/Chips';

import { DEFAULT_CATEGORY } from '../model/defaults';
import {
  type CategoryOption,
  directionOf,
  type Group,
  type PreviewContext,
  type PreviewRow,
  previewRows,
  type PreviewState,
  summarize,
} from '../model/preview';
import { RowSheet } from './RowSheet';

const GROUPS: readonly { group: Group; title: string; collapsible: boolean; hint?: string }[] = [
  {
    group: 'check',
    title: 'Проверьте',
    collapsible: false,
    hint: 'Для них нет правила. Если не менять, добавятся в «Без категории» и «Прочие доходы».',
  },
  { group: 'new', title: 'Новые', collapsible: false },
  { group: 'skipped', title: 'Пропускаются', collapsible: true },
  { group: 'duplicate', title: 'Уже есть', collapsible: true },
];

export interface StatementPreviewProps {
  /** Подпись над списком: период и число операций в файле. */
  caption: string;
  context: PreviewContext;
  state: PreviewState;
  onStateChange: (next: PreviewState) => void;
  accounts: readonly { value: string; label: string }[];
  accountId: string | null;
  onAccountChange: (id: string) => void;
  /** Идёт запись. */
  busy: boolean;
  onConfirm: () => void;
  today: DateKey;
}

/**
 * Предпросмотр выписки: счёт, строки по группам, окно строки и итог с кнопкой «Добавить». О базе не знает: всё приходит
 * пропсами, изменения возвращаются в `onStateChange`.
 */
export function StatementPreview({
  caption,
  context,
  state,
  onStateChange,
  accounts,
  accountId,
  onAccountChange,
  busy,
  onConfirm,
  today,
}: StatementPreviewProps) {
  const t = useTokens();
  const [expanded, setExpanded] = useState<Partial<Record<Group, boolean>>>({});
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const rows = useMemo(() => previewRows(context, state), [context, state]);
  const total = summarize(rows);
  const open = openIndex === null ? undefined : rows[openIndex];
  const categories = useMemo(() => new Map(context.categories.map((c) => [c.id, c])), [context.categories]);

  const sections = GROUPS.map((g) => {
    const all = rows.filter((r) => r.group === g.group);
    const shown = !g.collapsible || expanded[g.group] === true;
    return { ...g, count: all.length, shown, data: shown ? all : [] };
  }).filter((s) => s.count > 0);

  return (
    <View style={styles.root}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.index)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="caption" color={t.inkSecondary}>
              {caption}
            </AppText>
            <Chips label="Счёт" options={accounts} value={accountId ?? ''} onChange={onAccountChange} />
          </View>
        }
        renderSectionHeader={({ section }) => {
          const heading = `${section.title} · ${section.count}`;
          return (
            <View style={styles.section}>
              {section.collapsible ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${heading}, ${section.shown ? 'скрыть' : 'показать'}`}
                  onPress={() => setExpanded((e) => ({ ...e, [section.group]: !section.shown }))}
                  style={styles.toggle}
                >
                  <AppText variant="section" color={t.inkSecondary}>
                    {heading}
                  </AppText>
                  <AppText variant="label" color={t.accent}>
                    {section.shown ? 'Скрыть' : 'Показать'}
                  </AppText>
                </Pressable>
              ) : (
                <AppText variant="section" color={t.inkSecondary} accessibilityRole="header">
                  {heading}
                </AppText>
              )}
              {section.hint ? (
                <AppText variant="caption" color={t.inkSecondary}>
                  {section.hint}
                </AppText>
              ) : null}
            </View>
          );
        }}
        renderItem={({ item }) => (
          <Item
            item={item}
            category={item.categoryId === null ? undefined : categories.get(item.categoryId)}
            today={today}
            onOpen={() => setOpenIndex(item.index)}
          />
        )}
      />
      <View style={[styles.footer, { backgroundColor: t.surface }]}>
        <View accessibilityLiveRegion="polite" style={styles.totals}>
          <AppText variant="label">
            {total.added === 0
              ? 'Добавлять нечего.'
              : `Добавим ${total.added} ${pluralRu(total.added, ['операцию', 'операции', 'операций'])}: расходы ${formatMoney(total.expense)}, доходы ${formatMoney(total.income)}.`}
          </AppText>
          <AppText variant="caption" color={t.inkSecondary}>
            {accountId === null
              ? 'Выберите счёт, на который записать операции.'
              : `Пропустим ${total.skipped}, уже есть ${total.duplicates}.`}
          </AppText>
        </View>
        <ActionButton
          label={`Добавить ${total.added}`}
          disabled={busy || accountId === null || total.added === 0}
          onPress={onConfirm}
        />
      </View>
      {open ? (
        <RowSheet
          item={open}
          context={context}
          state={state}
          today={today}
          onChange={onStateChange}
          onClose={() => setOpenIndex(null)}
        />
      ) : null}
    </View>
  );
}

/** Строка выписки: значок категории, магазин или назначение, дата и что с ней будет, сумма. */
function Item({
  item,
  category,
  today,
  onOpen,
}: {
  item: PreviewRow;
  category: CategoryOption | undefined;
  today: DateKey;
  onOpen: () => void;
}) {
  const t = useTokens();
  const colorOf = useCategoryColorOf();
  const direction = directionOf(item.row);
  const look = category ?? DEFAULT_CATEGORY[direction];
  const colors = colorOf(look.color);
  const title = item.row.merchant ?? item.row.text;
  const fate = item.group === 'duplicate' ? 'уже есть' : item.action === 'skip' ? 'не добавится' : look.name;
  const active = item.group !== 'duplicate';
  const label = [
    title,
    `${direction === 'income' ? 'доход' : 'расход'} ${formatRublesSpoken(item.row.amount)}`,
    dayLabel(item.row.date, today),
    fate,
  ].join(', ');

  return (
    <Pressable
      accessible
      accessibilityRole={active ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={active ? 'Выбрать категорию или пропустить' : undefined}
      onPress={active ? onOpen : undefined}
      style={[styles.row, { backgroundColor: t.surface }, item.action === 'skip' || !active ? styles.muted : null]}
    >
      <View style={[styles.badge, { backgroundColor: colors.tile }]}>
        <AppIcon name={look.icon} size={20} color={colors.strong} />
      </View>
      <View style={styles.text}>
        {/* у перевода без магазина получатель стоит в середине назначения: в одну строку все такие неотличимы */}
        <AppText variant="label" numberOfLines={item.row.merchant ? 1 : 2}>
          {title}
        </AppText>
        <AppText variant="caption" color={t.inkSecondary} numberOfLines={1}>
          {`${shortDate(item.row.date, today)} · ${fate}`}
        </AppText>
      </View>
      <AppText variant="label" color={direction === 'income' ? t.accent : t.ink} numberOfLines={1}>
        {formatMoney(item.row.amount, { sign: 'always' })}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingBottom: 16 },
  header: { paddingHorizontal: 20, paddingTop: 4, gap: 12 },
  section: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6, gap: 4 },
  toggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // вертикальный отступ нужен двухстрочным названиям и крупному шрифту: иначе соседние строки слипаются
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  muted: { opacity: 0.6 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  footer: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingVertical: 12, gap: 12 },
  totals: { gap: 2 },
});
