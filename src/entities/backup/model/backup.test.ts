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
import { seedDefaults } from '@/shared/db/seed';
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';
import type { Db } from '@/shared/db/types';

import {
  BACKUP_FORMAT,
  type Backup,
  BackupError,
  countBackup,
  countDb,
  exportBackup,
  restoreBackup,
  validateBackup,
} from './backup';

const NOW = new Date('2026-12-04T10:38:00.000Z');

const row = <T>(rows: T[], i = 0): T => {
  const r = rows[i];
  if (r === undefined) throw new Error(`нет строки ${i}`);
  return r;
};
const must = (map: Record<string, string>, key: string): string => {
  const v = map[key];
  if (v === undefined) throw new Error(`нет ${key}`);
  return v;
};

/** Небольшой, но полный набор: все виды операций, удалённая, теги, лимит месяца, настройки. */
async function filledDb(): Promise<{ db: Db; ids: Awaited<ReturnType<typeof seededIds>> }> {
  const db = createTestDb();
  const ids = await seededIds(db);
  const main = must(ids.account, 'Основная');
  const savings = must(ids.account, 'Накопления');
  const food = must(ids.category, 'Продукты');
  const salary = must(ids.category, 'Зарплата');
  const expense = insertTestTransaction(db, {
    type: 'expense',
    amount: 12_345,
    fromAccountId: main,
    categoryId: food,
    date: '2026-12-01',
    note: 'Пятёрочка; «молоко»',
    importHash: 'ozon:1',
  });
  insertTestTransaction(db, {
    type: 'income',
    amount: 5_000_000,
    toAccountId: main,
    categoryId: salary,
    date: '2026-12-02',
  });
  insertTestTransaction(db, {
    type: 'transfer',
    amount: 100_000,
    toAmount: 99_000,
    fromAccountId: main,
    toAccountId: savings,
    date: '2026-12-03',
  });
  insertTestTransaction(db, {
    type: 'expense',
    amount: 777,
    fromAccountId: main,
    categoryId: food,
    date: '2026-11-30',
    deletedAt: 1_764_000_000_000,
  });
  db.insert(tags).values({ id: 't1', name: 'еда' }).run();
  db.insert(tags).values({ id: 't2', name: 'отпуск' }).run();
  db.insert(transactionTags).values({ transactionId: expense, tagId: 't1' }).run();
  db.insert(transactionTags).values({ transactionId: expense, tagId: 't2' }).run();
  db.insert(limitOverrides).values({ categoryId: food, period: '2026-12', amount: 2_000_000 }).run();
  db.insert(settings).values({ key: 'monthStartDay', value: '5' }).run();
  db.insert(rules)
    .values({
      id: 'r1',
      pattern: 'пятёрочка',
      matchField: 'merchant',
      action: 'categorize',
      categoryId: food,
      sortOrder: 1,
    })
    .run();
  db.insert(rules)
    .values({ id: 'r2', pattern: 'собственных средств', matchField: 'description', action: 'skip', sortOrder: 2 })
    .run();
  return { db, ids };
}

const dump = (db: Db) => ({
  accounts: db.select().from(accounts).all(),
  categories: db.select().from(categories).all(),
  transactions: db.select().from(transactions).all(),
  tags: db.select().from(tags).all(),
  transactionTags: db.select().from(transactionTags).all(),
  limitOverrides: db.select().from(limitOverrides).all(),
  settings: db.select().from(settings).all(),
  rules: db.select().from(rules).all(),
});

const sorted = <T extends Record<string, unknown>>(rows: T[], key: string): T[] =>
  [...rows].sort((a, b) => String(a[key]).localeCompare(String(b[key])));

/** Глубокая копия через JSON — ровно то, что происходит с файлом. */
const viaFile = (b: Backup): unknown => JSON.parse(JSON.stringify(b));

