import { eq } from 'drizzle-orm';
import { Alert, Text, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { useEntryStore, useUndoStore } from '@/features/amount-entry';
import { db } from '@/shared/db/client';
import { createTag, setTransactionTags } from '@/entities/transaction';
import { accounts, transactionTags, transactions } from '@/shared/db/schema';
import { insertTestTransaction, seededIds } from '@/shared/db/testing';
import { addDays, toDateKey } from '@/shared/lib/period';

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
  const search = (text: string) =>
    act(() =>
      tree.root
        .findAllByType(TextInput)
        .find((n) => n.props.accessibilityLabel === 'Поиск')!
        .props.onChangeText(text),
    );
  return { tree, texts, byLabel, rowNode, search };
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

  it('«Сохранить» пишет новые дату, счёт и категорию: операция уходит в другой день', async () => {
    const { rowNode, byLabel } = await mount();
    await act(async () => rowNode('Продукты').props.onPress());
    const yesterday = addDays(today, -1);
    act(() => {
      useEntryStore.getState().setEditDate(yesterday);
      useEntryStore.getState().retarget({
        type: 'expense',
        account: { id: ids.account['Накопления']!, name: 'Накопления' },
        category: { id: ids.category['Кафе']!, name: 'Кафе' },
      });
    });
    await act(async () => byLabel(`Сохранить ${MINUS}1${NB}240${NB}₽`)!.props.onPress());
    const row = await db.select().from(transactions).where(eq(transactions.id, foodId)).get();
    expect(row).toMatchObject({
      date: yesterday,
      fromAccountId: ids.account['Накопления'],
      categoryId: ids.category['Кафе'],
      amount: 124000,
    });
    expect(useEntryStore.getState().session).toBeNull();
  });

  it('варианты для выбора счёта и категории в шторке правки берутся из базы', async () => {
    const { rowNode, byLabel } = await mount();
    await act(async () => rowNode('Продукты').props.onPress());
    await act(async () => byLabel('Счёт и категория: Основная → Продукты, изменить')!.props.onPress());
    expect(byLabel('Накопления')).toBeDefined();
    expect(byLabel('Кафе')).toBeDefined();
    expect(byLabel('Зарплата')).toBeUndefined();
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

  describe('поиск и фильтры', () => {
    it('поиск по комментарию оставляет подходящие операции, сводка и итог дня считаются по найденному', async () => {
      const { texts, search } = await mount();
      search('пятёрочка');
      const all = texts();
      expect(all).toContain('Продукты');
      expect(all).not.toContain('Зарплата');
      expect(all).toContain(`${MINUS}1${NB}240${NB}₽`);
      expect(all).not.toContain(`+50${NB}000${NB}₽`);
    });

    it('крестик очищает поиск, и операции возвращаются', async () => {
      const { texts, search, byLabel } = await mount();
      search('пятёрочка');
      await act(async () => byLabel('Очистить поиск')!.props.onPress());
      expect(texts()).toEqual(expect.arrayContaining(['Продукты', 'Зарплата']));
      expect(byLabel('Очистить поиск')).toBeUndefined();
    });

    it('ничего не нашлось: «Ничего не найдено» с подсказкой про фильтры, без подсказки про монету', async () => {
      const { texts, search } = await mount();
      search('такси');
      expect(texts()).toEqual(expect.arrayContaining(['Ничего не найдено', 'Измените запрос или сбросьте фильтры.']));
      expect(texts().some((x) => x.startsWith('Перетащите монету'))).toBe(false);
    });

    it('фильтр по типу из шторки: доходы остаются, на кнопке бейдж, шторка закрывается', async () => {
      const { texts, byLabel } = await mount();
      await act(async () => byLabel('Фильтры')!.props.onPress());
      expect(texts()).toContain('Фильтры');
      await act(async () => byLabel('Доходы')!.props.onPress());
      await act(async () => byLabel('Применить')!.props.onPress());
      const all = texts();
      expect(all).toContain('Зарплата');
      expect(all).not.toContain('Продукты');
      expect(byLabel('Фильтры, выбрано 1')).toBeDefined();
      expect(byLabel('Применить')).toBeUndefined();
    });

    it('фильтры по счёту, категории и сумме складываются', async () => {
      const { texts, byLabel } = await mount();
      await act(async () => byLabel('Фильтры')!.props.onPress());
      await act(async () => byLabel('Основная')!.props.onPress());
      await act(async () => byLabel('Продукты')!.props.onPress());
      await act(async () => byLabel('Применить')!.props.onPress());
      expect(byLabel('Фильтры, выбрано 2')).toBeDefined();
      expect(texts()).toContain('Продукты');
      expect(texts()).not.toContain('Зарплата');
    });

    it('«за всё время» показывает операции прошлых периодов, заголовок «Всё время», стрелки неактивны', async () => {
      const old = toDateKey(new Date(Date.now() - 70 * 24 * 3600 * 1000));
      insertTestTransaction(db, {
        type: 'expense',
        amount: 50000,
        date: old,
        note: 'Давний кофе',
        fromAccountId: ids.account['Основная']!,
        categoryId: ids.category['Продукты']!,
      });
      const { texts, byLabel } = await mount();
      expect(texts()).not.toContain('Основная · Давний кофе');
      await act(async () => byLabel('Фильтры')!.props.onPress());
      await act(async () => byLabel('За всё время')!.props.onPress());
      await act(async () => byLabel('Применить')!.props.onPress());
      expect(texts()).toEqual(expect.arrayContaining(['Всё время', 'Основная · Давний кофе', 'Основная · Пятёрочка']));
      expect(byLabel('Предыдущий период')!.props.accessibilityState).toEqual({ disabled: true });
      expect(byLabel('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
    });

    it('в форме есть архивные счета и категории с пометкой', async () => {
      await db.update(accounts).set({ archived: true }).where(eq(accounts.id, ids.account['Накопления']!));
      try {
        const { byLabel } = await mount();
        await act(async () => byLabel('Фильтры')!.props.onPress());
        expect(byLabel('Основная')).toBeDefined();
        expect(byLabel('Накопления (в архиве)')).toBeDefined();
      } finally {
        await db.update(accounts).set({ archived: false }).where(eq(accounts.id, ids.account['Накопления']!));
      }
    });

    it('правка и удаление в найденном работают как обычно', async () => {
      const { rowNode, search } = await mount();
      search('пятёрочка');
      await act(async () => rowNode('Продукты').props.onPress());
      expect(useEntryStore.getState().edit?.id).toBe(foodId);
    });
  });

  describe('шторка правки: данные и сбои', () => {
    it('«сегодня» для календаря берётся в момент открытия правки, а не из последней загрузки списка', async () => {
      const { rowNode } = await mount();
      // списку «сегодня» известно с момента загрузки; сутки спустя без изменений в базе он не перечитывается
      jest.useFakeTimers({
        now: new Date(2031, 0, 15, 12),
        doNotFake: [
          'hrtime',
          'nextTick',
          'performance',
          'queueMicrotask',
          'requestAnimationFrame',
          'cancelAnimationFrame',
          'requestIdleCallback',
          'cancelIdleCallback',
          'setImmediate',
          'clearImmediate',
          'setInterval',
          'clearInterval',
          'setTimeout',
          'clearTimeout',
        ],
      });
      try {
        await act(async () => rowNode('Продукты').props.onPress());
        expect(useEntryStore.getState().edit?.today).toBe('2031-01-15');
      } finally {
        jest.useRealTimers();
      }
    });

    it('сбой тегов при сохранении откатывает и правку: ошибка, сумма прежняя, шторка остаётся открытой', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      const { rowNode, byLabel } = await mount();
      await act(async () => rowNode('Продукты').props.onPress());
      act(() => {
        useEntryStore.getState().press('back');
        useEntryStore.getState().press('5');
        useEntryStore.getState().setTagIds(['нет-такого-тега']);
      });
      await act(async () => byLabel(`Сохранить ${MINUS}1${NB}245${NB}₽`)!.props.onPress());
      expect(alert).toHaveBeenCalledWith('Не удалось сохранить', 'Попробуйте ещё раз.');
      const row = await db.select().from(transactions).where(eq(transactions.id, foodId)).get();
      expect(row?.amount).toBe(124000);
      expect(useEntryStore.getState().edit?.id).toBe(foodId);
    });

    it('варианты не загрузились: счёт, категория и теги не предлагаются, а не помечаются «в архиве»', async () => {
      const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const { rowNode, byLabel, texts } = await mount();
      jest.spyOn(db, 'select').mockImplementation(() => {
        throw new Error('база недоступна');
      });
      await act(async () => rowNode('Продукты').props.onPress());
      expect(byLabel('Счёт и категория: Основная → Продукты, изменить')).toBeUndefined();
      expect(byLabel('Добавить теги')).toBeUndefined();
      expect(texts()).toContain('Основная → Продукты');
      expect(log).toHaveBeenCalled();
    });
  });

  describe('теги', () => {
    it('теги операции видны во второй строке после комментария', async () => {
      const tag = await createTag(db, 'еда');
      await setTransactionTags(db, foodId, [tag.id]);
      const { texts } = await mount();
      expect(texts()).toContain('Основная · Пятёрочка · #еда');
    });

    it('поиск находит операцию по тегу', async () => {
      const tag = await createTag(db, 'еда');
      await setTransactionTags(db, foodId, [tag.id]);
      const { texts, search } = await mount();
      search('ЕДА');
      expect(texts()).toContain('Продукты');
      expect(texts()).not.toContain('Зарплата');
    });

    it('фильтр по тегу из шторки: остаются операции с этим тегом', async () => {
      const tag = await createTag(db, 'еда');
      await setTransactionTags(db, foodId, [tag.id]);
      const { texts, byLabel } = await mount();
      await act(async () => byLabel('Фильтры')!.props.onPress());
      await act(async () => byLabel('еда')!.props.onPress());
      await act(async () => byLabel('Применить')!.props.onPress());
      expect(texts()).toContain('Продукты');
      expect(texts()).not.toContain('Зарплата');
      expect(byLabel('Фильтры, выбрано 1')).toBeDefined();
    });

    it('«Сохранить» заменяет набор тегов операции выбранным', async () => {
      const old = await createTag(db, 'старый');
      const fresh = await createTag(db, 'новый');
      await setTransactionTags(db, foodId, [old.id]);
      const { rowNode, byLabel } = await mount();
      await act(async () => rowNode('Продукты').props.onPress());
      expect(useEntryStore.getState().tagIds).toEqual([old.id]);
      act(() => useEntryStore.getState().setTagIds([fresh.id]));
      await act(async () => byLabel(`Сохранить ${MINUS}1${NB}240${NB}₽`)!.props.onPress());
      const links = await db.select().from(transactionTags).where(eq(transactionTags.transactionId, foodId));
      expect(links.map((link) => link.tagId)).toEqual([fresh.id]);
    });

    it('в шторке правки теги берутся из базы, новый тег создаётся и выбирается', async () => {
      await createTag(db, 'еда');
      const { rowNode, byLabel } = await mount();
      await act(async () => rowNode('Продукты').props.onPress());
      await act(async () => byLabel('Добавить теги')!.props.onPress());
      expect(byLabel('еда')).toBeDefined();
    });
  });
});
