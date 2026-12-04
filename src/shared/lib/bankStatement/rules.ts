import type { Kopecks } from '../money';
import type { DateKey } from '../period';

/** Строка выписки после разбора любого источника (PDF банка, CSV). */
export interface ParsedRow {
  date: DateKey;
  /** «ЧЧ:ММ:СС», если банк его даёт. */
  time: string | null;
  /** Копейки со знаком: минус — списание. */
  amount: Kopecks;
  /** Назначение платежа одной строкой. */
  text: string;
  /** Название магазина, если его удалось выделить. */
  merchant: string | null;
  /** Номер документа банка, если есть. */
  externalId: string | null;
  /** Остаток после операции, если банк его даёт (нужен для проверки разбора). */
  balanceAfter: Kopecks | null;
}

export interface ImportRule {
  /** Подстрока без учёта регистра. */
  pattern: string;
  matchField: 'merchant' | 'description';
  action: 'categorize' | 'skip';
  /** Для «categorize»; null — «это обычная операция», категорию выберут позже. */
  categoryId: string | null;
}

export type Decision =
  | { action: 'import'; categoryId: string | null; /** Сработало какое-то правило. */ ruled: boolean }
  | { action: 'skip'; ruled: boolean };

/** Для сравнения: без регистра, «ё» как «е», пробелы одинарные. */
const normalize = (s: string): string => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/**
 * Хэш каждой строки для дедупликации (`transactions.importHash`), в порядке строк. Есть номер документа банка —
 * хэш из него; иначе из счёта, даты, времени, суммы и текста. Номер в конце различает одинаковые строки внутри
 * одного файла: две одинаковые покупки в один день — две операции, а не дубль.
 */
export function importHashes(rows: readonly ParsedRow[], source: string, accountId: string): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const key = r.externalId
      ? `${source}:${r.externalId}:${r.amount}`
      : `csv:${accountId}:${r.date}:${r.time ?? ''}:${r.amount}:${normalize(r.text)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return `${key}:${n}`;
  });
}

/**
 * Что делать со строкой: первое по порядку подошедшее правило. Категория, не подходящая по виду (расходная — для
 * поступления) или уже удалённая, правило не применяет — ищем дальше. Без правила строка импортируется без категории.
 */
export function classifyRow(
  row: ParsedRow,
  rules: readonly ImportRule[],
  kindOf: (categoryId: string) => 'income' | 'expense' | undefined,
): Decision {
  const direction = row.amount < 0 ? 'expense' : 'income';
  for (const rule of rules) {
    const pattern = normalize(rule.pattern);
    const field = rule.matchField === 'merchant' ? row.merchant : row.text;
    if (pattern === '' || field === null || !normalize(field).includes(pattern)) continue;
    if (rule.action === 'skip') return { action: 'skip', ruled: true };
    if (rule.categoryId !== null && kindOf(rule.categoryId) !== direction) continue;
    return { action: 'import', categoryId: rule.categoryId, ruled: true };
  }
  return { action: 'import', categoryId: null, ruled: false };
}
