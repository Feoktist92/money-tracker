import { backupFileName, describeCounts, restoreMessage } from './dataText';

describe('dataText', () => {
  it('имя файла бэкапа содержит дату', () => {
    expect(backupFileName('2026-12-04')).toBe('monety-2026-12-04.json');
  });

  it('склоняет счета, категории и операции', () => {
    expect(describeCounts({ accounts: 1, categories: 1, transactions: 1, tags: 0 })).toBe(
      '1 счёт, 1 категория, 1 операция',
    );
    expect(describeCounts({ accounts: 2, categories: 3, transactions: 4, tags: 0 })).toBe(
      '2 счёта, 3 категории, 4 операции',
    );
    expect(describeCounts({ accounts: 5, categories: 11, transactions: 245, tags: 0 })).toBe(
      '5 счетов, 11 категорий, 245 операций',
    );
  });

  it('окно подтверждения называет оба набора данных и дату файла', () => {
    const text = restoreMessage(
      { accounts: 2, categories: 9, transactions: 245, tags: 3 },
      { accounts: 1, categories: 8, transactions: 21, tags: 0 },
      '2026-12-04T10:38:00.000Z',
    );
    expect(text).toContain('В файле от 4 декабря 2026: 2 счёта, 9 категорий, 245 операций.');
    expect(text).toContain('Сейчас в приложении: 1 счёт, 8 категорий, 21 операция.');
    expect(text).toContain('Текущие данные будут заменены');
  });

  it('если даты в файле нет или она битая, «от …» не пишется', () => {
    const counts = { accounts: 1, categories: 1, transactions: 1, tags: 0 };
    expect(restoreMessage(counts, counts, 'вчера')).toContain('В файле: 1 счёт');
  });
});
