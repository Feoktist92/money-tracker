import { checkLimit, limitText } from './limitForm';

describe('checkLimit', () => {
  it('пусто и пробелы — без лимита', () => {
    expect(checkLimit('')).toEqual({ ok: true, value: null });
    expect(checkLimit('   ')).toEqual({ ok: true, value: null });
  });

  it('рубли, копейки, пробелы и запятая', () => {
    expect(checkLimit('18 000')).toEqual({ ok: true, value: 1_800_000 });
    expect(checkLimit('1240,5')).toEqual({ ok: true, value: 124_050 });
    expect(checkLimit('0,01')).toEqual({ ok: true, value: 1 });
  });

  it.each(['abc', '1,234', '--5', '1 2 x'])('«%s» — не сумма', (text) => {
    expect(checkLimit(text)).toEqual({ ok: false, error: 'Введите сумму, например 18 000' });
  });

  it('ноль и минус — «больше нуля», слишком большая сумма отклоняется, предел включительно', () => {
    expect(checkLimit('0')).toEqual({ ok: false, error: 'Лимит должен быть больше нуля' });
    expect(checkLimit('-5')).toEqual({ ok: false, error: 'Лимит должен быть больше нуля' });
    expect(checkLimit('1000000000')).toEqual({ ok: false, error: 'Слишком большая сумма' });
    expect(checkLimit('999999999,99')).toEqual({ ok: true, value: 99_999_999_999 });
  });
});

describe('limitText', () => {
  it('лимит в текст поля и обратно', () => {
    expect(limitText(null)).toBe('');
    expect(limitText(1_800_000)).toBe('18000');
    expect(limitText(124_050)).toBe('1240,50');
    expect(checkLimit(limitText(124_050))).toEqual({ ok: true, value: 124_050 });
  });
});
