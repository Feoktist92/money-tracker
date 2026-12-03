import type { HistoryRow } from '@/entities/transaction';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { dayLabel, type DateKey } from '@/shared/lib/period';

/** Как показать сумму: расход «−1 240 ₽», доход «+50 000 ₽», перевод без знака. */
export type AmountTone = 'expense' | 'income' | 'transfer';

export interface RowView {
  /** Главная строка: название категории; у перевода — «Перевод». */
  title: string;
  /** Вторая строка: «Основная · комментарий · #тег #тег»; у перевода «Основная → Накопления». Пустая часть пропускается. */
  subtitle: string;
  amountText: string;
  tone: AmountTone;
  /** Для TalkBack: «Продукты, Основная, расход 1 240 рублей, 30 октября, комментарий: …, теги: еда, дом». */
  label: string;
}

const MINUS = '−';
const NBSP = '\u00A0';

const rubles = (kopecks: Kopecks) => formatMoney(kopecks, { kopecks: 'auto' });

/** Склонение для озвучивания суммы: «1 240 рублей» читается так же, как в подписи плитки (без копеек не округляем). */
function spoken(kopecks: Kopecks): string {
  return `${formatMoney(kopecks, { kopecks: 'auto', currency: false }).replaceAll(NBSP, ' ')} ${rublesWord(kopecks)}`;
}

function rublesWord(kopecks: Kopecks): string {
  if (kopecks % 100 !== 0) return 'рубля';
  const n = Math.abs(kopecks / 100);
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return 'рублей';
  if (mod10 === 1) return 'рубль';
  if (mod10 >= 2 && mod10 <= 4) return 'рубля';
  return 'рублей';
}

/** Название и подпись строки истории. today нужен только для озвучивания даты. */
export function rowView(row: HistoryRow, today: DateKey): RowView {
  const note = row.note?.trim() || '';
  let title: string;
  let accountPart: string;
  let tone: AmountTone;
  let amountText: string;
  let kind: string;

  if (row.type === 'transfer') {
    title = 'Перевод';
    accountPart = `${row.fromAccount?.name ?? '?'} → ${row.toAccount?.name ?? '?'}`;
    tone = 'transfer';
    amountText = rubles(row.amount);
    kind = 'перевод';
  } else if (row.type === 'income') {
    title = row.category?.name ?? 'Доход';
    accountPart = row.toAccount?.name ?? '';
    tone = 'income';
    amountText = `+${rubles(row.amount)}`;
    kind = 'доход';
  } else {
    title = row.category?.name ?? 'Расход';
    accountPart = row.fromAccount?.name ?? '';
    tone = 'expense';
    amountText = `${MINUS}${rubles(row.amount)}`;
    kind = 'расход';
  }

  const tagNames = row.tags.map((tag) => tag.name);
  const subtitle = [accountPart, note, tagNames.map((name) => `#${name}`).join(' ')].filter(Boolean).join(' · ');
  const label = [
    title,
    accountPart,
    `${kind} ${spoken(row.amount)}`,
    dayLabel(row.date, today),
    note && `комментарий: ${note}`,
    tagNames.length > 0 && `теги: ${tagNames.join(', ')}`,
  ]
    .filter(Boolean)
    .join(', ');
  return { title, subtitle, amountText, tone, label };
}

/** Итог дня в заголовке секции: «+4 000 ₽», «−300 ₽»; null — итога нет (только переводы). */
export function dayTotalText(total: Kopecks | null): string | null {
  if (total === null) return null;
  return formatMoney(total, { kopecks: 'auto', sign: 'always' });
}