describe('exportBackup', () => {
  it('кладёт в файл все таблицы, формат и время', async () => {
    const { db } = await filledDb();
    const backup = exportBackup(db, NOW);
    expect(backup.app).toBe('monety');
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.createdAt).toBe('2026-12-04T10:38:00.000Z');
    expect(backup.tables.transactions).toHaveLength(4); // вместе с удалённой
    expect(backup.tables.tags).toHaveLength(2);
    expect(backup.tables.transactionTags).toHaveLength(2);
    expect(backup.tables.limitOverrides).toHaveLength(1);
    expect(backup.tables.settings).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'monthStartDay', value: '5' })]),
    );
  });
});

describe('круг: выгрузить → восстановить', () => {
  it('в чистой базе всё совпадает до последнего поля, включая удалённые операции и суммы в копейках', async () => {
    const { db } = await filledDb();
    const before = dump(db);
    const file = viaFile(exportBackup(db, NOW));

    const target = createTestDb();
    restoreBackup(target, validateBackup(file));
    const after = dump(target);

    expect(sorted(after.accounts, 'id')).toEqual(sorted(before.accounts, 'id'));
    expect(sorted(after.categories, 'id')).toEqual(sorted(before.categories, 'id'));
    expect(sorted(after.transactions, 'id')).toEqual(sorted(before.transactions, 'id'));
    expect(sorted(after.tags, 'id')).toEqual(sorted(before.tags, 'id'));
    expect(sorted(after.transactionTags, 'tagId')).toEqual(sorted(before.transactionTags, 'tagId'));
    expect(after.limitOverrides).toEqual(before.limitOverrides);
    expect(after.settings).toEqual(before.settings);
    expect(sorted(after.rules, 'id')).toEqual(sorted(before.rules, 'id'));
  });

  it('заменяет то, что было в базе, а не дописывает к нему', async () => {
    const { db } = await filledDb();
    const file = viaFile(exportBackup(db, NOW));

    const target = createTestDb();
    const other = await seededIds(target); // тот же сид: те же имена, но другие id
    insertTestTransaction(target, {
      type: 'expense',
      amount: 1,
      fromAccountId: Object.values(other.account)[0],
      categoryId: must(other.category, 'Продукты'),
      date: '2026-12-02',
    });
    target.insert(tags).values({ id: 'old', name: 'старый' }).run();
    target.insert(settings).values({ key: 'theme', value: '"dark"' }).run();

    restoreBackup(target, validateBackup(file));

    expect(target.select().from(transactions).all()).toHaveLength(4);
    expect(
      target
        .select()
        .from(tags)
        .all()
        .map((t) => t.name)
        .sort(),
    ).toEqual(['еда', 'отпуск']);
    // Старая настройка «theme» исчезла, настройки файла на месте.
    expect(
      target
        .select()
        .from(settings)
        .all()
        .map((s) => s.key)
        .sort(),
    ).toEqual(['monthStartDay', 'seededAt']);
  });

  it('бэкап без флага сида не даёт сиду дописать стандартные счета после восстановления', async () => {
    const { db } = await filledDb();
    const file = viaFile(exportBackup(db, NOW)) as { tables: { settings: { key: string }[] } };
    file.tables.settings = file.tables.settings.filter((s) => s.key !== 'seededAt');

    const target = createTestDb();
    restoreBackup(target, validateBackup(file));
    const accountsBefore = target.select().from(accounts).all().length;

    await seedDefaults(target); // как при следующем запуске приложения
    expect(target.select().from(accounts).all()).toHaveLength(accountsBefore);
  });

  it('счётчики до и после совпадают; удалённые операции не считаются', async () => {
    const { db } = await filledDb();
    const backup = validateBackup(viaFile(exportBackup(db, NOW)));
    const counts = countBackup(backup);
    expect(counts).toMatchObject({ transactions: 3, tags: 2 });
    expect(counts.accounts).toBeGreaterThan(0);
    expect(countDb(db)).toEqual(counts);
  });
});

