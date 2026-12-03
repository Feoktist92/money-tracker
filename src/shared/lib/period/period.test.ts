import {
  addDays,
  comparableRanges,
  comparePeriods,
  dayLabel,
  daysLeftInPeriod,
  isDateKey,
  isPeriodKey,
  longDate,
  monthGrid,
  monthNameGenitive,
  monthNameNominative,
  monthOf,
  monthShortName,
  monthTitle,
  periodOf,
  periodRange,
  periodsDiff,
  periodsBetween,
  periodTitle,
  shiftPeriod,
  shortDate,
  toDateKey,
  WEEKDAY_HEADERS,
} from './period';

describe('periodOf', () => {
  it.each([
    ['2026-10-15', 1, '2026-10'],
    ['2026-10-01', 1, '2026-10'],
    ['2026-10-05', 10, '2026-09'],
    ['2026-10-10', 10, '2026-10'],
    ['2026-01-05', 10, '2025-12'],
    ['2026-03-01', 28, '2026-02'],
    ['2026-02-27', 28, '2026-01'],
  ])('periodOf(%p, %p) → %p', (date, startDay, expected) => {
    expect(periodOf(date, startDay)).toBe(expected);
  });

  it.each([0, 29, 1.5])('startDay %p → RangeError', (startDay) => {
    expect(() => periodOf('2026-10-15', startDay)).toThrow(RangeError);
  });

  it.each(['2026-13-01', '2026-02-30', '2026-1-5', ''])('дата %p → RangeError', (date) => {
    expect(() => periodOf(date, 1)).toThrow(RangeError);
  });
});

describe('periodRange', () => {
  it('декабрь переходит в январь следующего года', () => {
    expect(periodRange('2026-12', 1)).toEqual({ start: '2026-12-01', endExclusive: '2027-01-01' });
  });
  it('старт 28-го', () => {
    expect(periodRange('2026-01', 28)).toEqual({ start: '2026-01-28', endExclusive: '2026-02-28' });
  });
});

describe('shiftPeriod', () => {
  it.each([
    ['2026-01', -1, '2025-12'],
    ['2026-11', 14, '2028-01'],
    ['2026-12', 1, '2027-01'],
    ['2026-10', 0, '2026-10'],
    ['2026-03', -27, '2023-12'],
  ])('shiftPeriod(%p, %p) → %p', (p, delta, expected) => {
    expect(shiftPeriod(p, delta)).toBe(expected);
  });

  it('бросает на кривом периоде', () => {
    expect(() => shiftPeriod('2026-13', 1)).toThrow(RangeError);
  });
});

