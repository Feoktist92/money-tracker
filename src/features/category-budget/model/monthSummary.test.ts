import { spokenSummary, summaryRows } from './monthSummary';

const NB = '\u00A0';
const month = (patch: Partial<Parameters<typeof summaryRows>[0]['month']> = {}) => ({
  period: '2026-12',
  hasLimit: true,
  limit: 500_000,
  carryIn: 0,
  available: 500_000,
  spent: 120_000,
  closing: 380_000,
  ...patch,
});
const rows = (patch: Partial<Parameters<typeof summaryRows>[0]> = {}) =>
  summaryRows({ month: month(), state: 'normal', hasLimit: true, hasOverride: false, carryFrom: 'ноября', ...patch });

describe('summaryRows', () => {
  it('без переноса: лимит, доступно, потрачено, осталось; строки переноса нет', () => {
    expect(rows().map((r) => [r.key, r.label, r.value, r.tone])).toEqual([
      ['limit', 'Лимит', `5${NB}000${NB}₽`, 'normal'],
      ['available', 'Доступно', `5${NB}000${NB}₽`, 'normal'],
      ['spent', 'Потрачено', `1${NB}200${NB}₽`, 'normal'],
      ['remaining', 'Осталось', `3${NB}800${NB}₽`, 'normal'],
    ]);
  });

  it('перенос со знаком и названием прошлого месяца, акцентным тоном', () => {
    const carried = rows({ month: month({ carryIn: 60_000, available: 560_000, closing: 440_000 }) });
    expect(carried[1]).toMatchObject({ key: 'carry', label: 'Перенос с ноября', value: `+600${NB}₽`, tone: 'carry' });
    expect(carried.map((r) => r.key)).toEqual(['limit', 'carry', 'available', 'spent', 'remaining']);
  });

  it('отрицательный перенос («Остаток и долг») со знаком «−»', () => {
    const debt = rows({ month: month({ carryIn: -120_000, available: 380_000, closing: 260_000 }) });
    expect(debt[1]).toMatchObject({ key: 'carry', value: `−${'1'}${NB}200${NB}₽` });
  });

  it('лимит месяца: пояснение «только на этот месяц»', () => {
    expect(rows({ hasOverride: true })[0]).toMatchObject({ key: 'limit', note: 'только на этот месяц' });
    expect(rows()[0]).not.toHaveProperty('note');
  });

  it('«почти» красит остаток, перерасход — «Перерасход» с положительной суммой', () => {
    expect(rows({ state: 'near', month: month({ spent: 460_000, closing: 40_000 }) }).at(-1)).toMatchObject({
      label: 'Осталось',
      tone: 'near',
    });
    expect(rows({ state: 'over', month: month({ spent: 560_000, closing: -60_000 }) }).at(-1)).toMatchObject({
      label: 'Перерасход',
      value: `600${NB}₽`,
      tone: 'over',
    });
  });

  it('«почти»: цвет дублируется словом в строке и в озвучивании', () => {
    const near = rows({ state: 'near', month: month({ spent: 460_000, closing: 40_000 }) });
    expect(near.at(-1)).toMatchObject({ label: 'Осталось', tone: 'near', note: 'почти исчерпан' });
    expect(spokenSummary(near)).toContain('Осталось 400 ₽ (почти исчерпан)');
    expect(rows().at(-1)).not.toHaveProperty('note');
  });

  it('без лимита: «Лимит не задан» и траты', () => {
    expect(rows({ hasLimit: false }).map((r) => [r.key, r.value])).toEqual([
      ['limit', 'не задан'],
      ['spent', `1${NB}200${NB}₽`],
    ]);
  });

  it('копейки показываются, если они есть', () => {
    expect(rows({ month: month({ spent: 120_050 }) })[2]!.value).toBe(`1${NB}200,50${NB}₽`);
  });
});

describe('spokenSummary', () => {
  it('строки одной фразой с обычными пробелами', () => {
    const text = spokenSummary(rows({ hasOverride: true }));
    expect(text).toBe('Лимит 5 000 ₽ (только на этот месяц), Доступно 5 000 ₽, Потрачено 1 200 ₽, Осталось 3 800 ₽');
    expect(text).not.toContain(NB);
  });
});
