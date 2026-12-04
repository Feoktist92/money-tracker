import { guardFormula, toCsv } from './csv';

describe('toCsv', () => {
  it('строки через CRLF, разделитель «;», в начале BOM для русского Excel', () => {
    expect(
      toCsv([
        ['а', 'б'],
        ['1', '2'],
      ]),
    ).toBe('\uFEFFа;б\r\n1;2\r\n');
  });

  it('BOM и разделитель можно сменить', () => {
    expect(toCsv([['a', 'b']], { bom: false, delimiter: ',' })).toBe('a,b\r\n');
  });

  it('заключает в кавычки ячейки с разделителем, кавычкой и переводом строки; кавычки удваивает', () => {
    expect(toCsv([['a;b', 'say "hi"', 'два\nряда', 'три\r\nряда']], { bom: false })).toBe(
      '"a;b";"say ""hi""";"два\nряда";"три\r\nряда"\r\n',
    );
  });

  it('пустые ячейки остаются пустыми, пустой список — пустой файл', () => {
    expect(toCsv([['', 'x', '']], { bom: false })).toBe(';x;\r\n');
    expect(toCsv([], { bom: false })).toBe('');
  });
});

describe('guardFormula', () => {
  it.each(['=SUM(A1:A2)', '+7 900 000', '-5', '@cmd', '\tтаб', '\rвозврат'])('%j получает апостроф', (s) => {
    expect(guardFormula(s)).toBe(`'${s}`);
  });

  it.each(['обычный текст', '5 + 5', 'a=b', '', "'уже с апострофом"])('%j не меняется', (s) => {
    expect(guardFormula(s)).toBe(s);
  });
});
