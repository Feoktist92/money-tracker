import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { EXPORT_HEADER, transactionsToCsv } from './exportCsv';
import { ALL_TIME } from './historyFilter';
import { listTransactions } from './history';

/** Разбор своего же вывода: BOM долой, строки по CRLF, ячейки по «;» (кавычек в этих данных нет). */
const table = (csv: string): string[][] =>
  csv
    .replace(/^\uFEFF/, '')
    .split('\r\n')
    .filter((l) => l !== '')
    .map((l) => l.split(';'));

async function sample() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const main = ids.account['Основная'] as string;
  const savings = ids.account['Накопления'] as string;
  insertTestTransaction(db, {
    type: 'expense',
    amount: 123_456,
    fromAccountId: main,
    categoryId: ids.category['Продукты'] as string,
    date: '2026-12-03',
    note: 'Пятёрочка',
  });
  insertTestTransaction(db, {
    type: 'income',
    amount: 5_000_000,
    toAccountId: main,
    categoryId: ids.category['Зарплата'] as string,
    date: '2026-12-01',
  });
  insertTestTransaction(db, {
    type: 'transfer',
    amount: 100_000,
    toAmount: 99_050,
    fromAccountId: main,
    toAccountId: savings,
    date: '2026-12-02',
  });
  insertTestTransaction(db, {
    type: 'expense',
    amount: 500,
    fromAccountId: main,
    categoryId: ids.category['Кафе'] as string,
    date: '2026-12-04',
    deletedAt: 1,
  });
  return { db, rows: await listTransactions(db, ALL_TIME) };
}

describe('transactionsToCsv', () => {
  it('BOM, заголовок и операции от старых к новым; удалённые не выгружаются', async () => {
    const { rows } = await sample();
    const csv = transactionsToCsv(rows);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const t = table(csv);
    expect(t[0]).toEqual([...EXPORT_HEADER]);
    expect(t.slice(1).map((r) => r[0])).toEqual(['01.12.2026', '02.12.2026', '03.12.2026']);
  });

  it('расход: счёт списания, категория, сумма с запятой и копейками, комментарий', async () => {
    const { rows } = await sample();
    const expense = table(transactionsToCsv(rows)).find((r) => r[1] === 'Расход');
    expect(expense).toEqual(['03.12.2026', 'Расход', '1234,56', 'Основная', '', '', 'Продукты', '', 'Пятёрочка']);
  });

  it('доход: счёт зачисления в колонке «Счёт», сумма без копеек — без запятой', async () => {
    const { rows } = await sample();
    const income = table(transactionsToCsv(rows)).find((r) => r[1] === 'Доход');
    expect(income).toEqual(['01.12.2026', 'Доход', '50000', 'Основная', '', '', 'Зарплата', '', '']);
  });

  it('перевод: откуда, куда и сумма зачисления, если она отличается', async () => {
    const { rows } = await sample();
    const transfer = table(transactionsToCsv(rows)).find((r) => r[1] === 'Перевод');
    expect(transfer).toEqual(['02.12.2026', 'Перевод', '1000', 'Основная', 'Накопления', '990,50', '', '', '']);
  });

  it('теги через пробел с «#»; текст, похожий на формулу, получает апостроф; «;» и кавычки экранируются', () => {
    const csv = transactionsToCsv([
      {
        id: '1',
        type: 'expense',
        amount: 100,
        toAmount: null,
        date: '2026-12-03',
        note: '=1+1; "срочно"',
        fromAccount: { id: 'a', name: '+Карта', icon: 'x', color: 'x' },
        toAccount: null,
        category: { id: 'c', name: 'Еда', icon: 'x', color: 'x' },
        tags: [
          { id: 't1', name: 'еда' },
          { id: 't2', name: 'дом' },
        ],
      },
    ]);
    expect(csv).toContain("'+Карта");
    expect(csv).toContain('#еда #дом');
    expect(csv).toContain('"\'=1+1; ""срочно"""');
  });

  it('пустой список — только заголовок', () => {
    expect(table(transactionsToCsv([]))).toEqual([[...EXPORT_HEADER]]);
  });

  it('предельная сумма выводится целиком', () => {
    const csv = transactionsToCsv([
      {
        id: '1',
        type: 'income',
        amount: 99_999_999_999,
        toAmount: null,
        date: '2026-12-03',
        note: null,
        fromAccount: null,
        toAccount: { id: 'a', name: 'Основная', icon: 'x', color: 'x' },
        category: null,
        tags: [],
      },
    ]);
    expect(table(csv)[1]?.[2]).toBe('999999999,99');
  });
});
