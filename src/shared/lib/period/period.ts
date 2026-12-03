/** Локальный календарный день 'YYYY-MM-DD'. */
export type DateKey = string;
/** Период 'YYYY-MM' — начинается в monthStartDay этого месяца и длится до monthStartDay следующего. */
export type PeriodKey = string;

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
const MONTHS_PREPOSITIONAL = [
  'январе',
  'феврале',
  'марте',
  'апреле',
  'мае',
  'июне',
  'июле',
  'августе',
  'сентябре',
  'октябре',
  'ноябре',
  'декабре',
];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const pad2 = (n: number) => String(n).padStart(2, '0');

function parseDate(date: DateKey): { y: number; m: number; d: number } {
  const match = DATE_RE.exec(date);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
      return { y, m, d };
    }
  }
  throw new RangeError(`Некорректная дата: ${date}`);
}

function parsePeriod(p: PeriodKey): { y: number; m: number } {
  const match = PERIOD_RE.exec(p);
  if (!match) throw new RangeError(`Некорректный период: ${p}`);
  return { y: Number(match[1]), m: Number(match[2]) };
}

function assertStartDay(startDay: number): void {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 28) {
    throw new RangeError(`Начало месяца должно быть от 1 до 28: ${startDay}`);
  }
}

function toUtcMs(date: DateKey): number {
  const { y, m, d } = parseDate(date);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): DateKey {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Строка вида «2026-10» с месяцем 01–12. */
export function isPeriodKey(value: string): boolean {
  return PERIOD_RE.test(value);
}

export function isDateKey(value: string): boolean {
  try {
    parseDate(value);
    return true;
  } catch {
    return false;
  }
}

/** Локальная (не UTC) дата устройства. */
export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(date: DateKey, days: number): DateKey {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

export function shiftPeriod(p: PeriodKey, delta: number): PeriodKey {
  const { y, m } = parsePeriod(p);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad2((index % 12) + 1)}`;
}

export function periodOf(date: DateKey, startDay: number): PeriodKey {
  assertStartDay(startDay);
  const { y, m, d } = parseDate(date);
  const sameMonth = `${y}-${pad2(m)}`;
  return d >= startDay ? sameMonth : shiftPeriod(sameMonth, -1);
}

export function periodRange(p: PeriodKey, startDay: number): { start: DateKey; endExclusive: DateKey } {
  assertStartDay(startDay);
  parsePeriod(p);
  return { start: `${p}-${pad2(startDay)}`, endExclusive: `${shiftPeriod(p, 1)}-${pad2(startDay)}` };
}

export function comparePeriods(a: PeriodKey, b: PeriodKey): number {
  parsePeriod(a);
  parsePeriod(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Все периоды от from до to включительно; [] если from позже to. */
export function periodsBetween(from: PeriodKey, to: PeriodKey): PeriodKey[] {
  const result: PeriodKey[] = [];
  for (let p = from; comparePeriods(p, to) <= 0; p = shiftPeriod(p, 1)) result.push(p);
  return result;
}

/** Сколько дней осталось в периоде, включая сегодняшний. */
export function daysLeftInPeriod(today: DateKey, startDay: number): number {
  const { endExclusive } = periodRange(periodOf(today, startDay), startDay);
  return Math.round((toUtcMs(endExclusive) - toUtcMs(today)) / DAY_MS);
}

export function monthNameNominative(p: PeriodKey): string {
  return MONTHS_NOMINATIVE[parsePeriod(p).m - 1]!;
}

/** Короткое название месяца периода с заглавной: «Дек». У периода со стартом не с 1-го — месяц, в котором он начался. */
export function monthShortName(p: PeriodKey): string {
  const short = MONTHS_SHORT[parsePeriod(p).m - 1]!;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** На сколько периодов `to` позже `from` (раньше — отрицательное число). */
export function periodsDiff(from: PeriodKey, to: PeriodKey): number {
  const a = parsePeriod(from);
  const b = parsePeriod(to);
  return (b.y - a.y) * 12 + (b.m - a.m);
}

export function monthNameGenitive(p: PeriodKey): string {
  return MONTHS_GENITIVE[parsePeriod(p).m - 1]!;
}

/** «Октябрь» при старте с 1-го (год — только если он не текущий), иначе «10 окт – 9 ноя». */
export function periodTitle(p: PeriodKey, startDay: number, today: DateKey): string {
  const { start, endExclusive } = periodRange(p, startDay);
  if (startDay === 1) {
    const { y } = parsePeriod(p);
    return y === parseDate(today).y ? monthNameNominative(p) : `${monthNameNominative(p)} ${y}`;
  }
  const first = parseDate(start);
  const last = parseDate(addDays(endExclusive, -1));
  return `${first.d} ${MONTHS_SHORT[first.m - 1]} – ${last.d} ${MONTHS_SHORT[last.m - 1]}`;
}

const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/** День недели по григорианскому календарю: 0 — воскресенье. */
function weekday(date: DateKey): number {
  return new Date(toUtcMs(date)).getUTCDay();
}

/**
 * Подпись дня для заголовка истории: «Сегодня, 30 октября», «Вчера, 29 октября», «28 октября, ср»; год добавляется,
 * только если день не из текущего года («5 марта 2025, ср»).
 */
export function dayLabel(date: DateKey, today: DateKey): string {
  const { y, m, d } = parseDate(date);
  const base = `${d} ${MONTHS_GENITIVE[m - 1]}`;
  if (date === today) return `Сегодня, ${base}`;
  if (date === addDays(today, -1)) return `Вчера, ${base}`;
  const withYear = y === parseDate(today).y ? base : `${base} ${y}`;
  return `${withYear}, ${WEEKDAYS_SHORT[weekday(date)]}`;
}

/** Короткая дата для строки правки: «30 окт» (с годом — «30 окт 2025», если год не текущий). */
export function shortDate(date: DateKey, today: DateKey): string {
  const { y, m, d } = parseDate(date);
  const base = `${d} ${MONTHS_SHORT[m - 1]}`;
  return y === parseDate(today).y ? base : `${base} ${y}`;
}

/** Заголовки столбцов календаря: неделя с понедельника. */
export const WEEKDAY_HEADERS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'] as const;

/** «Декабрь 2026» — заголовок календаря (год всегда: выбирать можно и прошлые годы). */
export function monthTitle(p: PeriodKey): string {
  return `${monthNameNominative(p)} ${parsePeriod(p).y}`;
}

/** Календарный месяц, к которому относится день: «2026-10-30» → «2026-10». */
export function monthOf(date: DateKey): PeriodKey {
  const { y, m } = parseDate(date);
  return `${y}-${pad2(m)}`;
}

/** «30 октября 2026» — полная дата для озвучивания дней календаря. */
export function longDate(date: DateKey): string {
  const { y, m, d } = parseDate(date);
  return `${d} ${MONTHS_GENITIVE[m - 1]} ${y}`;
}

/**
 * Месяц сеткой для выбора дня: недели с понедельника по воскресенье, пустые клетки до первого и после последнего дня
 * месяца — null. Каждая неделя ровно из семи клеток.
 */
export function monthGrid(p: PeriodKey): (DateKey | null)[][] {
  const { y, m } = parsePeriod(p);
  const first = `${y}-${pad2(m)}-01`;
  const leading = (weekday(first) + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (DateKey | null)[] = [
    ...Array<null>(leading).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${y}-${pad2(m)}-${pad2(i + 1)}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** Целых дней от a до b (b позже a — положительное). */
function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/**
 * «1–3 ноября» (один день — «1 ноября»); отрезок через границу месяцев — «30 окт – 3 ноя». Конец включительно. Год
 * добавляется, если отрезок не в текущем году (`todayYear`): «1–3 декабря 2025»; отрезок через границу года называет
 * оба года («29 дек 2025 – 3 янв 2026»).
 */
function spanLabel(start: DateKey, endInclusive: DateKey, todayYear: number): string {
  const a = parseDate(start);
  const b = parseDate(endInclusive);
  const year = (y: number) => (y === todayYear ? '' : ` ${y}`);
  if (a.y !== b.y) {
    return `${a.d} ${MONTHS_SHORT[a.m - 1]}${year(a.y)} – ${b.d} ${MONTHS_SHORT[b.m - 1]}${year(b.y)}`;
  }
  if (start === endInclusive) return `${a.d} ${MONTHS_GENITIVE[a.m - 1]}${year(a.y)}`;
  if (a.m === b.m) return `${a.d}–${b.d} ${MONTHS_GENITIVE[a.m - 1]}${year(a.y)}`;
  return `${a.d} ${MONTHS_SHORT[a.m - 1]} – ${b.d} ${MONTHS_SHORT[b.m - 1]}${year(a.y)}`;
}

export interface ComparableRanges {
  /** Выбранный период; у идущего — от начала до сегодня включительно. */
  current: { start: DateKey; endExclusive: DateKey };
  /** Предыдущий период; у идущего — тот же по длине отрезок с его начала (не длиннее самого периода). */
  previous: { start: DateKey; endExclusive: DateKey };
  /** Сравнивается отрезок, а не период целиком (идущий период). */
  partial: boolean;
  /** Что стоит после «чем»: «в ноябре», «в декабре 2025», «10 окт – 9 ноя» или «1–3 ноября». */
  previousLabel: string;
}

/**
 * Что с чем сравнивать в отчёте. Завершённый период — с предыдущим целиком. Идущий — только отрезок с начала до
 * сегодня с таким же отрезком прошлого периода: иначе начало месяца всегда выглядело бы «намного меньше» прошлого.
 * Если отрезок покрыл весь прошлый период (31 марта против 28 февраля), подпись называет его целиком. Будущий период
 * сравнивать нельзя (RangeError).
 */
export function comparableRanges(period: PeriodKey, today: DateKey, startDay: number): ComparableRanges {
  const now = periodOf(today, startDay);
  if (comparePeriods(period, now) > 0) throw new RangeError(`Период ${period} ещё не начался`);
  const full = periodRange(period, startDay);
  const previousPeriod = shiftPeriod(period, -1);
  const previousFull = periodRange(previousPeriod, startDay);

  const wholePrevious = (): string => {
    if (startDay !== 1) return periodTitle(previousPeriod, startDay, today);
    const { y } = parsePeriod(previousPeriod);
    const month = MONTHS_PREPOSITIONAL[parsePeriod(previousPeriod).m - 1]!;
    return y === parseDate(today).y ? `в ${month}` : `в ${month} ${y}`;
  };

  if (period !== now) {
    return { current: full, previous: previousFull, partial: false, previousLabel: wholePrevious() };
  }
  const elapsed = daysBetween(full.start, today) + 1;
  const previousEnd = addDays(previousFull.start, elapsed);
  const clipped = previousEnd >= previousFull.endExclusive;
  const previous = { start: previousFull.start, endExclusive: clipped ? previousFull.endExclusive : previousEnd };
  return {
    current: { start: full.start, endExclusive: addDays(today, 1) },
    previous,
    partial: true,
    previousLabel: clipped
      ? wholePrevious()
      : spanLabel(previous.start, addDays(previous.endExclusive, -1), parseDate(today).y),
  };
}
