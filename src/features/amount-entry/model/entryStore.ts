import { create } from 'zustand';

import { type AmountKey, pressKey } from '@/shared/lib/amount-input';

import type { DateKey } from '@/shared/lib/period';

import type { DayOffset, EntryEdit, EntrySession } from './session';

interface EntryState {
  /** Открытая шторка: что записываем. null — шторка закрыта. */
  session: EntrySession | null;
  /** Набранное выражение («1000+240»). */
  expression: string;
  dayOffset: DayOffset;
  note: string;
  /** Выбранные теги (id). */
  tagIds: string[];
  /** Правка существующей операции: id, дата и сегодня; null — обычная запись новой. */
  edit: EntryEdit | null;
  open: (session: EntrySession, edit?: EntryEdit & { expression: string; note: string; tagIds: string[] }) => void;
  close: () => void;
  press: (key: AmountKey) => void;
  setExpression: (expression: string) => void;
  setDayOffset: (dayOffset: DayOffset) => void;
  setNote: (note: string) => void;
  setTagIds: (tagIds: string[]) => void;
  /** Сменить дату правимой операции (календарь); при записи новой не действует. */
  setEditDate: (date: DateKey) => void;
  /** Заменить счета и категорию, не трогая сумму, комментарий и правку; вид операции (расход, доход, перевод) не меняется. */
  retarget: (session: EntrySession) => void;
}

const closed: Pick<EntryState, 'session' | 'expression' | 'dayOffset' | 'note' | 'tagIds' | 'edit'> = {
  session: null,
  expression: '',
  dayOffset: 0,
  note: '',
  tagIds: [],
  edit: null,
};

export const useEntryStore = create<EntryState>((set) => ({
  ...closed,
  open: (session, edit) =>
    set({
      session,
      expression: edit?.expression ?? '',
      dayOffset: 0,
      note: edit?.note ?? '',
      tagIds: edit ? [...edit.tagIds] : [],
      edit: edit ? { id: edit.id, date: edit.date, today: edit.today } : null,
    }),
  close: () => set(closed),
  press: (key) => set((state) => (state.session ? { expression: pressKey(state.expression, key) } : state)),
  setExpression: (expression) => set((state) => (state.session ? { expression } : state)),
  setDayOffset: (dayOffset) => set((state) => (state.session ? { dayOffset } : state)),
  setNote: (note) => set((state) => (state.session ? { note } : state)),
  setTagIds: (tagIds) => set((state) => (state.session ? { tagIds } : state)),
  setEditDate: (date) => set((state) => (state.edit ? { edit: { ...state.edit, date } } : state)),
  retarget: (session) => set((state) => (state.session?.type === session.type ? { session } : state)),
}));
