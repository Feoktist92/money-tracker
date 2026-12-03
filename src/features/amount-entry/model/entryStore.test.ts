import { useEntryStore } from './entryStore';
import type { EntrySession } from './session';

const session: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};
const state = () => useEntryStore.getState();

beforeEach(() => state().close());

describe('entryStore', () => {
  it('open открывает шторку с чистым вводом', () => {
    state().open(session);
    expect(state()).toMatchObject({ session, expression: '', dayOffset: 0, note: '' });
  });

  it('повторный open сбрасывает прошлый ввод', () => {
    state().open(session);
    state().press('5');
    state().setDayOffset(-1);
    state().setNote('кофе');
    state().open(session);
    expect(state()).toMatchObject({ expression: '', dayOffset: 0, note: '' });
  });

  it('press набирает выражение через pressKey', () => {
    state().open(session);
    (['1', '0', '0', '0', '+', '2', '4', '0'] as const).forEach((key) => state().press(key));
    expect(state().expression).toBe('1000+240');
    state().press('back');
    expect(state().expression).toBe('1000+24');
    state().press('clear');
    expect(state().expression).toBe('');
  });

  it('setExpression подставляет сумму чипа', () => {
    state().open(session);
    state().setExpression('1240');
    expect(state().expression).toBe('1240');
  });

  it('пока шторка закрыта, ввод игнорируется', () => {
    state().press('5');
    state().setExpression('99');
    state().setDayOffset(-1);
    state().setNote('x');
    expect(state()).toMatchObject({ session: null, expression: '', dayOffset: 0, note: '' });
  });

  it('close закрывает и очищает ввод', () => {
    state().open(session);
    state().press('7');
    state().close();
    expect(state()).toMatchObject({ session: null, expression: '', note: '' });
  });

  describe('правка существующей операции', () => {
    const edit = {
      id: 'tx1',
      date: '2026-10-28',
      today: '2026-10-30',
      expression: '1240',
      note: 'Пятёрочка',
      tagIds: ['t1'],
    };

    it('open с edit подставляет сумму, комментарий и запоминает id и дату', () => {
      state().open(session, edit);
      expect(state()).toMatchObject({
        session,
        expression: '1240',
        note: 'Пятёрочка',
        dayOffset: 0,
        edit: { id: 'tx1', date: '2026-10-28', today: '2026-10-30' },
      });
    });

    it('обычный open сбрасывает признак правки, close тоже', () => {
      state().open(session, edit);
      state().open(session);
      expect(state().edit).toBeNull();
      state().open(session, edit);
      state().close();
      expect(state().edit).toBeNull();
    });

    it('open с edit подставляет теги операции, обычный open и close их сбрасывают', () => {
      state().open(session, edit);
      expect(state().tagIds).toEqual(['t1']);
      state().open(session);
      expect(state().tagIds).toEqual([]);
      state().open(session, edit);
      state().close();
      expect(state().tagIds).toEqual([]);
    });

    it('setTagIds меняет набор, не копируя чужой массив из edit; закрытая шторка не принимает', () => {
      state().open(session, edit);
      state().setTagIds(['t2', 't3']);
      expect(state().tagIds).toEqual(['t2', 't3']);
      expect(edit.tagIds).toEqual(['t1']);
      state().close();
      state().setTagIds(['t9']);
      expect(state().tagIds).toEqual([]);
    });

    it('setEditDate меняет дату правки, не трогая остальное; без правки не действует', () => {
      state().open(session, edit);
      state().setEditDate('2026-09-05');
      expect(state().edit).toEqual({ id: 'tx1', date: '2026-09-05', today: '2026-10-30' });
      expect(state()).toMatchObject({ expression: '1240', note: 'Пятёрочка' });
      state().open(session);
      state().setEditDate('2026-09-05');
      expect(state().edit).toBeNull();
    });

    it('retarget заменяет счёт и категорию, сохраняя сумму, комментарий и правку', () => {
      state().open(session, edit);
      const cafe: EntrySession = {
        type: 'expense',
        account: { id: 'savings', name: 'Накопления' },
        category: { id: 'cafe', name: 'Кафе' },
      };
      state().retarget(cafe);
      expect(state()).toMatchObject({
        session: cafe,
        expression: '1240',
        note: 'Пятёрочка',
        edit: { id: 'tx1' },
      });
    });

    it('retarget не меняет вид операции и не открывает закрытую шторку', () => {
      state().open(session, edit);
      state().retarget({ type: 'transfer', from: { id: 'a', name: 'А' }, to: { id: 'b', name: 'Б' } });
      expect(state().session).toBe(session);
      state().close();
      state().retarget(session);
      expect(state().session).toBeNull();
    });

    it('ввод поверх подставленной суммы: «стереть» убирает цифры с конца, очистить — всё', () => {
      state().open(session, edit);
      state().press('back');
      expect(state().expression).toBe('124');
      state().press('clear');
      expect(state().expression).toBe('');
    });
  });
});
