import { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { listAccounts } from '@/entities/account';
import { listCategories } from '@/entities/category';
import { listRules } from '@/entities/rule';
import { undoImport } from '@/entities/transaction';
import {
  type CategoryOption,
  EMPTY_STATE,
  previewRows,
  type PreviewState,
  selection,
} from '@/features/statement-import';
import { db } from '@/shared/db/client';
import type { Account } from '@/shared/db/types';
import {
  type ImportRule,
  ozonCard,
  ozonPresets,
  parseOzonStatement,
  type Statement,
  StatementError,
} from '@/shared/lib/bankStatement';
import { pickFile } from '@/shared/lib/files';
import { PdfError, readPdfPages } from '@/shared/lib/pdfText';

import { findDuplicateRows, type SavedImport, saveImport } from './saveImport';

/** Всё, что нужно предпросмотру, прочитанное из файла и базы. */
export interface Loaded {
  statement: Statement;
  accounts: Account[];
  categories: CategoryOption[];
  rules: ImportRule[];
  card: string | null;
}

export type ImportStep =
  | { step: 'start'; error?: string }
  | { step: 'reading' }
  | { step: 'preview'; loaded: Loaded }
  | { step: 'done'; saved: SavedImport; skipped: number; duplicates: number }
  | { step: 'undone'; removed: number };

/** Пауза перед разбором: чтение PDF занимает поток JS, а индикатор должен успеть появиться. */
const PAINT_MS = 50;

const message = (e: unknown): string =>
  e instanceof StatementError || e instanceof PdfError
    ? e.message
    : `Не получилось прочитать файл: ${e instanceof Error ? e.message : String(e)}`;

async function load(bytes: Uint8Array): Promise<Loaded> {
  const statement = parseOzonStatement(await readPdfPages(bytes));
  if (statement.rows.length === 0) throw new StatementError('В выписке нет операций.');
  const [accounts, expense, income] = await Promise.all([
    listAccounts(db),
    listCategories(db, 'expense'),
    listCategories(db, 'income'),
  ]);
  if (accounts.length === 0) throw new StatementError('Сначала заведите счёт: операции нужно куда-то записать.');
  return {
    statement,
    accounts,
    categories: [...expense, ...income],
    // сначала правила пользователя, потом правила банка
    rules: [...listRules(db), ...ozonPresets(statement.owner)],
    card: ozonCard(statement.rows),
  };
}

/** Счёт, у которого запомнена карта из выписки; единственный счёт выбирается сам. */
const suggestAccount = ({ accounts, card }: Loaded): string | null =>
  accounts.find((a) => card !== null && a.cardLast4 === card)?.id ??
  (accounts.length === 1 ? (accounts[0]?.id ?? null) : null);

/** Импорт выписки: выбор файла, предпросмотр, запись и отмена. */
export function useStatementImport() {
  const [current, setCurrent] = useState<ImportStep>({ step: 'start' });
  const [accountId, setAccountId] = useState<string | null>(null);
  const [state, setState] = useState<PreviewState>(EMPTY_STATE);
  const [saving, setSaving] = useState(false);
  const loaded = current.step === 'preview' ? current.loaded : null;

  const context = useMemo(
    () =>
      loaded && {
        rows: loaded.statement.rows,
        rules: loaded.rules,
        categories: loaded.categories,
        duplicates: findDuplicateRows(db, loaded.statement.rows, accountId ?? ''),
      },
    [loaded, accountId],
  );

  const pick = useCallback(async () => {
    try {
      const file = await pickFile();
      if (!file) return;
      setCurrent({ step: 'reading' });
      const bytes = await file.readBytes();
      await new Promise((resolve) => setTimeout(resolve, PAINT_MS));
      const next = await load(bytes);
      setState(EMPTY_STATE);
      setAccountId(suggestAccount(next));
      setCurrent({ step: 'preview', loaded: next });
    } catch (e) {
      setCurrent({ step: 'start', error: message(e) });
    }
  }, []);

  const confirm = useCallback(async () => {
    if (!loaded || !context || accountId === null || saving) return;
    setSaving(true);
    try {
      const rows = previewRows(context, state);
      const saved = await saveImport(db, {
        rows: loaded.statement.rows,
        accountId,
        selected: selection(rows),
        newRules: state.newRules,
        card: loaded.card,
      });
      setCurrent({
        step: 'done',
        saved,
        skipped: rows.filter((r) => r.group === 'skipped').length,
        duplicates: rows.filter((r) => r.group === 'duplicate').length + saved.duplicates,
      });
    } catch (e) {
      Alert.alert('Не удалось записать операции', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [loaded, context, accountId, state, saving]);

  const undo = useCallback(() => {
    if (current.step !== 'done') return;
    try {
      setCurrent({ step: 'undone', removed: undoImport(db, current.saved.addedIds) });
    } catch (e) {
      Alert.alert('Не удалось отменить импорт', e instanceof Error ? e.message : String(e));
    }
  }, [current]);

  return {
    current,
    context,
    state,
    setState,
    accountId,
    setAccountId,
    saving,
    /** Есть что потерять, если уйти с экрана. */
    dirty: current.step === 'preview' && (Object.keys(state.choices).length > 0 || state.newRules.length > 0),
    pick,
    confirm,
    undo,
  };
}
