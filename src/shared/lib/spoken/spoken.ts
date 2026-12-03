import { formatMoney, type Kopecks } from '../money';
import { pluralRu } from '../plural';

const NBSP = '\u00A0';

/**
 * Сумма словами для озвучивания: «1 240 рублей», «1 рубль», «2 рубля»; с копейками — «рубля» («1 240,50 рубля»).
 * Знак отбрасывается: направление («больше», «перерасход») говорит фраза вокруг.
 */
export function formatRublesSpoken(v: Kopecks): string {
  const abs = Math.abs(v);
  const words = abs % 100 !== 0 ? 'рубля' : pluralRu(abs / 100, ['рубль', 'рубля', 'рублей']);
  return `${formatMoney(abs, { kopecks: 'auto', currency: false }).replaceAll(NBSP, ' ')} ${words}`;
}
