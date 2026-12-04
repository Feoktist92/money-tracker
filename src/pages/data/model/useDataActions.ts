import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { BackupError, countBackup, countDb, exportBackup, restoreBackup, validateBackup } from '@/entities/backup';
import { getSettings } from '@/entities/settings';
import { ALL_TIME, listTransactions, transactionsToCsv } from '@/entities/transaction';
import { db } from '@/shared/db/client';
import { fileExists, fileUri, pickFile, shareFile, writeTextFile } from '@/shared/lib/files';
import { type DateKey, periodOf, periodRange, toDateKey } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';

import { backupFileName, describeCounts, restoreMessage, SAFETY_COPY } from './dataText';

export interface DataStatus {
  tone: 'info' | 'error';
  text: string;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Системное окно подтверждения как обещание: true — «Заменить», false — отмена или закрытие кнопкой «Назад». */
function confirmReplace(message: string): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Заменить данные из файла?',
      message,
      [
        { text: 'Отмена', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Заменить', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

type Scope = 'all' | 'period';

/** Что выгружать в CSV: окно выбора как обещание; null — отмена. */
function askScope(): Promise<Scope | null> {
  return new Promise((resolve) =>
    Alert.alert(
      'Экспорт в CSV',
      'Какие операции выгрузить?',
      // На Android три кнопки показываются снизу вверх: первая — внизу. Отмена внизу, частый выбор сверху.
      [
        { text: 'Отмена', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Всё время', onPress: () => resolve('all') },
        { text: 'Текущий период', onPress: () => resolve('period') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );
}

async function currentPeriodRange(today: DateKey): Promise<{ start: DateKey; endExclusive: DateKey }> {
  const { monthStartDay } = await getSettings(db);
  return periodRange(periodOf(today, monthStartDay), monthStartDay);
}

/** Действия раздела «Данные»: бэкап, восстановление, копия перед восстановлением, экспорт в CSV. */
export function useDataActions() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [hasSafetyCopy, setHasSafetyCopy] = useState(() =>
    fileExists('document', SAFETY_COPY.folder, SAFETY_COPY.name),
  );

  /** Общая обвязка: блокирует кнопки на время работы и превращает любой сбой в сообщение на экране. */
  const run = useCallback(async (job: () => Promise<DataStatus | null>) => {
    setBusy(true);
    setStatus(null);
    try {
      setStatus(await job());
    } catch (e) {
      setStatus({ tone: 'error', text: e instanceof BackupError ? e.message : `Не получилось: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  }, []);

  const createBackup = useCallback(
    () =>
      run(async () => {
        const backup = exportBackup(db);
        const uri = writeTextFile('cache', 'backups', backupFileName(toDateKey(new Date())), JSON.stringify(backup));
        const shared = await shareFile(uri, 'application/json', 'Бэкап «Монет»');
        if (!shared) return { tone: 'error', text: 'На этом устройстве нет окна «Поделиться».' };
        return { tone: 'info', text: `Бэкап готов: ${describeCounts(countBackup(backup))}.` };
      }),
    [run],
  );

  const restoreFromFile = useCallback(
    () =>
      run(async () => {
        const picked = await pickFile();
        if (!picked) return null;

        let raw: unknown;
        try {
          raw = JSON.parse(await picked.readText());
        } catch {
          return { tone: 'error', text: 'Файл не похож на бэкап «Монет»: его не удалось прочитать.' };
        }
        const backup = validateBackup(raw); // BackupError покажет run

        const ok = await confirmReplace(restoreMessage(countBackup(backup), countDb(db), backup.createdAt));
        if (!ok) return null;

        // Копия прежних данных ДО замены: если файл оказался не тот, всё можно вернуть.
        writeTextFile('document', SAFETY_COPY.folder, SAFETY_COPY.name, JSON.stringify(exportBackup(db)));
        setHasSafetyCopy(true);
        restoreBackup(db, backup);
        return { tone: 'info', text: `Данные заменены: ${describeCounts(countBackup(backup))}.` };
      }),
    [run],
  );

  const shareSafetyCopy = useCallback(
    () =>
      run(async () => {
        const shared = await shareFile(
          fileUri('document', SAFETY_COPY.folder, SAFETY_COPY.name),
          'application/json',
          'Копия данных перед восстановлением',
        );
        return shared ? null : { tone: 'error', text: 'На этом устройстве нет окна «Поделиться».' };
      }),
    [run],
  );

  const exportCsv = useCallback(
    () =>
      run(async () => {
        const scope = await askScope();
        if (!scope) return null;
        const today = toDateKey(new Date());
        const range = scope === 'all' ? ALL_TIME : await currentPeriodRange(today);
        const rows = await listTransactions(db, range);
        if (rows.length === 0) return { tone: 'info', text: 'За выбранное время операций нет, выгружать нечего.' };
        const name = scope === 'all' ? `monety-operations-${today}.csv` : `monety-period-${range.start}.csv`;
        const uri = writeTextFile('cache', 'exports', name, transactionsToCsv(rows));
        const shared = await shareFile(uri, 'text/csv', 'Операции «Монет» в CSV');
        if (!shared) return { tone: 'error', text: 'На этом устройстве нет окна «Поделиться».' };
        return {
          tone: 'info',
          text: `Выгружено: ${rows.length} ${pluralRu(rows.length, ['операция', 'операции', 'операций'])}.`,
        };
      }),
    [run],
  );

  return { busy, status, hasSafetyCopy, createBackup, restoreFromFile, shareSafetyCopy, exportCsv };
}