describe('restoreBackup: целостность', () => {
  it('сбой посередине откатывает всё: старые данные на месте', async () => {
    const { db } = await filledDb();
    const backup = validateBackup(viaFile(exportBackup(db, NOW)));
    // Испорчено уже после проверки: дубль счёта упадёт на вставке, когда старое уже удалено.
    backup.tables.accounts.push({ ...row(backup.tables.accounts, 0) });

    const target = createTestDb();
    const ids = await seededIds(target);
    insertTestTransaction(target, {
      type: 'expense',
      amount: 4_200,
      fromAccountId: must(ids.account, 'Основная'),
      categoryId: must(ids.category, 'Продукты'),
      date: '2026-12-02',
    });
    const before = dump(target);

    expect(() => restoreBackup(target, backup)).toThrow();
    expect(dump(target)).toEqual(before);
  });
});

describe('validateBackup: отказы', () => {
  const good = async () => viaFile(exportBackup((await filledDb()).db, NOW)) as Backup;
  const rejects = async (mutate: (b: Backup) => void, message: RegExp) => {
    const b = await good();
    mutate(b);
    expect(() => validateBackup(viaFile(b))).toThrow(BackupError);
    expect(() => validateBackup(viaFile(b))).toThrow(message);
  };

  it('не JSON-объект, чужое приложение, новый формат', async () => {
    expect(() => validateBackup(null)).toThrow(/не похож на бэкап/);
    expect(() => validateBackup([])).toThrow(/не похож на бэкап/);
    await rejects((b) => ((b as { app: string }).app = 'other'), /не похож на бэкап/);
    await rejects((b) => ((b as { format: number }).format = BACKUP_FORMAT + 1), /новой версией/);
    await rejects((b) => ((b as { format: unknown }).format = 'x'), /не похож на бэкап/);
  });

  it('нет таблицы или она не массив', async () => {
    await rejects((b) => delete (b.tables as Partial<Backup['tables']>).tags, /tags/);
    await rejects((b) => ((b.tables as { tags: unknown }).tags = {}), /tags/);
  });

  it('сумма: не целая, ноль, отрицательная, больше предела', async () => {
    await rejects((b) => (row(b.tables.transactions, 0).amount = 10.5), /amount/);
    await rejects((b) => (row(b.tables.transactions, 0).amount = 0), /amount/);
    await rejects((b) => (row(b.tables.transactions, 0).amount = -5), /amount/);
    await rejects((b) => (row(b.tables.transactions, 0).amount = 100_000_000_000), /amount/);
  });

  it('дата и период в неверном формате', async () => {
    await rejects((b) => (row(b.tables.transactions, 0).date = '2026-13-40'), /date/);
    await rejects((b) => (row(b.tables.transactions, 0).date = '04.12.2026'), /date/);
    await rejects((b) => (row(b.tables.limitOverrides, 0).period = '2026-13'), /period/);
  });

  it('битые ссылки: счёт, категория, тег, операция', async () => {
    await rejects((b) => (row(b.tables.transactions, 0).fromAccountId = 'нет такого'), /счёт/);
    await rejects((b) => (row(b.tables.transactions, 0).categoryId = 'нет такой'), /категори/);
    await rejects((b) => (row(b.tables.transactionTags, 0).tagId = 'нет такого'), /тег/);
    await rejects((b) => (row(b.tables.transactionTags, 0).transactionId = 'нет такой'), /операци/);
    await rejects((b) => (row(b.tables.limitOverrides, 0).categoryId = 'нет такой'), /категори/);
  });

  it('дубли ключей', async () => {
    await rejects((b) => b.tables.accounts.push({ ...row(b.tables.accounts, 0) }), /accounts.*повтор/);
    await rejects((b) => b.tables.transactions.push({ ...row(b.tables.transactions, 0) }), /transactions.*повтор/);
    await rejects((b) => b.tables.tags.push({ ...row(b.tables.tags, 0), id: 'другой' }), /tags.*повтор/);
    await rejects(
      (b) => b.tables.transactionTags.push({ ...row(b.tables.transactionTags, 0) }),
      /transactionTags.*повтор/,
    );
    await rejects((b) => b.tables.settings.push({ ...row(b.tables.settings, 0) }), /settings.*повтор/);
  });

  it('вид операции без нужного счёта и перевод на тот же счёт', async () => {
    const expense = (b: Backup) => b.tables.transactions.find((t) => t.type === 'expense' && !t.deletedAt)!;
    const transfer = (b: Backup) => b.tables.transactions.find((t) => t.type === 'transfer')!;
    await rejects((b) => (expense(b).fromAccountId = null), /fromAccountId/);
    await rejects((b) => (transfer(b).toAccountId = transfer(b).fromAccountId), /тот же счёт/);
    await rejects((b) => (row(b.tables.transactions, 0).type = 'loan' as never), /type/);
  });

  it('текст, где ждут число, и пустая строка вместо названия', async () => {
    await rejects(
      (b) => ((row(b.tables.accounts, 0) as { initialBalance: unknown }).initialBalance = '100'),
      /initialBalance/,
    );
    await rejects((b) => (row(b.tables.accounts, 0).name = ''), /name/);
  });

  it('сообщение называет таблицу и номер строки', async () => {
    const b = await good();
    row(b.tables.transactions, 2).amount = 0.5;
    expect(() => validateBackup(viaFile(b))).toThrow(/transactions.*строка 3/);
  });
});

