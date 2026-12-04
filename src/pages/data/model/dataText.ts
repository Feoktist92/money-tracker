import type { BackupCounts } from '@/entities/backup';
import { type DateKey, longDate, toDateKey } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';

/** Имя файла бэкапа: monety-2026-12-04.json. */
export const backupFileName = (date: DateKey): string => `monety-${date}.json`;

/** Копия данных перед восстановлением: лежит в приложении и заменяется при следующем восстановлении. */
export const SAFETY_COPY = { folder: 'backups', name: 'before-restore.json' } as const;

/** «2 счёта, 9 категорий, 245 операций». */
export function describeCounts(c: BackupCounts): string {
  return [
    `${c.accounts} ${pluralRu(c.accounts, ['счёт', 'счёта', 'счетов'])}`,
    `${c.categories} ${pluralRu(c.categories, ['категория', 'категории', 'категорий'])}`,
    `${c.transactions} ${pluralRu(c.transactions, ['операция', 'операции', 'операций'])}`,
  ].join(', ');
}

/** Текст окна подтверждения: что в файле, что в приложении сейчас и что произойдёт. */
export function restoreMessage(file: BackupCounts, current: BackupCounts, createdAt: string): string {
  const made = Number.isNaN(Date.parse(createdAt)) ? '' : ` от ${longDate(toDateKey(new Date(createdAt)))}`;
  return [
    `В файле${made}: ${describeCounts(file)}.`,
    `Сейчас в приложении: ${describeCounts(current)}.`,
    'Текущие данные будут заменены. Копию прежних данных приложение сохранит у себя, её можно отправить с этого экрана.',
  ].join('\n\n');
}
