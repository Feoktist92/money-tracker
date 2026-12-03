import { monthTableRows } from './monthTable';

const NB = ' ';
const titleOf = (period: string) => ({ '2026-09': 'Сентябрь', '2026-10': 'Октябрь' })[period] ?? period;
const months = [
  { period: '2026-09', limit: 500_000, carryIn: 0, available: 500_000, spent: 440_000, closing: 60_000 },
  { period: '2026-10', limit: 500_000, carryIn: 60_000, available: 560_000, spent: 600_000, closing: -40_000 },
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
});
