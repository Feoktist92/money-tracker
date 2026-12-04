import {
  accounts,
  categories,
  limitOverrides,
  settings,
  tags,
  transactions,
  transactionTags,
  rules,
} from '@/shared/db/schema';
import { SEED_FLAG_KEY } from '@/shared/db/seed';
import type { Db } from '@/shared/db/types';
import { MAX_TRANSACTION_AMOUNT } from '@/shared/lib/money';
import { isDateKey, isPeriodKey } from '@/shared/lib/period';

/** Номер версии файла бэкапа (не схемы базы). Файл с большим номером приложение не читает. */
export const BACKUP_FORMAT = 1;

type Row<T extends { $inferSelect: unknown }> = T['$inferSelect'];

export interface Backup {
  app: 'monety';
  format: typeof BACKUP_FORMAT;
  createdAt: string;
  tables: {
    accounts: Row<typeof accounts>[];
    categories: Row<typeof categories>[];
    transactions: Row<typeof transactions>[];
    tags: Row<typeof tags>[];
    transactionTags: Row<typeof transactionTags>[];
    limitOverrides: Row<typeof limitOverrides>[];
    settings: Row<typeof settings>[];
    rules: Row<typeof rules>[];
  };
}

export type TableName = keyof Backup['tables'];

/** Ошибка проверки файла: сообщение по-русски, его можно показывать пользователю как есть. */
export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

export interface BackupCounts {
  accounts: number;
  categories: number;
  /** Без удалённых: пользователь их не видит. */
  transactions: number;
  tags: number;
}

/** Выгрузка всей базы. Удалённые операции входят: история восстанавливается целиком. */
export function exportBackup(db: Db, now: Date = new Date()): Backup {
  return {
    app: 'monety',
    format: BACKUP_FORMAT,
    createdAt: now.toISOString(),
    tables: {
      accounts: db.select().from(accounts).all(),
      categories: db.select().from(categories).all(),
      transactions: db.select().from(transactions).all(),
      tags: db.select().from(tags).all(),
      transactionTags: db.select().from(transactionTags).all(),
      limitOverrides: db.select().from(limitOverrides).all(),
      settings: db.select().from(settings).all(),
      rules: db.select().from(rules).all(),
    },
  };
}

export function countBackup(backup: Backup): BackupCounts {
  const t = backup.tables;
  return {
    accounts: t.accounts.length,
    categories: t.categories.length,
    transactions: t.transactions.filter((x) => x.deletedAt === null).length,
    tags: t.tags.length,
  };
}

/** Сколько всего в базе сейчас — для окна «Текущие данные будут заменены». */
export function countDb(db: Db): BackupCounts {
  return countBackup(exportBackup(db));
}

// ---------------------------------------------------------------------------
// Проверка файла
// ---------------------------------------------------------------------------

type Spec = {
  type: 'text' | 'int' | 'bool' | readonly string[];
  /** Допустим null (поле необязательное). */
  nullable?: boolean;
  /** Значение, если поля нет в файле (бэкап старого формата или поле добавлено позже). */
  fallback?: unknown | (() => unknown);
  check?: (value: never) => boolean;
  /** Что сказать, если `check` не прошла. */
  expect?: string;
};

const text: Spec = { type: 'text' };
const name: Spec = { type: 'text', check: ((v: string) => v.trim() !== '') as never, expect: 'непустой текст' };
const nullText: Spec = { type: 'text', nullable: true };
const int = (fallback?: unknown): Spec => ({ type: 'int', fallback });
const nullInt: Spec = { type: 'int', nullable: true };
const stamp: Spec = { type: 'int', fallback: () => Date.now() };
const amount: Spec = {
  type: 'int',
  check: ((v: number) => v > 0 && v <= MAX_TRANSACTION_AMOUNT) as never,
  expect: `целое число копеек от 1 до ${MAX_TRANSACTION_AMOUNT}`,
};
const nullAmount: Spec = { ...amount, nullable: true };
const dateKey: Spec = { type: 'text', check: isDateKey as never, expect: 'дата ГГГГ-ММ-ДД' };
const bool = (fallback: boolean): Spec => ({ type: 'bool', fallback });