describe('comparePeriods и periodsBetween', () => {
  it('сравнивает по порядку', () => {
    expect(comparePeriods('2026-09', '2026-10')).toBe(-1);
    expect(comparePeriods('2027-01', '2026-12')).toBe(1);
    expect(comparePeriods('2026-10', '2026-10')).toBe(0);
  });
  it('перечисляет через новый год включительно', () => {
    expect(periodsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('пустой список, если from позже to', () => {
    expect(periodsBetween('2026-10', '2026-09')).toEqual([]);
  });
});

describe('daysLeftInPeriod', () => {
  it.each([
    ['2026-10-15', 1, 17],
    ['2026-10-31', 1, 1],
    ['2026-10-01', 1, 31],
    ['2026-10-05', 10, 5],
    ['2026-12-31', 1, 1],
  ])('daysLeftInPeriod(%p, %p) → %p', (today, startDay, expected) => {
    expect(daysLeftInPeriod(today, startDay)).toBe(expected);
  });
});

describe('addDays, isDateKey, toDateKey', () => {
  it('addDays через границы месяца и года', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('isDateKey', () => {
    expect(isDateKey('2026-10-15')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('15.10.2026')).toBe(false);
  });
  it('toDateKey берёт локальную дату', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('названия', () => {
  it('месяцы', () => {
    expect(monthNameNominative('2026-10')).toBe('Октябрь');
    expect(monthNameGenitive('2026-09')).toBe('сентября');
  });
  it.each([
    ['2026-10', 1, '2026-10-15', 'Октябрь'],
    ['2025-12', 1, '2026-01-10', 'Декабрь 2025'],
    ['2026-10', 10, '2026-10-15', '10 окт – 9 ноя'],
    ['2026-12', 25, '2026-12-30', '25 дек – 24 янв'],
  ])('periodTitle(%p, %p, %p) → %p', (p, startDay, today, expected) => {
    expect(periodTitle(p, startDay, today)).toBe(expected);
  });
});

describe('dayLabel и shortDate', () => {
  const today = '2026-10-30';

  it('сегодня, вчера и обычный день с днём недели', () => {
    expect(dayLabel('2026-10-30', today)).toBe('Сегодня, 30 октября');
    expect(dayLabel('2026-10-29', today)).toBe('Вчера, 29 октября');
    expect(dayLabel('2026-10-28', today)).toBe('28 октября, ср');
    expect(dayLabel('2026-10-25', today)).toBe('25 октября, вс');
    expect(dayLabel('2026-10-26', today)).toBe('26 октября, пн');
  });

  it('вчера через границу месяца и года', () => {
    expect(dayLabel('2026-09-30', '2026-10-01')).toBe('Вчера, 30 сентября');
    expect(dayLabel('2025-12-31', '2026-01-01')).toBe('Вчера, 31 декабря');
  });

  it('год добавляется только у дней не из текущего года', () => {
    expect(dayLabel('2025-03-05', today)).toBe('5 марта 2025, ср');
    expect(dayLabel('2026-03-05', today)).toBe('5 марта, чт');
  });

  it('shortDate: «30 окт», с годом у чужого года', () => {
    expect(shortDate('2026-10-30', today)).toBe('30 окт');
    expect(shortDate('2025-05-09', today)).toBe('9 мая 2025');
  });

  it('кривая дата — ошибка', () => {
    expect(() => dayLabel('2026-13-01', today)).toThrow(RangeError);
  });
});

describe('календарь месяца', () => {
  it('заголовки столбцов — неделя с понедельника', () => {
    expect([...WEEKDAY_HEADERS]).toEqual(['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']);
  });

  it('октябрь 2026: 1-е — четверг, 31-е — суббота, пять недель', () => {
    const grid = monthGrid('2026-10');
    expect(grid).toHaveLength(5);
    expect(grid[0]).toEqual([null, null, null, '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    expect(grid[4]).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', null]);
  });

  it('каждая неделя из семи клеток, дни идут подряд без пропусков', () => {
    for (const month of ['2026-02', '2026-03', '2024-02', '2026-11', '2025-12']) {
      const grid = monthGrid(month);
      expect(grid.every((week) => week.length === 7)).toBe(true);
      const days = grid.flat().filter((cell): cell is string => cell !== null);
      expect(days[0]).toBe(`${month}-01`);
      for (let i = 1; i < days.length; i += 1) expect(days[i]).toBe(addDays(days[i - 1]!, 1));
    }
  });

  it('месяц, начинающийся с воскресенья и из 31 дня, занимает шесть недель (март 2026)', () => {
    const grid = monthGrid('2026-03');
    expect(grid).toHaveLength(6);
    expect(grid[0]).toEqual([null, null, null, null, null, null, '2026-03-01']);
    expect(grid[5]).toEqual(['2026-03-30', '2026-03-31', null, null, null, null, null]);
  });

  it('февраль: 28 дней в обычный год и 29 в високосный', () => {
    const count = (month: string) => monthGrid(month).flat().filter(Boolean).length;
    expect(count('2026-02')).toBe(28);
    expect(count('2024-02')).toBe(29);
  });

  it('месяц, начинающийся с понедельника и кончающийся воскресеньем, — четыре недели без пустых клеток (февраль 2027)', () => {
    const grid = monthGrid('2027-02');
    expect(grid).toHaveLength(4);
    expect(grid.flat().every((cell) => cell !== null)).toBe(true);
  });

  it('кривый месяц — ошибка', () => {
    expect(() => monthGrid('2026-13')).toThrow(RangeError);
  });

  it('monthOf, monthTitle, longDate', () => {
    expect(monthOf('2026-10-30')).toBe('2026-10');
    expect(monthTitle('2026-10')).toBe('Октябрь 2026');
    expect(longDate('2026-10-05')).toBe('5 октября 2026');
  });
});

describe('isPeriodKey', () => {
  it('«ГГГГ-ММ» с месяцем 01–12', () => {
    for (const ok of ['2026-10', '2026-01', '1999-12']) expect(isPeriodKey(ok)).toBe(true);
    for (const bad of ['2026-13', '2026-00', '2026-1', '2026-10-05', '26-10', '', 'октябрь', ' 2026-10']) {
      expect(isPeriodKey(bad)).toBe(false);
    }
  });
});

describe('comparableRanges', () => {
  it('идущий период: с начала до сегодня включительно против того же отрезка прошлого периода', () => {
    expect(comparableRanges('2026-12', '2026-12-03', 1)).toEqual({
      current: { start: '2026-12-01', endExclusive: '2026-12-04' },
      previous: { start: '2026-11-01', endExclusive: '2026-11-04' },
      partial: true,
      previousLabel: '1–3 ноября',
    });
  });

  it('первый день периода: отрезок из одного дня', () => {
    const ranges = comparableRanges('2026-12', '2026-12-01', 1);
    expect(ranges.previous).toEqual({ start: '2026-11-01', endExclusive: '2026-11-02' });
    expect(ranges.previousLabel).toBe('1 ноября');
  });

  it('завершённый период сравнивается целиком с предыдущим', () => {
    expect(comparableRanges('2026-11', '2026-12-03', 1)).toEqual({
      current: { start: '2026-11-01', endExclusive: '2026-12-01' },
      previous: { start: '2026-10-01', endExclusive: '2026-11-01' },
      partial: false,
      previousLabel: 'в октябре',
    });
  });

  it('прошлый период из прошлого года называется с годом', () => {
    expect(comparableRanges('2026-01', '2026-03-10', 1).previousLabel).toBe('в декабре 2025');
  });

  it('отрезок идущего периода дольше прошлого: 31 марта против февраля — февраль целиком', () => {
    const ranges = comparableRanges('2026-03', '2026-03-31', 1);
    expect(ranges.previous).toEqual({ start: '2026-02-01', endExclusive: '2026-03-01' });
    expect(ranges.previousLabel).toBe('в феврале');
    expect(ranges.current.endExclusive).toBe('2026-04-01');
  });

  it('конец идущего периода совпадает с концом — отрезок равен периоду', () => {
    const ranges = comparableRanges('2026-10', '2026-10-31', 1);
    expect(ranges.current).toEqual({ start: '2026-10-01', endExclusive: '2026-11-01' });
    expect(ranges.previous).toEqual({ start: '2026-09-01', endExclusive: '2026-10-01' });
  });

  it('начало периода с 10-го: 15 декабря — шестой день периода, начатого 10 декабря', () => {
    const ranges = comparableRanges('2026-12', '2026-12-15', 10);
    expect(ranges.current).toEqual({ start: '2026-12-10', endExclusive: '2026-12-16' });
    expect(ranges.previous).toEqual({ start: '2026-11-10', endExclusive: '2026-11-16' });
    expect(ranges.previousLabel).toBe('10–15 ноября');
  });

  it('начало с 10-го, завершённый период: подпись датами', () => {
    expect(comparableRanges('2026-10', '2026-12-15', 10)).toMatchObject({
      partial: false,
      previousLabel: '10 сен – 9 окт',
    });
  });

  it('отрезок через границу месяцев: 3 января при старте с 28-го — седьмой день периода, начатого 28 декабря', () => {
    const ranges = comparableRanges('2026-12', '2027-01-03', 28);
    expect(ranges.current).toEqual({ start: '2026-12-28', endExclusive: '2027-01-04' });
    expect(ranges.previous).toEqual({ start: '2026-11-28', endExclusive: '2026-12-05' });
    expect(ranges.previousLabel).toBe('28 ноя – 4 дек 2026');
  });

  it('30 декабря при старте с 28-го — отрезок в пределах месяца', () => {
    expect(comparableRanges('2026-12', '2026-12-30', 28).previousLabel).toBe('28–30 ноября');
  });

  it('отрезок прошлого года называется с годом: 15 января против 1–15 декабря 2025', () => {
    expect(comparableRanges('2026-01', '2026-01-15', 1).previousLabel).toBe('1–15 декабря 2025');
    expect(comparableRanges('2026-01', '2026-01-01', 1).previousLabel).toBe('1 декабря 2025');
  });

  it('отрезок в текущем году без года, а через границу года — с обоими', () => {
    expect(comparableRanges('2026-03', '2026-03-10', 1).previousLabel).toBe('1–10 февраля');
    // старт с 28-го: 3 февраля — седьмой день периода, начатого 28 января; прошлый начался 28 декабря 2025
    expect(comparableRanges('2026-01', '2026-02-03', 28).previousLabel).toBe('28 дек 2025 – 3 янв');
  });

  it('будущий период — ошибка', () => {
    expect(() => comparableRanges('2027-01', '2026-12-03', 1)).toThrow(RangeError);
  });
});

describe('monthShortName и periodsDiff', () => {
  it('короткое название с заглавной', () => {
    expect(monthShortName('2026-12')).toBe('Дек');
    expect(monthShortName('2026-05')).toBe('Мая');
    expect(monthShortName('2026-01')).toBe('Янв');
  });

  it('разность периодов со знаком, через границу года', () => {
    expect(periodsDiff('2026-10', '2026-12')).toBe(2);
    expect(periodsDiff('2026-12', '2026-10')).toBe(-2);
    expect(periodsDiff('2025-11', '2026-02')).toBe(3);
    expect(periodsDiff('2026-10', '2026-10')).toBe(0);
    expect(() => periodsDiff('2026-13', '2026-10')).toThrow(RangeError);
  });
});
