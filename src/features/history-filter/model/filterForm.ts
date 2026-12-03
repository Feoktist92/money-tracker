import type { HistoryFilter } from '@/entities/transaction';
import { type Kopecks, MAX_TRANSACTION_AMOUNT, parseMoney } from '@/shared/lib/money';

/** Что лежит в полях формы фильтров; границы суммы — строками, как их ввёл пользователь. */
export interface FilterDraft {
  type: HistoryFilter['type'];
  allTime: boolean;
  accountIds: string[];
  categoryIds: string[];
  tagIds: string[];
  amountMin: string;
  amountMax: string;
}

export interface FilterErrors {
  amountMin?: string;
  amountMax?: string;
}

export type FilterValidation = { ok: true; value: HistoryFilter } | { ok: false; errors: FilterErrors };

/** 124050 → «1240,5»: так сумму набирают и так её понимает `parseMoney`. */
function amountField(amount: Kopecks | null): string {
  if (amount === null) return '';
  const kopecks = amount % 100;
  return `${Math.floor(amount / 100)}${kopecks === 0 ? '' : `,${String(kopecks).padStart(2, '0')}`}`;
}

export function draftFromFilter(filter: HistoryFilter): FilterDraft {
  return {
    type: filter.type,
    allTime: filter.allTime,
    accountIds: [...filter.accountIds],
    categoryIds: [...filter.categoryIds],
    tagIds: [...filter.tagIds],
    amountMin: amountField(filter.amountMin),
    amountMax: amountField(filter.amountMax),
  };
}

/** Граница суммы: пусто — без границы; иначе число от нуля до предела суммы операции. */
function parseBound(text: string): { value: Kopecks | null } | { error: string } {
  if (text.trim() === '') return { value: null };
  const parsed = parseMoney(text);
  if (parsed === null) return { error: 'Введите сумму, например 1 240' };
  if (parsed < 0) return { error: 'Сумма не может быть отрицательной' };
  if (parsed > MAX_TRANSACTION_AMOUNT) return { error: 'Слишком большая сумма' };
  return { value: parsed };
}

/** Проверка формы: границы суммы «от» и «до» — числа, «от» не больше «до». */
export function validateFilterDraft(draft: FilterDraft): FilterValidation {
  const errors: FilterErrors = {};
  const min = parseBound(draft.amountMin);
  const max = parseBound(draft.amountMax);
  if ('error' in min) errors.amountMin = min.error;
  if ('error' in max) errors.amountMax = max.error;
  if ('value' in min && 'value' in max && min.value !== null && max.value !== null && min.value > max.value) {
    errors.amountMax = 'Не меньше, чем «от»';
  }
  if (errors.amountMin || errors.amountMax || !('value' in min) || !('value' in max)) return { ok: false, errors };
  return {
    ok: true,
    value: {
      type: draft.type,
      allTime: draft.allTime,
      accountIds: draft.accountIds,
      categoryIds: draft.categoryIds,
      tagIds: draft.tagIds,
      amountMin: min.value,
      amountMax: max.value,
    },
  };
}