const SPECS: { [T in TableName]: Record<string, Spec> } = {
  accounts: {
    id: text,
    name,
    type: { type: ['cash', 'card', 'savings', 'debt', 'goal'] },
    currency: { type: 'text', fallback: 'RUB' },
    initialBalance: int(0),
    icon: text,
    color: text,
    sortOrder: int(0),
    includeInTotal: bool(true),
    archived: bool(false),
    cardLast4: nullText,
    goalTarget: nullInt,
    goalDeadline: nullText,
    createdAt: stamp,
    updatedAt: stamp,
  },
  categories: {
    id: text,
    name,
    kind: { type: ['income', 'expense'] },
    icon: text,
    color: text,
    sortOrder: int(0),
    archived: bool(false),
    monthlyLimit: nullInt,
    carryMode: { type: ['none', 'surplus', 'surplus_debt'], fallback: 'none' },
    carryStart: nullText,
    createdAt: stamp,
    updatedAt: stamp,
  },
  transactions: {
    id: text,
    type: { type: ['income', 'expense', 'transfer'] },
    amount,
    toAmount: nullAmount,
    fromAccountId: nullText,
    toAccountId: nullText,
    categoryId: nullText,
    date: dateKey,
    note: nullText,
    recurringId: nullText,
    importHash: nullText,
    pendingId: nullText,
    deletedAt: nullInt,
    createdAt: stamp,
    updatedAt: stamp,
  },
  tags: { id: text, name, createdAt: stamp, updatedAt: stamp },
  transactionTags: { transactionId: text, tagId: text, createdAt: stamp, updatedAt: stamp },
  limitOverrides: {
    categoryId: text,
    period: { type: 'text', check: isPeriodKey as never, expect: 'период ГГГГ-ММ' },
    amount,
    createdAt: stamp,
    updatedAt: stamp,
  },
  settings: { key: name, value: text, createdAt: stamp, updatedAt: stamp },
  rules: {
    id: text,
    pattern: name,
    matchField: { type: ['merchant', 'description'] },
    action: { type: ['categorize', 'skip'] },
    categoryId: nullText,
    sortOrder: int(0),
    createdAt: stamp,
    updatedAt: stamp,
  },
};

/** Таблицы, появившиеся после первой версии формата: в старом файле их может не быть, это пустой список. */
const ADDED_LATER: ReadonlySet<TableName> = new Set(['rules']);

const TABLES = Object.keys(SPECS) as TableName[];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function readField(table: TableName, line: number, field: string, spec: Spec, raw: unknown): unknown {
  const where = `${table}, строка ${line}, поле «${field}»`;
  if (raw === undefined) {
    if ('fallback' in spec) return typeof spec.fallback === 'function' ? spec.fallback() : spec.fallback;
    if (spec.nullable) return null;
    throw new BackupError(`${where}: нет значения`);
  }
  if (raw === null) {
    if (spec.nullable) return null;
    throw new BackupError(`${where}: пустое значение`);
  }
  if (Array.isArray(spec.type)) {
    if (typeof raw !== 'string' || !spec.type.includes(raw)) {
      throw new BackupError(`${where}: допустимо ${spec.type.join(', ')}, получено ${JSON.stringify(raw)}`);
    }
    return raw;
  }
  const kind = spec.type as 'text' | 'int' | 'bool';
  const ok =
    kind === 'text' ? typeof raw === 'string' : kind === 'bool' ? typeof raw === 'boolean' : Number.isSafeInteger(raw);
  if (!ok) {
    const want = kind === 'text' ? 'текст' : kind === 'bool' ? 'да/нет' : 'целое число';
    throw new BackupError(`${where}: ждали ${want}, получено ${JSON.stringify(raw)}`);
  }
  if (spec.check && !spec.check(raw as never)) {
    throw new BackupError(`${where}: ждали ${spec.expect ?? 'другое значение'}, получено ${JSON.stringify(raw)}`);
  }
  return raw;
}

