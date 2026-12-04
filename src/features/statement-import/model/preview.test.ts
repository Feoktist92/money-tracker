import type { ImportRule, ParsedRow } from '@/shared/lib/bankStatement';

import {
  applyToSimilar,
  choose,
  EMPTY_STATE,
  matchingRows,
  type PreviewContext,
  previewRows,
  selection,
  similarPattern,
  similarRule,
  summarize,
} from './preview';

/** Все названия и суммы выдуманы. */
const row = (amount: number, text: string, merchant: string | null = null): ParsedRow => ({
  date: '2026-11-05',
  time: '12:00:00',
  amount,
  text,
  merchant,
  externalId: null,
  balanceAfter: null,
});

const ROWS: ParsedRow[] = [
  /* 0 */ row(-10_000, 'Оплата товаров по карте 0000', 'MAGAZIN 17'),
  /* 1 */ row(-20_000, 'Оплата товаров по карте 0000', 'MAGAZIN 24'),
  /* 2 */ row(-30_000, 'Перевод собственных средств'),
  /* 3 */ row(-40_000, 'Перевод B1 через СБП. Получатель: Иван Петрович С. Без НДС.'),
  /* 4 */ row(500_000, 'Для зачисления на счет. Выплата заработной платы'),
  /* 5 */ row(7_000, 'Возврат оплаты товаров', 'MAGAZIN 17'),
];

const RULES: ImportRule[] = [
  { pattern: 'перевод собственных средств', matchField: 'description', action: 'skip', categoryId: null },
  { pattern: 'оплата товаров', matchField: 'description', action: 'categorize', categoryId: null },
  { pattern: 'для зачисления на счет', matchField: 'description', action: 'categorize', categoryId: null },
];

const context = (over: Partial<PreviewContext> = {}): PreviewContext => ({
  rows: ROWS,
  rules: RULES,
  categories: [
    { id: 'food', name: 'Продукты', kind: 'expense', icon: 'shopping-basket', color: 'violet' },
    { id: 'salary', name: 'Зарплата', kind: 'income', icon: 'laptop', color: 'violet' },
  ],
  duplicates: new Set(),
  ...over,
});

const groups = (c: PreviewContext, s = EMPTY_STATE) => previewRows(c, s).map((r) => r.group);

describe('previewRows: группы', () => {
  it('по правилу — «новые», без правила — «проверьте», пропуск — «пропускаются»', () => {
    expect(groups(context())).toEqual(['new', 'new', 'skipped', 'check', 'new', 'check']);
  });

  it('уже записанные в базу — «уже есть», что бы ни говорили правила и выбор', () => {
    const c = context({ duplicates: new Set([0, 2]) });
    const state = choose(EMPTY_STATE, 0, { action: 'import', categoryId: 'food' });
    expect(groups(c, state)).toEqual(['duplicate', 'new', 'duplicate', 'check', 'new', 'check']);
  });

  it('ручной выбор важнее правил: пропустить, вернуть пропущенную, назначить категорию непонятной', () => {
    let state = choose(EMPTY_STATE, 0, { action: 'skip', categoryId: null });
    state = choose(state, 2, { action: 'import', categoryId: 'food' });
    state = choose(state, 3, { action: 'import', categoryId: null });
    const rows = previewRows(context(), state);
    expect(rows.map((r) => r.group)).toEqual(['skipped', 'new', 'new', 'new', 'new', 'check']);
    expect(rows[2]).toMatchObject({ action: 'import', categoryId: 'food' });
    expect(rows[0]).toMatchObject({ action: 'skip', categoryId: null });
  });

  it('выбранная категория, которой уже нет или она не того вида, не подставляется', () => {
    let state = choose(EMPTY_STATE, 0, { action: 'import', categoryId: 'salary' });
    state = choose(state, 1, { action: 'import', categoryId: 'gone' });
    const rows = previewRows(context(), state);
    expect([rows[0]?.categoryId, rows[1]?.categoryId]).toEqual([null, null]);
  });
});

