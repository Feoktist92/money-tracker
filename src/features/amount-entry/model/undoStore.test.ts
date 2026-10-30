import { useUndoStore } from './undoStore';

const state = () => useUndoStore.getState();

beforeEach(() => state().dismiss());

describe('undoStore', () => {
  it('show запоминает запись, dismiss убирает', () => {
    state().show({ id: 'a', kind: 'recorded', label: '−1 240 ₽ в Продукты' });
    expect(state().entry).toEqual({ id: 'a', kind: 'recorded', label: '−1 240 ₽ в Продукты' });
    state().dismiss();
    expect(state().entry).toBeNull();
  });

  it('каждый показ увеличивает token (таймер перезапускается даже для той же записи)', () => {
    const before = state().token;
    state().show({ id: 'a', kind: 'recorded', label: 'x' });
    state().show({ id: 'a', kind: 'recorded', label: 'x' });
    expect(state().token).toBe(before + 2);
  });

  it('новая запись заменяет предыдущую', () => {
    state().show({ id: 'a', kind: 'recorded', label: 'x' });
    state().show({ id: 'b', kind: 'recorded', label: 'y' });
    expect(state().entry?.id).toBe('b');
  });

  it('запись и удаление различаются видом: от него зависит, что делает «Отменить»', () => {
    state().show({ id: 'a', kind: 'deleted', label: 'Продукты' });
    expect(state().entry?.kind).toBe('deleted');
    state().show({ id: 'b', kind: 'recorded', label: 'Кафе' });
    expect(state().entry?.kind).toBe('recorded');
  });
});
