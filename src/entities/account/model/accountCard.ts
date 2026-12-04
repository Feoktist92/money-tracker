import { and, eq, ne } from 'drizzle-orm';

import { accounts } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';

/**
 * Запоминает, что карта с этими последними цифрами относится к счёту (по ней импорт выписки сам выберет счёт).
 * У других счетов та же карта снимается: действует последний выбор.
 */
export async function rememberAccountCard(db: Db, accountId: string, last4: string): Promise<void> {
  if (!/^\d{4}$/.test(last4)) throw new RangeError(`Ожидались четыре цифры карты: ${last4}`);
  await db
    .update(accounts)
    .set({ cardLast4: null })
    .where(and(eq(accounts.cardLast4, last4), ne(accounts.id, accountId)));
  await db.update(accounts).set({ cardLast4: last4 }).where(eq(accounts.id, accountId));
}