describe('validateBackup: допуски', () => {
  it('недостающие необязательные поля берут значения по умолчанию, лишние игнорируются', async () => {
    const { db } = await filledDb();
    const file = viaFile(exportBackup(db, NOW)) as {
      tables: { accounts: Record<string, unknown>[]; transactions: Record<string, unknown>[] };
    };
    delete row(file.tables.accounts, 0).currency;
    delete row(file.tables.accounts, 0).archived;
    delete row(file.tables.accounts, 0).includeInTotal;
    delete row(file.tables.transactions, 0).note;
    row(file.tables.transactions, 0).выдуманноеПоле = 'x';

    const backup = validateBackup(file);
    expect(row(backup.tables.accounts, 0)).toMatchObject({ currency: 'RUB', archived: false, includeInTotal: true });
    expect(row(backup.tables.transactions, 0).note).toBeNull();
    expect(row(backup.tables.transactions, 0)).not.toHaveProperty('выдуманноеПоле');
  });

  it('пустая база выгружается и восстанавливается', () => {
    const empty = createTestDb();
    const backup = validateBackup(viaFile(exportBackup(empty, NOW)));
    const target = createTestDb();
    restoreBackup(target, backup);
    expect(dump(target).transactions).toEqual([]);
  });

  it('предельная сумма 999 999 999,99 ₽ проходит', async () => {
    const { db } = await filledDb();
    const b = viaFile(exportBackup(db, NOW)) as Backup;
    row(b.tables.transactions, 0).amount = 99_999_999_999;
    expect(row(validateBackup(viaFile(b)).tables.transactions).amount).toBe(99_999_999_999);
  });
});

describe('правила импорта в бэкапе', () => {
  it('бэкап без раздела правил (сделан до них) читается и восстанавливается без правил, старые правила стираются', async () => {
    const { db } = await filledDb();
    const file = viaFile(exportBackup(db, NOW)) as { tables: Record<string, unknown> };
    delete file.tables.rules;

    const { db: target } = await filledDb();
    restoreBackup(target, validateBackup(file));
    expect(target.select().from(rules).all()).toEqual([]);
  });

  it('правило с категорией, которой нет в файле, отклоняется; rules не массивом — тоже', async () => {
    const { db } = await filledDb();
    const bad = viaFile(exportBackup(db, NOW)) as Backup;
    row(bad.tables.rules).categoryId = 'нет такой';
    expect(() => validateBackup(viaFile(bad))).toThrow(/rules.*категори/);
    expect(() => validateBackup({ ...bad, tables: { ...bad.tables, rules: {} } })).toThrow(/rules/);
  });
});