function readTable<T extends TableName>(table: T, raw: unknown): Backup['tables'][T] {
  if (!Array.isArray(raw)) throw new BackupError(`В файле нет списка «${table}»`);
  const specs = Object.entries(SPECS[table]);
  return raw.map((item, i) => {
    if (!isObject(item)) throw new BackupError(`${table}, строка ${i + 1}: ждали объект`);
    return Object.fromEntries(specs.map(([field, spec]) => [field, readField(table, i + 1, field, spec, item[field])]));
  }) as Backup['tables'][T];
}

/** Ключ уникальности каждой таблицы: по нему ищем повторы. */
const KEYS: { [T in TableName]: (row: Backup['tables'][T][number]) => string } = {
  accounts: (r) => r.id,
  categories: (r) => r.id,
  transactions: (r) => r.id,
  tags: (r) => r.id,
  transactionTags: (r) => `${r.transactionId}\u0000${r.tagId}`,
  limitOverrides: (r) => `${r.categoryId}\u0000${r.period}`,
  settings: (r) => r.key,
  rules: (r) => r.id,
};

function checkUnique(table: TableName, rows: readonly unknown[]): void {
  const key = KEYS[table] as (row: unknown) => string;
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const k = key(row);
    if (seen.has(k)) throw new BackupError(`${table}, строка ${i + 1}: повтор ключа`);
    seen.add(k);
  });
}

/**
 * Разбирает содержимое файла и проверяет его целиком до любой записи в базу.
 * Бросает `BackupError` с понятным сообщением; при успехе возвращает файл с дозаполненными полями.
 */
export function validateBackup(raw: unknown): Backup {
  if (!isObject(raw) || raw.app !== 'monety' || typeof raw.format !== 'number' || !isObject(raw.tables)) {
    throw new BackupError('Файл не похож на бэкап «Монет»');
  }
  if (!Number.isInteger(raw.format) || raw.format < 1) throw new BackupError('Файл не похож на бэкап «Монет»');
  if (raw.format > BACKUP_FORMAT) {
    throw new BackupError('Бэкап создан более новой версией приложения: обновите «Монеты» и повторите');
  }
  const rawTables = raw.tables;
  const parsed = Object.fromEntries(
    TABLES.map((t) => [t, readTable(t, rawTables[t] === undefined && ADDED_LATER.has(t) ? [] : rawTables[t])]),
  ) as Backup['tables'];
  for (const t of TABLES) checkUnique(t, parsed[t]);
  checkTags(parsed);
  checkReferences(parsed);
  return {
    app: 'monety',
    format: BACKUP_FORMAT,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    tables: parsed,
  };
}

function checkTags(t: Backup['tables']): void {
  const names = new Set<string>();
  t.tags.forEach((tag, i) => {
    if (names.has(tag.name)) throw new BackupError(`tags, строка ${i + 1}: повтор названия «${tag.name}»`);
    names.add(tag.name);
  });
}

