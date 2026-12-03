import { partyOptions, resolveParty } from './partyOptions';

const main = { id: 'main', name: 'Основная' };
const savings = { id: 'savings', name: 'Накопления' };
const old = { id: 'old', name: 'Старая карта' };

describe('partyOptions', () => {
  it('активные в порядке списка, текущий активный не дублируется', () => {
    expect(partyOptions([main, savings], main)).toEqual([
      { value: 'main', label: 'Основная' },
      { value: 'savings', label: 'Накопления' },
    ]);
  });

  it('текущий архивный добавляется в конец с пометкой', () => {
    expect(partyOptions([main, savings], old)).toEqual([
      { value: 'main', label: 'Основная' },
      { value: 'savings', label: 'Накопления' },
      { value: 'old', label: 'Старая карта (в архиве)' },
    ]);
  });

  it('exclude убирает счёт на другой стороне перевода', () => {
    expect(partyOptions([main, savings], main, 'savings').map((o) => o.value)).toEqual(['main']);
  });

  it('пустой список: остаётся только текущий', () => {
    expect(partyOptions([], main)).toEqual([{ value: 'main', label: 'Основная (в архиве)' }]);
  });
});

describe('resolveParty', () => {
  it('из списка, текущий архивный, неизвестный id', () => {
    expect(resolveParty([main, savings], old, 'savings')).toBe(savings);
    expect(resolveParty([main, savings], old, 'old')).toBe(old);
    expect(resolveParty([main], old, 'нет')).toEqual({ id: 'нет', name: 'нет' });
  });
});
