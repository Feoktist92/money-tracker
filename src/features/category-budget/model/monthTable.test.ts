import { monthTableRows } from './monthTable';

const NB = '\u00A0';
const titleOf = (period: string) => ({ '2026-09': 'Сентябрь', '2026-10': 'Октябрь' })[period] ?? period;
const months = [
  {
    period: '2026-09',
    hasLimit: true,
    limit: 500_000,
    carryIn: 0,
    available: 500_000,
    spent: 440_000,
    closing: 60_000,
  },
  {
    period: '2026-10',
    hasLimit: true,
    limit: 500_000,
    carryIn: 60_000,
    available: 560_000,
    spent: 600_000,
    closing: -40_000,
  },
];

describe('monthTableRows', () => {
  it('строки по порядку цепочки, выбранный месяц помечен', () => {
    const rows = monthTableRows(months, '2026-10', titleOf);
    expect(rows.map((r) => [r.period, r.title, r.selected])).toEqual([
      ['2026-09', 'Сентябрь', false],
      ['2026-10', 'Октябрь', true],
    ]);
  });

  it('суммы без «₽» и копеек, перенос со знаком, нулевой перенос — прочерк', () => {
    const [first, second] = monthTableRows(months, '2026-10', titleOf);
    expect(first).toMatchObject({
      limit: `5${NB}000`,
      carry: '—',
      spent: `4${NB}400`,
      closing: '600',
      overspent: false,
    });
    expect(second).toMatchObject({ carry: '+600', spent: `6${NB}000`, closing: `−400`, overspent: true });
  });

  it('подпись для TalkBack: лимит, перенос или «без переноса», потрачено, осталось или перерасход', () => {
    const [first, second] = monthTableRows(months, '2026-10', titleOf);
    expect(first!.spoken).toBe('Сентябрь: лимит 5 000, без переноса, потрачено 4 400, осталось 600');
    expect(second!.spoken).toBe('Октябрь: лимит 5 000, перенос +600, потрачено 6 000, перерасход 400');
  });

  it('один месяц без переноса — одна строка', () => {
    expect(monthTableRows([months[0]!], '2026-09', titleOf)).toHaveLength(1);
  });

  describe('копейки и месяцы без лимита', () => {
    const month = (patch: Partial<(typeof months)[number]>) => ({
      ...months[0]!,
      period: '2026-10',
      ...patch,
    });
    const one = (patch: Partial<(typeof months)[number]>) => monthTableRows([month(patch)], '2026-10', titleOf)[0]!;

    it('остаток −0,30 ₽ показан как −0,30 и считается перерасходом, а не «0»', () => {
      const row = one({ limit: 500_000, available: 500_000, spent: 500_030, closing: -30 });
      expect(row).toMatchObject({ closing: '\u22120,30', overspent: true });
      expect(row.spoken).toContain('перерасход 0,30');
    });

    it('перенос +0,40 ₽ показан как +0,40, а не «0» и не прочерк', () => {
      expect(one({ carryIn: 40, available: 500_040, closing: 500_040 - 440_000 }).carry).toBe('+0,40');
    });

    it('сумма ячеек сходится: лимит 5 000, потрачено 4 999,50, осталось 0,50', () => {
      const row = one({ limit: 500_000, available: 500_000, spent: 499_950, closing: 50 });
      expect([row.limit, row.spent, row.closing]).toEqual([`5${NB}000`, `4${NB}999,50`, '0,50']);
    });

    it('месяц без лимита: лимит и остаток — прочерк, перерасхода нет, подпись «лимит не задан»', () => {
      const row = one({ hasLimit: false, limit: 0, available: 0, spent: 300_000, closing: -300_000 });
      expect(row).toMatchObject({ limit: '—', closing: '—', overspent: false, spent: `3${NB}000` });
      expect(row.spoken).toBe('Октябрь: лимит не задан, потрачено 3 000');
    });
  });
});
