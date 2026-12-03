import { EMPTY_FILTER } from '@/entities/transaction';

import { draftFromFilter, type FilterDraft, validateFilterDraft } from './filterForm';

const draft = (patch: Partial<FilterDraft> = {}): FilterDraft => ({ ...draftFromFilter(EMPTY_FILTER), ...patch });

describe('draftFromFilter', () => {
  it('суммы превращаются в текст так, как их набирают', () => {
    const result = draftFromFilter({ ...EMPTY_FILTER, amountMin: 124000, amountMax: 124050 });
    expect(result).toMatchObject({ amountMin: '1240', amountMax: '1240,50' });
  });

  it('пустой фильтр даёт пустую форму, списки копируются', () => {
    const accountIds = ['a1'];
    const result = draftFromFilter({ ...EMPTY_FILTER, accountIds });
    expect(result.amountMin).toBe('');
    expect(result.accountIds).toEqual(['a1']);
    expect(result.accountIds).not.toBe(accountIds);
  });
});

describe('validateFilterDraft', () => {
  it('пустая форма — пустой фильтр', () => {
    expect(validateFilterDraft(draft())).toEqual({ ok: true, value: EMPTY_FILTER });
  });

  it('суммы в рублях переводятся в копейки, пробелы и запятая допустимы', () => {
    const result = validateFilterDraft(draft({ amountMin: '1 240,5', amountMax: '5000' }));
    expect(result).toMatchObject({ ok: true, value: { amountMin: 124050, amountMax: 500000 } });
  });

  it('одна граница допустима, «от» равное «до» тоже', () => {
    expect(validateFilterDraft(draft({ amountMax: '100' }))).toMatchObject({ ok: true, value: { amountMin: null } });
    expect(validateFilterDraft(draft({ amountMin: '100', amountMax: '100' }))).toMatchObject({ ok: true });
  });

  it('ноль допустим как граница', () => {
    expect(validateFilterDraft(draft({ amountMin: '0' }))).toMatchObject({ ok: true, value: { amountMin: 0 } });
  });

  it.each(['abc', '1,234', '--5', '1 2 x'])('«%s» — не сумма', (text) => {
    expect(validateFilterDraft(draft({ amountMin: text }))).toEqual({
      ok: false,
      errors: { amountMin: 'Введите сумму, например 1 240' },
    });
  });

  it('отрицательная и слишком большая сумма отклоняются', () => {
    expect(validateFilterDraft(draft({ amountMin: '-5' }))).toMatchObject({
      ok: false,
      errors: { amountMin: 'Сумма не может быть отрицательной' },
    });
    expect(validateFilterDraft(draft({ amountMax: '1000000000' }))).toMatchObject({
      ok: false,
      errors: { amountMax: 'Слишком большая сумма' },
    });
  });

  it('«от» больше «до» — ошибка у «до»', () => {
    expect(validateFilterDraft(draft({ amountMin: '500', amountMax: '100' }))).toEqual({
      ok: false,
      errors: { amountMax: 'Не меньше, чем «от»' },
    });
  });

  it('тип, период и выбранные счета, категории и теги переходят в фильтр без изменений', () => {
    const result = validateFilterDraft(
      draft({ type: 'expense', allTime: true, accountIds: ['a1'], categoryIds: ['c1', 'c2'], tagIds: ['t1'] }),
    );
    expect(result).toMatchObject({
      ok: true,
      value: { type: 'expense', allTime: true, accountIds: ['a1'], categoryIds: ['c1', 'c2'], tagIds: ['t1'] },
    });
  });
});
