import { createTestDb, seededIds } from '@/shared/db/testing';

import { rememberAccountCard } from './accountCard';
import { getAccount } from './accountEdits';

async function setup() {
  const db = createTestDb();
  const ids = await seededIds(db);
  const main = ids.account['Основная'] as string;
  const savings = ids.account['Накопления'] as string;
  const card = async (id: string) => (await getAccount(db, id))?.cardLast4;
  return { db, main, savings, card };
}

describe('rememberAccountCard', () => {
  it('запоминает карту у счёта и снимает её с другого: действует последний выбор', async () => {
    const { db, main, savings, card } = await setup();
    await rememberAccountCard(db, main, '1111');
    await rememberAccountCard(db, savings, '1111');
    expect([await card(main), await card(savings)]).toEqual([null, '1111']);
  });

  it('чужие карты не трогает', async () => {
    const { db, main, savings, card } = await setup();
    await rememberAccountCard(db, main, '1111');
    await rememberAccountCard(db, savings, '2222');
    expect([await card(main), await card(savings)]).toEqual(['1111', '2222']);
  });

  it('не четыре цифры — отказ', async () => {
    const { db, main } = await setup();
    await expect(rememberAccountCard(db, main, '11')).rejects.toThrow(RangeError);
  });
});
