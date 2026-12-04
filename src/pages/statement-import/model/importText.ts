import { type DateKey, shortDate } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';

const operations = (n: number) => `${n} ${pluralRu(n, ['операция', 'операции', 'операций'])}`;

/** «1 ноя – 30 ноя · 246 операций». */
export function statementCaption(period: { from: DateKey; to: DateKey } | null, rows: number, today: DateKey): string {
  return [period && `${shortDate(period.from, today)} – ${shortDate(period.to, today)}`, operations(rows)]
    .filter(Boolean)
    .join(' · ');
}

export const addedText = (n: number): string =>
  `${pluralRu(n, ['Добавлена', 'Добавлены', 'Добавлено'])} ${operations(n)}.`;

export const removedText = (n: number): string =>
  `Импорт отменён: ${pluralRu(n, ['удалена', 'удалены', 'удалено'])} ${operations(n)}.`;
