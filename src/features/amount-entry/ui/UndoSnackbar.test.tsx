import { AccessibilityInfo, Text } from 'react-native';
import { act } from 'react-test-renderer';

import { UNDO_MS, useUndoStore } from '../model/undoStore';
import { pressable, render, tap } from './testUtils';
import { UndoSnackbar } from './UndoSnackbar';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => useUndoStore.getState().dismiss());
  jest.useRealTimers();
});

describe('UndoSnackbar', () => {
  it('без записи ничего не рисует', () => {
    const tree = render(<UndoSnackbar onUndo={jest.fn()} />);
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });

  it('после записи показывает «Записано» и «Отменить»', () => {
    const tree = render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: '−1 240 ₽ в Продукты' }));
    const all = tree.root.findAllByType(Text).map((n) => String(n.props.children));
    expect(all).toEqual(['Записано', 'Отменить']);
    expect(tree.root.findAllByType(Text)[0]!.props.accessibilityLabel).toBe('Записано: −1 240 ₽ в Продукты');
    expect(() => pressable(tree, 'Отменить запись')).not.toThrow();
  });

  it('запись озвучивается скринридером', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    try {
      render(<UndoSnackbar onUndo={jest.fn()} />);
      act(() => useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: '−1 240 ₽ в Продукты' }));
      expect(announce).toHaveBeenCalledWith('Записано: −1 240 ₽ в Продукты');
    } finally {
      announce.mockRestore();
    }
  });

  it('панель не скрывает кнопку от VoiceOver: у предков «Записано» нет accessible', () => {
    const tree = render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: 'x' }));
    const accessibleAncestors: unknown[] = [];
    for (let node = tree.root.findAllByType(Text)[0]!.parent; node; node = node.parent) {
      if (node.props.accessible) accessibleAncestors.push(node.type);
    }
    expect(accessibleAncestors).toEqual([]);
  });

  it('«Отменить» откатывает запись по id и закрывает панель', () => {
    const onUndo = jest.fn();
    const tree = render(<UndoSnackbar onUndo={onUndo} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: 'x' }));
    tap(tree, 'Отменить запись');
    expect(onUndo).toHaveBeenCalledWith(expect.objectContaining({ id: 'tx1', kind: 'recorded' }));
    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('через 5 секунд панель исчезает сама, отмена уже недоступна', () => {
    render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: 'x' }));
    act(() => jest.advanceTimersByTime(UNDO_MS - 1));
    expect(useUndoStore.getState().entry).not.toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(useUndoStore.getState().entry).toBeNull();
  });

  describe('рекомендованное системой время (TalkBack, «Время на действие»)', () => {
    const recommend = (value: number | Error) =>
      jest
        .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
        [value instanceof Error ? 'mockRejectedValue' : 'mockResolvedValue'](value as never);
    const showAndSettle = async () => {
      render(<UndoSnackbar onUndo={jest.fn()} />);
      await act(async () => {
        useUndoStore.getState().show({ id: 'tx1', kind: 'recorded', label: 'x' });
      });
    };
    afterEach(() => jest.restoreAllMocks());

    it('если система рекомендует больше, панель живёт столько, сколько рекомендовано', async () => {
      recommend(15_000);
      await showAndSettle();
      act(() => jest.advanceTimersByTime(UNDO_MS + 1000));
      expect(useUndoStore.getState().entry).not.toBeNull();
      act(() => jest.advanceTimersByTime(15_000 - UNDO_MS - 1000 - 1));
      expect(useUndoStore.getState().entry).not.toBeNull();
      act(() => jest.advanceTimersByTime(1));
      expect(useUndoStore.getState().entry).toBeNull();
    });

    it('рекомендация не больше 5 секунд не сокращает и не продлевает', async () => {
      recommend(2000);
      await showAndSettle();
      act(() => jest.advanceTimersByTime(UNDO_MS - 1));
      expect(useUndoStore.getState().entry).not.toBeNull();
      act(() => jest.advanceTimersByTime(1));
      expect(useUndoStore.getState().entry).toBeNull();
    });

    it('система не ответила (ошибка): остаются обычные 5 секунд', async () => {
      recommend(new Error('нет'));
      await showAndSettle();
      act(() => jest.advanceTimersByTime(UNDO_MS));
      expect(useUndoStore.getState().entry).toBeNull();
    });

    it('панель закрыта вручную раньше ответа системы: запоздавший ответ ничего не запускает', async () => {
      let answer!: (ms: number) => void;
      jest
        .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
        .mockReturnValue(new Promise((resolve) => (answer = resolve)));
      render(<UndoSnackbar onUndo={jest.fn()} />);
      act(() => useUndoStore.getState().show({ id: 'a', kind: 'recorded', label: 'x' }));
      act(() => useUndoStore.getState().dismiss());
      await act(async () => answer(20_000));
      act(() => useUndoStore.getState().show({ id: 'b', kind: 'recorded', label: 'y' }));
      // новая запись получает свой отсчёт, старый ответ на неё не влияет
      act(() => jest.advanceTimersByTime(UNDO_MS));
      expect(useUndoStore.getState().entry).toBeNull();
    });
  });

  it('новая запись перезапускает отсчёт', () => {
    render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'a', kind: 'recorded', label: 'x' }));
    act(() => jest.advanceTimersByTime(4000));
    act(() => useUndoStore.getState().show({ id: 'b', kind: 'recorded', label: 'y' }));
    act(() => jest.advanceTimersByTime(4000));
    expect(useUndoStore.getState().entry?.id).toBe('b');
    act(() => jest.advanceTimersByTime(1000));
    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('удалённое: «Удалено · Отменить»; кнопка возвращает операцию и отдаёт запись целиком', () => {
    const onUndo = jest.fn();
    const tree = render(<UndoSnackbar onUndo={onUndo} />);
    act(() => useUndoStore.getState().show({ id: 'tx9', kind: 'deleted', label: 'Продукты, 1 240 рублей' }));
    expect(tree.root.findAllByType(Text).map((n) => String(n.props.children))).toEqual(['Удалено', 'Отменить']);
    tap(tree, 'Вернуть операцию');
    expect(onUndo).toHaveBeenCalledWith({ id: 'tx9', kind: 'deleted', label: 'Продукты, 1 240 рублей' });
    expect(useUndoStore.getState().entry).toBeNull();
  });
});
