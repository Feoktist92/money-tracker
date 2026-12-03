import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney } from '@/shared/lib/money';
import { useTokens } from '@/shared/theme/useTokens';
import { CarrySettings, LimitFields, MonthsTable, MonthSummary } from '@/features/category-budget';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';
import { KeyboardAwareScroll } from '@/shared/ui/KeyboardAwareScroll';
import { PeriodSwitch } from '@/shared/ui/PeriodSwitch';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { OperationRow } from '@/widgets/history-list';

import { goBack } from '@/shared/lib/navigation';
import { offsetFromBack, useCategoryBudget } from '../model/useCategoryBudget';

/**
 * Экран категории расходов (макет C·5): расчёт выбранного месяца, лимиты (общий и на месяц), перенос остатка, таблица
 * «как копился остаток» и операции месяца. Открывается нажатием на плитку; форма категории (название, значок, цвет,
 * архив) — карандашом в шапке.
 */
export function CategoryBudgetPage() {
  const t = useTokens();
  const { id, back } = useLocalSearchParams<{ id?: string; back?: string }>();
  const flow = useCategoryBudget(id, offsetFromBack(back));
  const { data, error } = flow;
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);

  if (!data) {
    return (
      <Screen bottomInset>
        <ScreenHeader title="Категория" onBack={goBack} />
        {flow.missing || error ? (
          <View style={styles.message}>
            <AppText>
              {flow.missing ? 'Такой категории нет.' : 'Не удалось загрузить категорию. Попробуйте ещё раз.'}
            </AppText>
          </View>
        ) : null}
      </Screen>
    );
  }

  const { budget, rows, today } = data;
  const { category, period } = budget;
  const month = budget.months[budget.months.length - 1]!;
  const spentTotal = rows.reduce((sum, row) => sum + row.amount, 0);
  return (
    <Screen bottomInset>
      <ScreenHeader
        title={category.name}
        onBack={goBack}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Изменить категорию"
            onPress={() => router.push(`/categories/edit?id=${encodeURIComponent(category.id)}` as Href)}
            style={styles.edit}
          >
            <AppIcon name="pencil" size={22} color={t.ink} />
          </Pressable>
        }
      />
      <KeyboardAwareScroll contentContainerStyle={styles.content}>
        <PeriodSwitch title={data.title} canGoNext={flow.canGoNext} onPrev={flow.goPrev} onNext={flow.goNext} />
        <MonthSummary
          month={month}
          state={budget.state}
          hasLimit={budget.hasLimit}
          hasOverride={budget.override !== null}
          carryFrom={data.carryFrom}
        />

        <Section title="Лимит">
          <LimitFields
            // при смене месяца поля начинаются заново; сохранение одного лимита чужой черновик не стирает
            key={`${category.id}-${period}`}
            monthlyLimit={category.monthlyLimit}
            override={budget.override}
            periodTitle={data.title}
            onSaveLimit={(limit) => void flow.saveLimit(limit)}
            onSaveOverride={(amount) => void flow.saveOverride(amount)}
          />
        </Section>

        <Section title="Перенос остатка">
          <CarrySettings
            mode={category.carryMode}
            carryStart={category.carryStart}
            period={period}
            startTitle={category.carryStart ? data.titleOf(category.carryStart) : null}
            onChange={(carry) => void flow.saveCarry(carry)}
          />
        </Section>

        <Section title="Как копился остаток">
          <MonthsTable months={budget.months} selected={period} titleOf={data.titleOf} />
        </Section>

        <Section title="Операции месяца">
          {rows.length === 0 ? (
            <AppText color={t.inkSecondary}>В этом месяце операций по категории нет.</AppText>
          ) : (
            <>
              <AppText variant="caption" color={t.inkSecondary}>
                {`${rows.length} · ${formatMoney(spentTotal, { kopecks: 'auto' })}`}
              </AppText>
              <View style={styles.rows}>
                {rows.map((row) => (
                  <OperationRow key={row.id} row={row} today={today} />
                ))}
              </View>
            </>
          )}
        </Section>
      </KeyboardAwareScroll>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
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

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingBottom: 24, gap: 20 },
  section: { gap: 10 },
  rows: { gap: 2, borderRadius: 20, overflow: 'hidden' },
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  edit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
