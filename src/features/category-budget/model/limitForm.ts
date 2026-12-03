import { formatPlainRubles, type Kopecks, MAX_TRANSACTION_AMOUNT, parseMoney } from '@/shared/lib/money';

export type LimitCheck = { ok: true; value: Kopecks | null } | { ok: false; error: string };

/** Лимит из текста поля: пусто — без лимита (null); иначе больше нуля и не больше предела суммы операции. */
export function checkLimit(text: string): LimitCheck {
  if (text.trim() === '') return { ok: true, value: null };
  const parsed = parseMoney(text);
  if (parsed === null) return { ok: false, error: 'Введите сумму, например 18 000' };
  if (parsed <= 0) return { ok: false, error: 'Лимит должен быть больше нуля' };
  if (parsed > MAX_TRANSACTION_AMOUNT) return { ok: false, error: 'Слишком большая сумма' };
  return { ok: true, value: parsed };
}

/** Лимит в текст поля («18000», «1240,50»); null — пустое поле. */
export function limitText(value: Kopecks | null): string {
  return value === null ? '' : formatPlainRubles(value);
}
