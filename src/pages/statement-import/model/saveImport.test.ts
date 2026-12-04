import { eq } from 'drizzle-orm';

import { getAccount } from '@/entities/account';
import { listCategories } from '@/entities/category';
import { listRules } from '@/entities/rule';
import { transactions } from '@/shared/db/schema';
import { createTestDb, seededIds } from '@/shared/db/testing';
import type { ImportRule, ParsedRow } from '@/shared/lib/bankStatement';

import { findDuplicateRows, saveImport } from './saveImport';

const row = (amount: number, externalId: string, text: string, merchant: string | null = null): ParsedRow => ({
  date: '2026-11-05',
  time: '12:00:00',
  amount,
  text,
  merchant,
  externalId,
  balanceAfter: null,
});

const ROWS: ParsedRow[] = [
  row(-10_000, '1', 'Оплата товаров по карте 0000', 'MAGAZIN 17'),
  row(500_000, '2', 'Выплата заработной платы'),
  row(-30_000, '3', 'Перевод собственных средств'),
];

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const accountId = ids.account['Основная'] as string;
  const food = ids.category['Продукты'] as string;
  const all = () => db.select().from(transactions).all();
  return { db, accountId, food, all };
}

const base = { rows: ROWS, newRules: [] as ImportRule[], card: null };

describe('saveImport', () => {
  it('пишет выбранные строки: вид по знаку, сумма по модулю, комментарий — магазин или назначение', async () => {
    const { db, accountId, food, all } = await setup();
    const result = await saveImport(db, {
      ...base,
      accountId,
      selected: [
        { index: 0, categoryId: food },
        { index: 1, categoryId: null },
      ],
    });
    expect(result).toMatchObject({ duplicates: 0, rules: 0 });
    expect(result.addedIds).toHaveLength(2);
    const [shop, pay] = all().sort((a, b) => a.amount - b.amount);
    expect(shop).toMatchObject({
      type: 'expense',
      amount: 10_000,
      fromAccountId: accountId,
      categoryId: food,
      note: 'MAGAZIN 17',
      date: '2026-11-05',
      importHash: 'ozon:1:-10000:1',
    });
    expect(pay).toMatchObject({ type: 'income', toAccountId: accountId, note: 'Выплата заработной платы' });
  });

  it('строкам без категории заводит «Без категории» и «Прочие доходы», только если они нужны', async () => {
    const { db, accountId, food } = await setup();
    await saveImport(db, { ...base, accountId, selected: [{ index: 0, categoryId: food }] });
    expect((await listCategories(db, 'expense')).map((c) => c.name)).not.toContain('Без категории');
    await saveImport(db, {
      ...base,
      accountId,
      selected: [
        { index: 1, categoryId: null },
        { index: 2, categoryId: null },
      ],
    });
    expect((await listCategories(db, 'expense')).map((c) => c.name)).toContain('Без категории');
    expect((await listCategories(db, 'income')).map((c) => c.name)).toContain('Прочие доходы');
  });

  it('повторный импорт той же строки — дубль', async () => {
    const { db, accountId, food, all } = await setup();
    const input = { ...base, accountId, selected: [{ index: 0, categoryId: food }] };
    await saveImport(db, input);
    await expect(saveImport(db, input)).resolves.toMatchObject({ addedIds: [], duplicates: 1 });
    expect(all()).toHaveLength(1);
  });

  it('сохраняет правила так, что заданное последним остаётся первым, и запоминает карту счёта', async () => {
    const { db, accountId, food } = await setup();
    const rules: ImportRule[] = [
      { pattern: 'новое', matchField: 'merchant', action: 'categorize', categoryId: food },
      { pattern: 'старое', matchField: 'description', action: 'skip', categoryId: null },
    ];
    const result = await saveImport(db, { ...base, accountId, selected: [], newRules: rules, card: '1111' });
    expect(result.rules).toBe(2);
    expect(listRules(db).map((r) => r.pattern)).toEqual(['новое', 'старое']);
    expect((await getAccount(db, accountId))?.cardLast4).toBe('1111');
  });

  it('если операции записать не удалось, правила и карта не сохраняются', async () => {
    const { db, accountId, all } = await setup();
    const bad = saveImport(db, {
      ...base,
      accountId,
      selected: [{ index: 0, categoryId: 'нет такой' }],
      newRules: [{ pattern: 'x', matchField: 'merchant', action: 'skip', categoryId: null }],
      card: '1111',
    });
    await expect(bad).rejects.toThrow();
    expect(all()).toHaveLength(0);
    expect(listRules(db)).toEqual([]);
    expect((await getAccount(db, accountId))?.cardLast4).toBeNull();
  });
});

describe('findDuplicateRows', () => {
  it('номера строк файла, уже записанных в базу, — и тех, что потом удалили', async () => {
    const { db, accountId, food } = await setup();
    const { addedIds } = await saveImport(db, { ...base, accountId, selected: [{ index: 0, categoryId: food }] });
    db.update(transactions)
      .set({ deletedAt: Date.now() })
      .where(eq(transactions.id, addedIds[0] as string))
      .run();
    expect([...findDuplicateRows(db, ROWS, accountId)]).toEqual([0]);
  });
});
