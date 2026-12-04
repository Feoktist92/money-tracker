import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { StatementPreview } from '@/features/statement-import';
import { goBack } from '@/shared/lib/navigation';
import { toDateKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

import { addedText, removedText, statementCaption } from '../model/importText';
import { useLeaveGuard } from '../model/useLeaveGuard';
import { useStatementImport } from '../model/useStatementImport';

/** Экран «Импорт выписки»: выбор PDF-файла, предпросмотр, запись и отмена. */
export function StatementImportPage() {
  const t = useTokens();
  const flow = useStatementImport();
  const leave = useLeaveGuard(flow.dirty, flow.saving);
  const today = toDateKey(new Date());
  const { current } = flow;

  return (
    <Screen bottomInset>
      <ScreenHeader title="Импорт выписки" onBack={leave} />
      {current.step === 'preview' && flow.context ? (
        <StatementPreview
          caption={statementCaption(current.loaded.statement.period, current.loaded.statement.rows.length, today)}
          context={flow.context}
          state={flow.state}
          onStateChange={flow.setState}
          accounts={current.loaded.accounts.map((a) => ({ value: a.id, label: a.name }))}
          accountId={flow.accountId}
          onAccountChange={flow.setAccountId}
          busy={flow.saving}
          onConfirm={() => void flow.confirm()}
          today={today}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {current.step === 'start' ? (
            <>
              <AppText>
                Выберите «Справку о движении средств» Ozon Банка в PDF. Перед записью можно проверить каждую операцию.
              </AppText>
              <AppText variant="caption" color={t.inkSecondary}>
                Файл читается на телефоне и никуда не отправляется.
              </AppText>
              {current.error ? (
                <View accessibilityLiveRegion="polite">
                  <AppText color={t.over.text}>{current.error}</AppText>
                </View>
              ) : null}
              <ActionButton label="Выбрать файл" onPress={() => void flow.pick()} />
            </>
          ) : null}
          {current.step === 'reading' ? (
            <View accessibilityLiveRegion="polite" style={styles.reading}>
              <ActivityIndicator size="large" color={t.accent} />
              <AppText color={t.inkSecondary}>Читаем выписку…</AppText>
            </View>
          ) : null}
          {current.step === 'done' ? (
            <>
              <View accessibilityLiveRegion="polite" style={styles.result}>
                <AppText variant="titleApp">{addedText(current.saved.addedIds.length)}</AppText>
                <AppText
                  color={t.inkSecondary}
                >{`Пропущено ${current.skipped}, уже было ${current.duplicates}.`}</AppText>
                {current.saved.rules > 0 ? (
                  <AppText color={t.inkSecondary}>{`Запомнено правил: ${current.saved.rules}.`}</AppText>
                ) : null}
              </View>
              <ActionButton label="Готово" onPress={goBack} />
              {current.saved.addedIds.length > 0 ? (
                <ActionButton label="Отменить импорт" variant="secondary" onPress={flow.undo} />
              ) : null}
            </>
          ) : null}
          {current.step === 'undone' ? (
            <>
              <View accessibilityLiveRegion="polite">
                <AppText>{removedText(current.removed)}</AppText>
              </View>
              <ActionButton label="Готово" onPress={goBack} />
            </>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  reading: { alignItems: 'center', gap: 16, paddingTop: 48 },
  result: { gap: 4 },
});