function checkReferences(t: Backup['tables']): void {
  const accountIds = new Set(t.accounts.map((a) => a.id));
  const categoryIds = new Set(t.categories.map((c) => c.id));
  const tagIds = new Set(t.tags.map((x) => x.id));
  const transactionIds = new Set(t.transactions.map((x) => x.id));

  t.transactions.forEach((tx, i) => {
    const where = `transactions, строка ${i + 1}`;
    for (const [field, id] of [
      ['fromAccountId', tx.fromAccountId],
      ['toAccountId', tx.toAccountId],
    ] as const) {
      if (id !== null && !accountIds.has(id))
        throw new BackupError(`${where}: счёт из поля «${field}» не найден в файле`);
    }
    if (tx.categoryId !== null && !categoryIds.has(tx.categoryId)) {
      throw new BackupError(`${where}: категория не найдена в файле`);
    }
    if (tx.type === 'expense' && tx.fromAccountId === null)
      throw new BackupError(`${where}: у расхода нет fromAccountId`);
    if (tx.type === 'income' && tx.toAccountId === null) throw new BackupError(`${where}: у дохода нет toAccountId`);
    if (tx.type === 'transfer') {
      if (tx.fromAccountId === null || tx.toAccountId === null) {
        throw new BackupError(`${where}: у перевода должны быть fromAccountId и toAccountId`);
      }
      if (tx.fromAccountId === tx.toAccountId) throw new BackupError(`${where}: перевод на тот же счёт`);
    }
  });
  t.transactionTags.forEach((link, i) => {
    if (!transactionIds.has(link.transactionId))
      throw new BackupError(`transactionTags, строка ${i + 1}: операция не найдена в файле`);
    if (!tagIds.has(link.tagId)) throw new BackupError(`transactionTags, строка ${i + 1}: тег не найден в файле`);
  });
  t.rules.forEach((rule, i) => {
    if (rule.categoryId !== null && !categoryIds.has(rule.categoryId)) {
      throw new BackupError(`rules, строка ${i + 1}: категория не найдена в файле`);
    }
  });
  t.limitOverrides.forEach((o, i) => {
    if (!categoryIds.has(o.categoryId))
      throw new BackupError(`limitOverrides, строка ${i + 1}: категория не найдена в файле`);
  });
}

// ---------------------------------------------------------------------------
// Восстановление
// ---------------------------------------------------------------------------

/** Строк в одном INSERT: до 15 колонок × 50 = 750 переменных, ниже старого предела SQLite в 999. */
const CHUNK = 50;

function insertAll<T>(rows: T[], insert: (chunk: T[]) => void): void {
  for (let i = 0; i < rows.length; i += CHUNK) insert(rows.slice(i, i + CHUNK));
}

/**
 * Заменяет все данные содержимым проверенного бэкапа — одной транзакцией: при любом сбое
 * в базе остаётся то, что было. Внешние ключи включены, поэтому порядок важен: удаляем
 * «дочерние → родительские», вставляем «родительские → дочерние».
 */
export function restoreBackup(db: Db, backup: Backup): void {
  const t = backup.tables;
  db.transaction((tx) => {
    tx.delete(rules).run();
    tx.delete(transactionTags).run();
    tx.delete(limitOverrides).run();
    tx.delete(transactions).run();
    tx.delete(tags).run();
    tx.delete(categories).run();
    tx.delete(accounts).run();
    tx.delete(settings).run();

    insertAll(t.accounts, (c) => tx.insert(accounts).values(c).run());
    insertAll(t.categories, (c) => tx.insert(categories).values(c).run());
    insertAll(t.tags, (c) => tx.insert(tags).values(c).run());
    // Флаг «стартовые данные уже созданы» обязан остаться: без него при следующем запуске
    // сид добавил бы стандартные счета и категории поверх восстановленных.
    const flag = t.settings.some((s) => s.key === SEED_FLAG_KEY)
      ? []
      : [{ key: SEED_FLAG_KEY, value: JSON.stringify(Date.now()), createdAt: Date.now(), updatedAt: Date.now() }];
    insertAll([...t.settings, ...flag], (c) => tx.insert(settings).values(c).run());
    insertAll(t.transactions, (c) => tx.insert(transactions).values(c).run());
    insertAll(t.rules, (c) => tx.insert(rules).values(c).run());
    insertAll(t.limitOverrides, (c) => tx.insert(limitOverrides).values(c).run());
    insertAll(t.transactionTags, (c) => tx.insert(transactionTags).values(c).run());
  });
}
