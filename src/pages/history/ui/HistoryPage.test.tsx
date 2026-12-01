import { eq } from 'drizzle-orm';
import { Alert, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { useEntryStore, useUndoStore } from '@/features/amount-entry';
import { db } from '@/shared/db/client';
import { transactions } from '@/shared/db/schema';
import { insertTestTransaction, seededIds } from '@/shared/db/testing';
import { toDateKey } from '@/shared/lib/period';

import { HistoryPage } from './HistoryPage';

// База — настоящая (better-sqlite3 в памяти с миграциями приложения); клиент приложения подменён ею
jest.mock('@/shared/db/client', () => ({ db: jest.requireActual('@/shared/db/testing').createTestDb() }));
// Слушатель изменений базы — нативный; счётчик версий в тесте двигаем вручную
let mockVersion = 0;
jest.mock('@/shared/db/useDataVersion', () => ({ useDataVersion: () => mockVersion }));

const NB = '\u00A0';
const MINUS = '−';
const today = toDateKey(new Date());

let ids: Awaited<ReturnType<typeof seededIds>>;
let foodId: string;
let salaryId: string;

beforeAll(async () => {
  ids = await seededIds(db);
});

// Каждый тест начинает с одних и тех же двух сегодняшних операций: порядок тестов ни на что не влияет
beforeEach(async () => {
  await db.delete(transactions);
  foodId = insertTestTransaction(db, {
    type: 'expense',
    amount: 124000,
    date: today,
    note: 'Пятёрочка',
    fromAccountId: ids.account['Основная']!,
    categoryId: ids.category['Продукты']!,
  });
  salaryId = insertTestTransaction(db, {
    type: 'income',
    amount: 5_000_000,
    date: today,
    toAccountId: ids.account['Основная']!,
    categoryId: ids.category['Зарплата']!,
  });
});

const mounted: ReturnType<typeof create>[] = [];

afterEach(() => {
  act(() => {
    // деревья размонтируются: список после теста не должен перерисовываться вне act
    mounted.splice(0).forEach((tree) => tree.unmount());
    useEntryStore.getState().close();
    useUndoStore.getState().dismiss();
  });
  jest.restoreAllMocks();
});

async function mount() {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 28, left: 0, right: 0, bottom: 0 },
        }}
      >
        <HistoryPage />
      </SafeAreaProvider>,
    );
  });
  mounted.push(tree);
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  const byLabel = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const rowNode = (title: string) =>
    tree.root.findAll(
      (n) =>
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith(`${title}, Основная`) &&
        typeof n.props.onPress === 'function',
    )[0]!;
  return { tree, texts, byLabel, rowNode };
}

describe('HistoryPage', () => {
  it('сегодняшние операции: сводка периода, заголовок дня с итогом, строки', async () => {
    const { texts } = await mount();
    const all = texts();
    expect(all).toEqual(expect.arrayContaining(['Расходы', 'Доходы', `${MINUS}1${NB}240${NB}₽`, `+50${NB}000${NB}₽`]));
    expect(all.some((x) => x.startsWith('Сегодня, '))).toBe(true);
    expect(all).toEqual(expect.arrayContaining(['Продукты', 'Основная · Пятёрочка', 'Зарплата']));
    expect(all).toContain(`+48${NB}760${NB}₽`);
  });

  it('нажатие на строку открывает шторку правки с текущей суммой и комментарием', async () => {
    const { rowNode, texts } = await mount();
    await act(async () => rowNode('Продукты').props.onPress());
    expect(useEntryStore.getState()).toMatchObject({ expression: '1240', note: 'Пятёрочка', edit: { id: foodId } });
    expect(texts()).toEqual(expect.arrayContaining(['Основная → Продукты', `Сохранить ${MINUS}1${NB}240${NB}₽`]));
  });

  it('«Сохранить» обновляет сумму и комментарий в базе и закрывает шторку', async () => {
    const { rowNode, byLabel } = await mount();
    await act(async () => rowNode('Продукты').props.onPress());
    act(() => {
      useEntryStore.getState().press('back');
      useEntryStore.getState().press('5');
      useEntryStore.getState().setNote('Магнит');
    });
    await act(async () => byLabel(`Сохранить ${MINUS}1${NB}245${NB}₽`)!.props.onPress());
    const row = await db.select().from(transactions).where(eq(transactions.id, foodId)).get();
    expect(row).toMatchObject({ amount: 124500, note: 'Магнит', date: today });
    expect(useEntryStore.getState().session).toBeNull();
  });

  it('удалена в другом месте, пока шторка была открыта: «Операция уже удалена», шторка закрывается', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { rowNode, byLabel } = await mount();
    await act(async () => rowNode('Зарплата').props.onPress());
    await db.update(transactions).set({ deletedAt: Date.now() }).where(eq(transactions.id, salaryId));
    act(() => useEntryStore.getState().press('back'));
    await act(async () => byLabel(`Сохранить +5${NB}000${NB}₽`)!.props.onPress());
    expect(useEntryStore.getState().session).toBeNull();
    expect(alert).toHaveBeenCalled();
  });

  it('«Сохранить» не закрывает шторку, которую успели открыть для другой операции', async () => {
    const { rowNode, byLabel } = await mount();
    await act(async () => rowNode('Продукты').props.onPress());
    await act(async () => {
      byLabel(`Сохранить ${MINUS}1${NB}240${NB}₽`)!.props.onPress();
      rowNode('Зарплата').props.onPress();
    });
    expect(useEntryStore.getState().edit?.id).toBe(salaryId);
  });

  it('удаление: операция скрывается, снекбар «Удалено» предлагает вернуть, возврат восстанавливает', async () => {
    const { byLabel } = await mount();
    await act(async () => byLabel('Удалить: Продукты')!.props.onPress());
    expect(useUndoStore.getState().entry).toMatchObject({ id: foodId, kind: 'deleted' });
    const hidden = await db.select().from(transactions).where(eq(transactions.id, foodId)).get();
    expect(hidden?.deletedAt).not.toBeNull();
    mockVersion += 1;
    const again = await mount();
    expect(again.texts()).not.toContain('Продукты');
    const { restoreTransaction } = jest.requireActual('@/entities/transaction');
    await restoreTransaction(db, useUndoStore.getState().entry!.id);
    mockVersion += 1;
    expect((await mount()).texts()).toContain('Продукты');
  });

  it('стрелка «назад» показывает прошлый период (пустой), «вперёд» возвращает текущий', async () => {
    const { byLabel, texts } = await mount();
    await act(async () => byLabel('Предыдущий период')!.props.onPress());
    expect(texts()).toContain('В этом периоде операций нет');
    expect(texts().some((x) => x.startsWith('Перетащите монету'))).toBe(false);
    expect(byLabel('Следующий период')!.props.accessibilityState).toEqual({ disabled: false });
    await act(async () => byLabel('Следующий период')!.props.onPress());
    expect(texts()).toContain('Продукты');
    expect(byLabel('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
  });

  it('текущий период без операций: подсказка, как записать расход', async () => {
    await db.delete(transactions);
    const { texts } = await mount();
    expect(texts()).toEqual(
      expect.arrayContaining(['В этом периоде операций нет', expect.stringMatching(/^Перетащите монету/)]),
    );
  });

  it('база не читается: сообщение об ошибке вместо пустого экрана', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(db, 'select').mockImplementation(() => {
      throw new Error('база недоступна');
    });
    const { texts } = await mount();
    expect(texts()).toContain('Не удалось загрузить операции. Закройте приложение и откройте снова.');
    expect(log).toHaveBeenCalled();
  });
});
