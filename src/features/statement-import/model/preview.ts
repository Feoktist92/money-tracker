import { classifyRow, type ImportRule, type ParsedRow } from '@/shared/lib/bankStatement';
import type { Kopecks } from '@/shared/lib/money';

export interface CategoryOption {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  icon: string;
  color: string;
}

/** Решение по строке: `categoryId` null — категория по умолчанию. */
export interface Choice {
  action: 'import' | 'skip';
  categoryId: string | null;
}

/** Что пользователь изменил в предпросмотре. */
export interface PreviewState {
  /** Решения по отдельным строкам; ключ — номер строки в файле. */
  choices: Readonly<Record<number, Choice>>;
  /** Правила «для всех таких», заданные в этом предпросмотре: новые первыми. Сохраняются вместе с импортом. */
  newRules: readonly ImportRule[];
}

export const EMPTY_STATE: PreviewState = { choices: {}, newRules: [] };

export interface PreviewContext {
  rows: readonly ParsedRow[];
  /** Сохранённые правила, затем правила банка. */
  rules: readonly ImportRule[];
  categories: readonly CategoryOption[];
  /** Номера строк, уже записанных в базу. */
  duplicates: ReadonlySet<number>;
}

/** «Проверьте», «Новые», «Пропускаются», «Уже есть». */
export type Group = 'check' | 'new' | 'skipped' | 'duplicate';

export interface PreviewRow {
  index: number;
  row: ParsedRow;
  group: Group;
  action: 'import' | 'skip';
  categoryId: string | null;
}

export const directionOf = (row: ParsedRow): CategoryOption['kind'] => (row.amount < 0 ? 'expense' : 'income');

const kinds = (categories: readonly CategoryOption[]) => {
  const byId = new Map(categories.map((c) => [c.id, c.kind]));
  return (id: string) => byId.get(id);
};

export function previewRows(context: PreviewContext, state: PreviewState): PreviewRow[] {
  const kindOf = kinds(context.categories);
  const rules = [...state.newRules, ...context.rules];
  return context.rows.map((row, index) => {
    const choice = state.choices[index];
    const decision = choice ?? classifyRow(row, rules, kindOf);
    const wanted = decision.action === 'import' ? decision.categoryId : null;
    const categoryId = wanted !== null && kindOf(wanted) === directionOf(row) ? wanted : null;
    const known = choice !== undefined || ('ruled' in decision && decision.ruled);
    const group: Group = context.duplicates.has(index)
      ? 'duplicate'
      : decision.action === 'skip'
        ? 'skipped'
        : known
          ? 'new'
          : 'check';
    return { index, row, group, action: decision.action, categoryId };
  });
}

export const choose = (state: PreviewState, index: number, choice: Choice): PreviewState => ({
  ...state,
  choices: { ...state.choices, [index]: choice },
});

/** Короче этого начало назначения слишком общее для правила. */
const MIN_HEAD = 10;

/**
 * По чему узнавать «такие же» строки: магазин (без номера точки в конце), иначе получатель или отправитель перевода,
 * иначе начало назначения до первой цифры. null — надёжного признака нет.
 */
export function similarPattern(row: ParsedRow): Pick<ImportRule, 'matchField' | 'pattern'> | null {
  if (row.merchant) {
    const words = row.merchant.split(/\s+/);
    while (words.length > 1 && /\d/.test(words[words.length - 1] ?? '')) words.pop();
    return { matchField: 'merchant', pattern: words.join(' ') };
  }
  const party = /(Получатель|Отправитель):\s*([^.]+?\s[А-ЯЁ]\.)/.exec(row.text);
  if (party) return { matchField: 'description', pattern: `${party[1]}: ${party[2]}` };
  const head = (row.text.split(/\d/)[0] ?? '').replace(/[\s.,:;№()-]+$/, '').trim();
  return head.length >= MIN_HEAD ? { matchField: 'description', pattern: head } : null;
}

/** Правило «для всех таких» из решения по строке. «Импортировать без категории» запоминать незачем. */
export function similarRule(row: ParsedRow, choice: Choice): ImportRule | null {
  if (choice.action === 'import' && choice.categoryId === null) return null;
  const pattern = similarPattern(row);
  if (!pattern) return null;
  return choice.action === 'skip'
    ? { ...pattern, action: 'skip', categoryId: null }
    : { ...pattern, action: 'categorize', categoryId: choice.categoryId };
}

/** Номера строк (кроме уже записанных), к которым правило применится. */
export function matchingRows(context: PreviewContext, rule: ImportRule): number[] {
  const kindOf = kinds(context.categories);
  return context.rows.flatMap((row, index) =>
    !context.duplicates.has(index) && classifyRow(row, [rule], kindOf).ruled ? [index] : [],
  );
}

const ruleKey = (r: ImportRule) => `${r.matchField}:${r.pattern.toLowerCase().replace(/ё/g, 'е')}`;

/** Добавляет правило первым и снимает прежний ручной выбор со строк, которые оно охватывает. */
export function applyToSimilar(context: PreviewContext, state: PreviewState, rule: ImportRule): PreviewState {
  const matched = new Set(matchingRows(context, rule));
  return {
    choices: Object.fromEntries(Object.entries(state.choices).filter(([index]) => !matched.has(Number(index)))),
    newRules: [rule, ...state.newRules.filter((r) => ruleKey(r) !== ruleKey(rule))],
  };
}

const willImport = (r: PreviewRow) => r.group !== 'duplicate' && r.action === 'import';

export interface Summary {
  added: number;
  /** Сумма добавляемых расходов по модулю. */
  expense: Kopecks;
  income: Kopecks;
  skipped: number;
  duplicates: number;
}

export function summarize(rows: readonly PreviewRow[]): Summary {
  const total: Summary = { added: 0, expense: 0, income: 0, skipped: 0, duplicates: 0 };
  for (const r of rows) {
    if (r.group === 'duplicate') total.duplicates++;
    else if (r.group === 'skipped') total.skipped++;
    if (!willImport(r)) continue;
    total.added++;
    if (r.row.amount < 0) total.expense -= r.row.amount;
    else total.income += r.row.amount;
  }
  return total;
}

export interface SelectedRow {
  index: number;
  categoryId: string | null;
}

/** Что записывать. */
export const selection = (rows: readonly PreviewRow[]): SelectedRow[] =>
  rows.filter(willImport).map(({ index, categoryId }) => ({ index, categoryId }));
