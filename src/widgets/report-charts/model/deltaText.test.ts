import { delta } from '@/shared/lib/report';

import { deltaSentence, deltaShort, deltaSpoken, deltaTone } from './deltaText';

const NB = '\u00A0';
const MINUS = '−';

describe('deltaSentence', () => {
  it('больше: сумма, период сравнения и процент', () => {
    expect(deltaSentence(delta(1_320_000, 1_200_000), '1–3 ноября')).toBe(
      `На 1${NB}200${NB}₽ больше, чем 1–3 ноября (+10%)`,
    );
  });

  it('меньше: знак процента «−»', () => {
    expect(deltaSentence(delta(800_00, 1_000_00), 'в ноябре')).toBe(`На 200${NB}₽ меньше, чем в ноябре (${MINUS}20%)`);
  });

  it('изменение меньше процента: «<1%», а не «0%»', () => {
    expect(deltaSentence(delta(100_100, 100_000), 'в ноябре')).toBe(`На 1${NB}₽ больше, чем в ноябре (<1%)`);
    expect(deltaSentence(delta(99_900, 100_000), 'в ноябре')).toBe(`На 1${NB}₽ меньше, чем в ноябре (<1%)`);
  });

  it('без изменений: «Как …»', () => {
    expect(deltaSentence(delta(500, 500), 'в ноябре')).toBe('Как в ноябре');
  });

  it('в прошлом было пусто: без процента', () => {
    expect(deltaSentence(delta(50_000, 0), 'в ноябре')).toBe(`На 500${NB}₽ больше, чем в ноябре`);
  });

  it('копейки показываются, если они есть', () => {
    expect(deltaSentence(delta(1050, 1000), 'в ноябре')).toBe(`На 0,50${NB}₽ больше, чем в ноябре (+5%)`);
  });
});

describe('deltaShort', () => {
  it('знак и сумма для строки списка', () => {
    expect(deltaShort(delta(150_000, 30_000))).toBe(`+1${NB}200${NB}₽`);
    expect(deltaShort(delta(30_000, 60_000))).toBe(`${MINUS}300${NB}₽`);
    expect(deltaShort(delta(100, 100))).toBe('без изменений');
  });
});

describe('deltaSpoken', () => {
  it('словами для TalkBack, склонение и обычные пробелы, без процента', () => {
    expect(deltaSpoken(delta(1_320_000, 1_200_000), 'в ноябре')).toBe('на 1 200 рублей больше, чем в ноябре');
    expect(deltaSpoken(delta(100_00, 200_00), 'в ноябре')).toBe('на 100 рублей меньше, чем в ноябре');
    expect(deltaSpoken(delta(100_00, 99_00), '1–3 ноября')).toBe('на 1 рубль больше, чем 1–3 ноября');
    expect(deltaSpoken(delta(5, 5), 'в ноябре')).toBe('как в ноябре');
  });
});

describe('deltaTone', () => {
  it('расходы выросли — плохо, упали — хорошо; у доходов наоборот; поровну — нейтрально', () => {
    expect(deltaTone(delta(2, 1), 'expense')).toBe('bad');
    expect(deltaTone(delta(1, 2), 'expense')).toBe('good');
    expect(deltaTone(delta(2, 1), 'income')).toBe('good');
    expect(deltaTone(delta(1, 2), 'income')).toBe('bad');
    expect(deltaTone(delta(1, 1), 'expense')).toBe('neutral');
    expect(deltaTone(delta(1, 1), 'income')).toBe('neutral');
  });
});
