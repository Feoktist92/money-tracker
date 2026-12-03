import { eq } from 'drizzle-orm';

import { tags, transactionTags } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { newId } from '@/shared/lib/id';

/** Тег операции: короткая метка («еда», «отпуск»). Теги часть операции, поэтому живут рядом с ней. */
export interface Tag {
  id: string;
  name: string;
}

export const TAG_NAME_MAX = 30;

/** Название тега как его хранят: без ведущих «#» и пробелов, внутренние пробелы одинарные. */
export function normalizeTagName(raw: string): string {
  return raw
    .replace(/^[#\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export type TagNameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Проверка названия при создании: от одного до `TAG_NAME_MAX` символов после нормализации. */
export function checkTagName(raw: string): TagNameCheck {
  const name = normalizeTagName(raw);
  if (name === '') return { ok: false, error: 'Введите название тега' };
  if (name.length > TAG_NAME_MAX) return { ok: false, error: `Не длиннее ${TAG_NAME_MAX} символов` };
  return { ok: true, name };
}

/** Порядок тегов по алфавиту без учёта регистра: в списке выбора и в строке операции. */
export const compareTagNames = (a: Tag, b: Tag): number => a.name.localeCompare(b.name, 'ru');

/** Все теги по алфавиту. */
export async function listTags(db: Db): Promise<Tag[]> {
  const rows = await db.select({ id: tags.id, name: tags.name }).from(tags);
  return rows.sort(compareTagNames);
}

// Создание тегов идёт строго по очереди: «поискать такой тег → вставить» не атомарно, а уникальность `tags.name` в
// SQLite учитывает регистр (для кириллицы NOCASE не работает), поэтому два одновременных вызова с «Еда» и «еда»
// создали бы два тега, а два с одинаковым названием — упали бы на UNIQUE. Приложение однопроцессное, очереди хватает.
let creating: Promise<unknown> = Promise.resolve();

/**
 * Создаёт тег; если такой уже есть (без учёта регистра) — возвращает существующий, второго не появится.
 * Бросает RangeError на пустом или слишком длинном названии. Одновременные вызовы выполняются по очереди.
 */
export function createTag(db: Db, rawName: string): Promise<Tag> {
  const check = checkTagName(rawName);
  if (!check.ok) return Promise.reject(new RangeError(check.error));
  const create = async (): Promise<Tag> => {
    const lower = check.name.toLowerCase();
    const existing = (await listTags(db)).find((tag) => tag.name.toLowerCase() === lower);
    if (existing) return existing;
    const id = newId();
    await db.insert(tags).values({ id, name: check.name });
    return { id, name: check.name };
  };
  const result = creating.then(create, create);
  creating = result.catch(() => undefined);
  return result;
}

/** Транзакция базы, внутри которой идёт замена тегов (то, что получает колбэк `db.transaction`). */
export type DbTransaction = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Заменяет набор тегов операции внутри уже открытой транзакции. Если набор не изменился (порядок не важен), ничего не
 * пишет: связи не пересоздаются, `created_at` у них сохраняется.
 */
export function replaceTransactionTags(tx: DbTransaction, transactionId: string, tagIds: readonly string[]): void {
  const wanted = new Set(tagIds);
  const current = tx
    .select({ tagId: transactionTags.tagId })
    .from(transactionTags)
    .where(eq(transactionTags.transactionId, transactionId))
    .all();
  if (current.length === wanted.size && current.every(({ tagId }) => wanted.has(tagId))) return;
  tx.delete(transactionTags).where(eq(transactionTags.transactionId, transactionId)).run();
  if (wanted.size > 0) {
    tx.insert(transactionTags)
      .values([...wanted].map((tagId) => ({ transactionId, tagId })))
      .run();
  }
}

/** Заменяет набор тегов операции выбранным (повторы игнорируются); пустой набор снимает все теги. */
export async function setTransactionTags(db: Db, transactionId: string, tagIds: readonly string[]): Promise<void> {
  db.transaction((tx) => replaceTransactionTags(tx, transactionId, tagIds));
}
