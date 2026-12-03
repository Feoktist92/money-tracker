import { useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';

import {
  createTag,
  type HistoryRow,
  setTransactionTags,
  softDeleteTransaction,
  updateTransaction,
} from '@/entities/transaction';
import { buildPatch, type EntryDraft, useEntryStore, useUndoStore } from '@/features/amount-entry';
import { db } from '@/shared/db/client';
import type { DateKey } from '@/shared/lib/period';
import { rowView } from '@/widgets/history-list';

import { editFromRow, sessionFromRow } from './historySession';

/** Действия над строкой истории: правка суммы и комментария через шторку, удаление с отменой. */
export function useHistoryActions(today: DateKey | undefined) {
  // Повторное «Сохранить» или «Удалить», пока запись идёт, не должно сработать дважды
  const busy = useRef(false);
  const todayRef = useRef(today);
  useEffect(() => {
    todayRef.current = today;
  }, [today]);

  const open = useCallback((row: HistoryRow) => {
    const session = sessionFromRow(row);
    if (!session) {
      Alert.alert('Операцию нельзя изменить', 'Счёт или категория этой операции не найдены.');
      return;
    }
    useEntryStore.getState().open(session, editFromRow(row, todayRef.current ?? row.date));
  }, []);

  const save = useCallback(async (draft: EntryDraft) => {
    if (!draft.editId || busy.current) return;
    busy.current = true;
    try {
      const updated = await updateTransaction(db, draft.editId, buildPatch(draft));
      if (updated) await setTransactionTags(db, draft.editId, draft.tagIds);
      if (!updated) Alert.alert('Операция уже удалена', 'Изменения не сохранены.');
      // За время записи шторку могли закрыть или открыть для другой операции — чужую не закрываем
      const { edit, close } = useEntryStore.getState();
      if (edit?.id === draft.editId) close();
    } catch {
      Alert.alert('Не удалось сохранить', 'Попробуйте ещё раз.');
    } finally {
      busy.current = false;
    }
  }, []);

  const remove = useCallback(async (row: HistoryRow) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await softDeleteTransaction(db, row.id);
      useUndoStore
        .getState()
        .show({ id: row.id, kind: 'deleted', label: rowView(row, todayRef.current ?? row.date).label });
    } catch {
      Alert.alert('Не удалось удалить', 'Попробуйте ещё раз.');
    } finally {
      busy.current = false;
    }
  }, []);

  const addTag = useCallback((name: string) => createTag(db, name), []);

  return { open, save, remove, addTag };
}
