import { formatRublesSpoken } from './spoken';

describe('formatRublesSpoken', () => {
  it('склонение по числу рублей', () => {
    expect(formatRublesSpoken(100)).toBe('1 рубль');
    expect(formatRublesSpoken(200)).toBe('2 рубля');
    expect(formatRublesSpoken(500)).toBe('5 рублей');
    expect(formatRublesSpoken(1100)).toBe('11 рублей');
    expect(formatRublesSpoken(124000)).toBe('1 240 рублей');
    expect(formatRublesSpoken(2_100_000)).toBe('21 000 рублей');
    expect(formatRublesSpoken(0)).toBe('0 рублей');
  });

  it('с копейками — «рубля»; знак отбрасывается; пробелы обычные', () => {
    expect(formatRublesSpoken(124050)).toBe('1 240,50 рубля');
    expect(formatRublesSpoken(-30)).toBe('0,30 рубля');
    expect(formatRublesSpoken(-124000)).toBe('1 240 рублей');
    expect(formatRublesSpoken(124000)).not.toContain('\u00A0');
  });
});
