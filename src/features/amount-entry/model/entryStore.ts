import { create } from 'zustand';

import { type AmountKey, pressKey } from '@/shared/lib/amount-input';

import type { DayOffset, EntryEdit, EntrySession } from './session';

interface EntryState {
  /** Открытая шторка: что записываем. null — шторка закрыта. */
  session: EntrySession | null;
  /** Набранное выражение («1000+240»). */
  expression: string;
  dayOffset: DayOffset;
  note: string;
  /** Правка существующей операции: id и подпись даты; null — обычная запись новой. */
  edit: EntryEdit | null;
  open: (session: EntrySession, edit?: EntryEdit & { expression: string; note: string }) => void;
  close: () => void;
  press: (key: AmountKey) => void;
  setExpression: (expression: string) => void;
  setDayOffset: (dayOffset: DayOffset) => void;
  setNote: (note: string) => void;
}

const closed = { session: null, expression: '', dayOffset: 0, note: '', edit: null } as const;

export const useEntryStore = create<EntryState>((set) => ({
  ...closed,
  open: (session, edit) =>
    set({
      session,
      expression: edit?.expression ?? '',
      dayOffset: 0,
      note: edit?.note ?? '',
      edit: edit ? { id: edit.id, dateLabel: edit.dateLabel } : null,
    }),
  close: () => set(closed),
  press: (key) => set((state) => (state.session ? { expression: pressKey(state.expression, key) } : state)),
  setExpression: (expression) => set((state) => (state.session ? { expression } : state)),
  setDayOffset: (dayOffset) => set((state) => (state.session ? { dayOffset } : state)),
  setNote: (note) => set((state) => (state.session ? { note } : state)),
}));
