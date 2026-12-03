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

const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name, 'ru');

/** Все теги по алфавиту. */
export async function listTags(db: Db): Promise<Tag[]> {
  const rows = await db.select({ id: tags.id, name: tags.name }).from(tags);
  return rows.sort(byName);
}

/**
 * Создаёт тег; если такой уже есть (без учёта регистра) — возвращает существующий, второго не появится.
 * Бросает RangeError на пустом или слишком длинном названии.
 */
export async function createTag(db: Db, rawName: string): Promise<Tag> {
  const check = checkTagName(rawName);
  if (!check.ok) throw new RangeError(check.error);
  const lower = check.name.toLowerCase();
  const existing = (await listTags(db)).find((tag) => tag.name.toLowerCase() === lower);
  if (existing) return existing;
  const id = newId();
  await db.insert(tags).values({ id, name: check.name });
  return { id, name: check.name };
}

/** Заменяет набор тегов операции выбранным (повторы игнорируются); пустой набор снимает все теги. */
export async function setTransactionTags(db: Db, transactionId: string, tagIds: readonly string[]): Promise<void> {
  const unique = [...new Set(tagIds)];
  db.transaction((tx) => {
    tx.delete(transactionTags).where(eq(transactionTags.transactionId, transactionId)).run();
    if (unique.length > 0) {
      tx.insert(transactionTags)
        .values(unique.map((tagId) => ({ transactionId, tagId })))
        .run();
    }
  });
}
