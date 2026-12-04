import { classifyRow, importHashes, type ImportRule, type ParsedRow } from './rules';

const row = (patch: Partial<ParsedRow> = {}): ParsedRow => ({
  date: '2026-12-03',
  time: '10:00:00',
  amount: -20_000,
  text: 'Оплата товаров по карте 0000 сумма 200.00 в PELIKAN Tolyatti RU',
  merchant: 'PELIKAN',
  externalId: null,
  balanceAfter: null,
  ...patch,
});

describe('importHashes', () => {
  it('с номером документа банка: источник, номер и сумма', () => {
    expect(importHashes([row({ externalId: '15705658920' })], 'ozon', 'acc')).toEqual(['ozon:15705658920:-20000:1']);
  });

  it('номер документа не зависит от счёта: повторный импорт в тот же файл найдёт дубль', () => {
    const r = [row({ externalId: '1' })];
    expect(importHashes(r, 'ozon', 'a')).toEqual(importHashes(r, 'ozon', 'b'));
  });

  it('без номера: счёт, дата, время, сумма и текст без регистра и лишних пробелов', () => {
    const [a] = importHashes([row({ text: '  Кофе   У Дома ' })], 'csv', 'acc');
    expect(a).toBe('csv:acc:2026-12-03:10:00:00:-20000:кофе у дома:1');
  });

  it('две одинаковые покупки в один момент — две разные операции', () => {
    const twice = importHashes([row(), row()], 'csv', 'acc');
    expect(new Set(twice).size).toBe(2);
    expect(twice[0]?.endsWith(':1')).toBe(true);
    expect(twice[1]?.endsWith(':2')).toBe(true);
  });

  it('повторный разбор того же файла даёт те же хэши', () => {
    const file = [row(), row(), row({ amount: -100 })];
    expect(importHashes(file, 'csv', 'acc')).toEqual(importHashes(file, 'csv', 'acc'));
  });

  it('разные счёт, дата, время, сумма или текст — разные хэши', () => {
    const base = importHashes([row()], 'csv', 'acc')[0];
    const others = [
      importHashes([row()], 'csv', 'другой')[0],
      importHashes([row({ date: '2026-12-04' })], 'csv', 'acc')[0],
      importHashes([row({ time: null })], 'csv', 'acc')[0],
      importHashes([row({ amount: 20_000 })], 'csv', 'acc')[0],
      importHashes([row({ text: 'другое' })], 'csv', 'acc')[0],
    ];
    expect(others).not.toContain(base);
  });
});

describe('classifyRow', () => {
  const kinds = new Map([
    ['food', 'expense'],
    ['cafe', 'expense'],
    ['salary', 'income'],
  ] as const);
  const kindOf = (id: string) => kinds.get(id as 'food');
  const rule = (patch: Partial<ImportRule>): ImportRule => ({
    pattern: 'pelikan',
    matchField: 'merchant',
    action: 'categorize',
    categoryId: 'food',
    ...patch,
  });

  it('без правил строка импортируется без категории и помечена «без правила»', () => {
    expect(classifyRow(row(), [], kindOf)).toEqual({ action: 'import', categoryId: null, ruled: false });
  });

  it('правило по магазину без учёта регистра назначает категорию', () => {
    expect(classifyRow(row(), [rule({})], kindOf)).toEqual({ action: 'import', categoryId: 'food', ruled: true });
  });

  it('«ё» и «е» не различаются, лишние пробелы не мешают', () => {
    const r = row({ text: 'Перевод  собственных   средств. Без НДС.', merchant: null });
    const rules = [
      rule({ pattern: 'ПЕРЕВОД СОБСТВЕННЫХ СРЕДСТВ', matchField: 'description', action: 'skip', categoryId: null }),
    ];
    expect(classifyRow(r, rules, kindOf)).toEqual({ action: 'skip', ruled: true });
    expect(classifyRow(row({ merchant: 'Пятёрочка' }), [rule({ pattern: 'пятерочка' })], kindOf)).toMatchObject({
      categoryId: 'food',
    });
  });

  it('действует первое подошедшее правило по порядку', () => {
    const rules = [rule({ categoryId: 'cafe' }), rule({ categoryId: 'food' })];
    expect(classifyRow(row(), rules, kindOf)).toMatchObject({ categoryId: 'cafe' });
  });

  it('категория расхода не назначается поступлению: ищем следующее правило', () => {
    const refund = row({ amount: 20_000 });
    const rules = [rule({ categoryId: 'food' }), rule({ categoryId: 'salary' })];
    expect(classifyRow(refund, rules, kindOf)).toMatchObject({ categoryId: 'salary', ruled: true });
    expect(classifyRow(refund, [rule({ categoryId: 'food' })], kindOf)).toEqual({
      action: 'import',
      categoryId: null,
      ruled: false,
    });
  });

  it('правило на удалённую категорию не действует', () => {
    expect(classifyRow(row(), [rule({ categoryId: 'нет такой' })], kindOf)).toMatchObject({ ruled: false });
  });

  it('правило «импортировать» без категории помечает строку как понятую', () => {
    const rules = [rule({ pattern: 'оплата товаров', matchField: 'description', categoryId: null })];
    expect(classifyRow(row(), rules, kindOf)).toEqual({ action: 'import', categoryId: null, ruled: true });
  });

  it('пустой шаблон и поле магазина без магазина не совпадают ни с чем', () => {
    expect(classifyRow(row(), [rule({ pattern: '   ', action: 'skip' })], kindOf)).toMatchObject({ ruled: false });
    expect(classifyRow(row({ merchant: null }), [rule({ action: 'skip' })], kindOf)).toMatchObject({ ruled: false });
  });
});
