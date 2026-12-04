import { type Href, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { goBack } from '@/shared/lib/navigation';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';
import { ListRow } from '@/shared/ui/ListRow';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

import { useDataActions } from '../model/useDataActions';

/** Экран «Данные»: резервная копия, восстановление, импорт выписки и экспорт в CSV. */
export function DataPage() {
  const t = useTokens();
  const backup = useDataActions();
  const ignoreWhileBusy = (action: () => unknown) => () => {
    if (!backup.busy) void action();
  };

  return (
    <Screen bottomInset>
      <ScreenHeader title="Данные" onBack={goBack} />
      <ScrollView contentContainerStyle={styles.body}>
        <AppText variant="label" color={t.inkSecondary}>
          Резервная копия
        </AppText>
        <ListRow
          leading={<AppIcon name="archive" size={22} color={t.accent} />}
          title="Сделать бэкап"
          subtitle="Весь учёт одним файлом"
          accessibilityHint="Подготовить файл и выбрать, куда его отправить"
          onPress={ignoreWhileBusy(backup.createBackup)}
        />
        <ListRow
          leading={<AppIcon name="archive-restore" size={22} color={t.accent} />}
          title="Восстановить из бэкапа"
          subtitle="Заменит текущие данные"
          accessibilityHint="Выбрать файл бэкапа"
          onPress={ignoreWhileBusy(backup.restoreFromFile)}
        />
        {backup.hasSafetyCopy && (
          <ListRow
            leading={<AppIcon name="archive" size={22} color={t.inkSecondary} />}
            title="Копия перед восстановлением"
            subtitle="Что было до замены"
            accessibilityHint="Отправить файл с прежними данными"
            onPress={ignoreWhileBusy(backup.shareSafetyCopy)}
          />
        )}
        <AppText variant="label" color={t.inkSecondary} style={styles.section}>
          Выписки и таблицы
        </AppText>
        <ListRow
          leading={<AppIcon name="file-down" size={22} color={t.accent} />}
          title="Импорт выписки"
          subtitle="PDF Ozon Банка"
          accessibilityHint="Выбрать файл выписки и проверить операции перед записью"
          onPress={ignoreWhileBusy(() => router.push('/data/import' as Href))}
        />
        <ListRow
          leading={<AppIcon name="receipt" size={22} color={t.accent} />}
          title="Экспорт в CSV"
          subtitle="Операции для Excel и таблиц"
          accessibilityHint="Выбрать, какие операции выгрузить"
          onPress={ignoreWhileBusy(backup.exportCsv)}
        />
        {backup.status && (
          <View accessibilityLiveRegion="polite" style={styles.status}>
            <AppText variant="caption" color={backup.status.tone === 'error' ? t.over.text : t.inkSecondary}>
              {backup.status.text}
            </AppText>
          </View>
        )}
        <AppText variant="caption" color={t.inkSecondary} style={styles.note}>
          Файл бэкапа содержит все ваши финансовые данные. Храните его там, куда посторонние не доберутся.
        </AppText>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 8 },
  section: { paddingTop: 16 },
  status: { paddingTop: 8 },
  note: { paddingTop: 16 },
});