describe('similarPattern: что считать «такими же»', () => {
  it('магазин без номера точки в конце', () => {
    expect(similarPattern(ROWS[0]!)).toEqual({ matchField: 'merchant', pattern: 'MAGAZIN' });
    expect(similarPattern(row(-1, 'x', 'LAVKA 24 CHASA 0017 N5'))).toEqual({
      matchField: 'merchant',
      pattern: 'LAVKA 24 CHASA',
    });
    // название из одних цифр не выбрасывается целиком
    expect(similarPattern(row(-1, 'x', '777'))).toEqual({ matchField: 'merchant', pattern: '777' });
  });

  it('без магазина: получатель или отправитель', () => {
    expect(similarPattern(ROWS[3]!)).toEqual({ matchField: 'description', pattern: 'Получатель: Иван Петрович С.' });
    expect(similarPattern(row(1, 'Через СБП. Отправитель: Анна Ивановна К. Без НДС.'))).toEqual({
      matchField: 'description',
      pattern: 'Отправитель: Анна Ивановна К.',
    });
  });

  it('иначе начало назначения до первой цифры; слишком короткое не годится', () => {
    expect(similarPattern(row(1, 'Взнос наличных денежных средств по карте 0000 сумма 5.00'))).toEqual({
      matchField: 'description',
      pattern: 'Взнос наличных денежных средств по карте',
    });
    expect(similarPattern(row(1, 'Перевод B1234'))).toBeNull();
  });
});

describe('«Для всех таких»', () => {
  const toFood = () => similarRule(ROWS[0]!, { action: 'import', categoryId: 'food' })!;

  it('правило из выбора: категория или пропуск; без категории запоминать нечего', () => {
    expect(toFood()).toEqual({ matchField: 'merchant', pattern: 'MAGAZIN', action: 'categorize', categoryId: 'food' });
    expect(similarRule(ROWS[0]!, { action: 'skip', categoryId: 'food' })).toMatchObject({
      action: 'skip',
      categoryId: null,
    });
    expect(similarRule(ROWS[0]!, { action: 'import', categoryId: null })).toBeNull();
  });

  it('расходная категория не достаётся возврату от того же магазина; пропуск касается обоих', () => {
    expect(matchingRows(context(), toFood())).toEqual([0, 1]);
    expect(matchingRows(context(), similarRule(ROWS[0]!, { action: 'skip', categoryId: null })!)).toEqual([0, 1, 5]);
    expect(matchingRows(context({ duplicates: new Set([1]) }), toFood())).toEqual([0]);
  });

  it('правило применяется ко всем таким строкам и снимает прежний ручной выбор на них; чужой выбор остаётся', () => {
    let state = choose(EMPTY_STATE, 1, { action: 'skip', categoryId: null });
    state = choose(state, 3, { action: 'skip', categoryId: null });
    state = applyToSimilar(context(), state, toFood());
    const rows = previewRows(context(), state);
    expect(rows.slice(0, 2).map((r) => [r.group, r.categoryId])).toEqual([
      ['new', 'food'],
      ['new', 'food'],
    ]);
    expect(rows[3]?.group).toBe('skipped');
    expect(Object.keys(state.choices)).toEqual(['3']);
  });

  it('новое правило первым; тот же шаблон по тому же полю заменяет прежнее', () => {
    const salary = similarRule(ROWS[4]!, { action: 'import', categoryId: 'salary' })!;
    let state = applyToSimilar(context(), EMPTY_STATE, toFood());
    state = applyToSimilar(context(), state, salary);
    state = applyToSimilar(context(), state, { ...toFood(), pattern: 'magazin', action: 'skip', categoryId: null });
    expect(state.newRules.map((r) => [r.pattern, r.action])).toEqual([
      ['magazin', 'skip'],
      [salary.pattern, 'categorize'],
    ]);
    expect(groups(context(), state).slice(0, 2)).toEqual(['skipped', 'skipped']);
  });
});

describe('итог и выбранное к записи', () => {
  it('считает добавляемые расходы и доходы, пропуски и дубли', () => {
    const c = context({ duplicates: new Set([1]) });
    expect(summarize(previewRows(c, EMPTY_STATE))).toEqual({
      added: 4,
      expense: 50_000,
      income: 507_000,
      skipped: 1,
      duplicates: 1,
    });
  });

  it('к записи идут только импортируемые не-дубли, с номером строки и категорией', () => {
    const c = context({ duplicates: new Set([1]) });
    const state = choose(EMPTY_STATE, 0, { action: 'import', categoryId: 'food' });
    expect(selection(previewRows(c, state))).toEqual([
      { index: 0, categoryId: 'food' },
      { index: 3, categoryId: null },
      { index: 4, categoryId: null },
      { index: 5, categoryId: null },
    ]);
  });
});
