import { type Href, router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ReportType } from '@/entities/transaction';
import { formatMoney } from '@/shared/lib/money';
import { delta } from '@/shared/lib/report';
import { useCategoryColorOf, useChartPalette, useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
import { Chips } from '@/shared/ui/Chips';
import { PeriodSwitch } from '@/shared/ui/PeriodSwitch';
import { Screen } from '@/shared/ui/Screen';
import { BreakdownList, DeltaText, DonutChart, MonthBars } from '@/widgets/report-charts';

import { categoryRows, donutSegments, monthBars, operations, tagRows } from '../model/reportModel';
import { useReports } from '../model/useReports';

const TYPES = [
  { value: 'expense', label: 'Расходы' },
  { value: 'income', label: 'Доходы' },
] as const;

const NAMES: Record<ReportType, { plural: string; none: string }> = {
  expense: { plural: 'Расходы', none: 'расходов' },
  income: { plural: 'Доходы', none: 'доходов' },
};

/**
 * Вкладка «Отчёты»: выбранный период и вид (расходы или доходы), итог со сравнением с прошлым периодом, кольцо и список
 * по категориям, столбцы по месяцам и разбивка по тегам. Данные перечитываются после каждого изменения базы.
 */
export function ReportsPage() {
  const t = useTokens();
  const palette = useChartPalette();
  const colorOf = useCategoryColorOf();
  const [type, setType] = useState<ReportType>('expense');
  const flow = useReports(type);
  const { data, error } = flow;
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);

  // Модели строк считаются на каждый рендер: данных немного, а палитра и цвета категорий зависят от темы
  const view = data && {
    categories: categoryRows({
      categories: data.categories,
      previous: data.previousCategories,
      type: data.type,
      than: data.ranges.previousLabel,
      palette,
      colorOf,
      // экран категории открывается на выбранном периоде: back — на сколько периодов назад от текущего
      onOpen: (id) => router.push(`/categories/view?id=${encodeURIComponent(id)}&back=${-data.offset}` as Href),
    }),
    segments: donutSegments(data.categories, palette),
    tags: tagRows({ tags: data.tags, overall: data.current.total }),
    months: monthBars({ months: data.months, selected: data.period, labelOf: data.labelOf, titleOf: data.titleOf }),
  };

  if (!data || !view) {
    return (
      <Screen>
        {error ? (
          <View style={styles.message}>
            <AppText>Не удалось загрузить отчёты. Закройте приложение и откройте снова.</AppText>
          </View>
        ) : null}
      </Screen>
    );
  }

  const names = NAMES[data.type];
  const hasPrevious = data.current.total > 0 || data.previous.total > 0;
  const realTags = data.tags.some((item) => item.tagId !== null);
  const otherNames = NAMES[data.type === 'expense' ? 'income' : 'expense'];
  const countText = operations(data.current.count);
  // категории, которые были в прошлом периоде, а в этом нет: при нулевом итоге это весь список
  const gone = view.categories.filter((row) => row.key.startsWith('gone-'));

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PeriodSwitch title={data.title} canGoNext={flow.canGoNext} onPrev={flow.goPrev} onNext={flow.goNext} />
        {error ? (
          // перезагрузка не удалась: на экране прежние данные, об этом сказано (читается как live region)
          <AppText color={t.over.text} accessibilityLiveRegion="polite" style={styles.padded}>
            Не удалось обновить отчёт. На экране прежние данные.
          </AppText>
        ) : null}
        <View style={styles.padded}>
          <Chips label="Показать" options={TYPES} value={type} onChange={setType} />
        </View>

        <View style={[styles.card, { backgroundColor: t.surface }]}>
          <AppText variant="caption" color={t.inkSecondary}>
            {`${names.plural} · ${countText}`}
          </AppText>
          <AppText variant="amountInput" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {formatMoney(data.current.total, { kopecks: 'auto' })}
          </AppText>
          {hasPrevious ? (
            <DeltaText
              delta={delta(data.current.total, data.previous.total)}
              type={data.type}
              than={data.ranges.previousLabel}
            />
          ) : null}
          <AppText variant="caption" color={t.inkSecondary}>
            {`${otherNames.plural} ${formatMoney(data.other.total, { kopecks: 'auto' })}`}
          </AppText>
        </View>

        <Section title="По категориям">
          {data.current.total === 0 ? (
            <>
              <Empty
                title={`В этом периоде нет ${names.none}`}
                hint="Записанные операции появятся здесь."
                color={t.inkSecondary}
              />
              {gone.length > 0 ? <BreakdownList rows={gone} type={data.type} /> : null}
            </>
          ) : (
            <>
              <View style={styles.donut}>
                <DonutChart segments={view.segments}>
                  <AppText variant="label">{countText}</AppText>
                </DonutChart>
              </View>
              <BreakdownList rows={view.categories} type={data.type} />
            </>
          )}
        </Section>

        <Section title="По месяцам">
          <MonthBars items={view.months} onSelect={flow.select} />
        </Section>

        {realTags ? (
          <Section title="По тегам">
            <AppText variant="caption" color={t.inkSecondary}>
              Операция с несколькими тегами входит в каждый из них, поэтому доли могут превышать 100%.
            </AppText>
            <BreakdownList rows={view.tags} type={data.type} />
          </Section>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTokens();
  return (
    <View style={styles.section}>
      <AppText variant="section" color={t.inkSecondary} accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Empty({ title, hint, color }: { title: string; hint: string; color: string }) {
  return (
    <View style={styles.empty}>
      <AppText variant="titleApp" style={styles.emptyText}>
        {title}
      </AppText>
      <AppText color={color} style={styles.emptyText}>
        {hint}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24, gap: 20 },
  padded: { paddingHorizontal: 12 },
  card: { marginHorizontal: 12, borderRadius: 20, padding: 16, gap: 6 },
  section: { paddingHorizontal: 12, gap: 10 },
  donut: { alignItems: 'center', paddingVertical: 8 },
  empty: { paddingVertical: 24, gap: 8, alignItems: 'center' },
  emptyText: { textAlign: 'center' },
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
});
