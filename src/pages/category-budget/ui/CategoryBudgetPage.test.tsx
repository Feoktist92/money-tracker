import { eq } from 'drizzle-orm';
import { useLocalSearchParams } from 'expo-router';
import { Alert, Text, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { setSetting } from '@/entities/settings';
import { db } from '@/shared/db/client';
import { categories, limitOverrides, settings, transactions } from '@/shared/db/schema';
import { insertTestTransaction, seededIds } from '@/shared/db/testing';
import { periodOf, periodTitle, shiftPeriod } from '@/shared/lib/period';

import { offsetFromBack } from '../model/useCategoryBudget';
import { CategoryBudgetPage } from './CategoryBudgetPage';

// База — настоящая (better-sqlite3 в памяти с миграциями приложения); клиент приложения подменён ею
jest.mock('@/shared/db/client', () => ({ db: jest.requireActual('@/shared/db/testing').createTestDb() }));
// Слушатель изменений базы — нативный; счётчик версий в тесте двигаем вручную
let mockVersion = 0;
jest.mock('@/shared/db/useDataVersion', () => ({ useDataVersion: () => mockVersion }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
const { router } = jest.requireMock('expo-router') as {
  router: { back: jest.Mock; push: jest.Mock; replace: jest.Mock; canGoBack: jest.Mock };
};

const NB = '\u00A0';
// Дата зафиксирована: 1-е число месяца — граница периода, а «сегодня» из часов не уезжает в другой период посреди прогона
const NOW = new Date(2026, 11, 1, 10);
const today = '2026-12-01';
const period = periodOf(today, 1);
const previous = shiftPeriod(period, -1);
const title = (p: string) => periodTitle(p, 1, today);
// настоящие часы нужны всему, кроме Date: таймеры, микрозадачи и кадры работают как обычно
const REAL = [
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
] as const;

let ids: Awaited<ReturnType<typeof seededIds>>;
let foodId: string;

beforeAll(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: [...REAL] });
  ids = await seededIds(db);
  foodId = ids.category['Продукты']!;
});
afterAll(() => jest.useRealTimers());

beforeEach(async () => {
  await db.delete(transactions);
  await db.delete(limitOverrides);
  await db.delete(settings);
  await db
    .update(categories)
    .set({ monthlyLimit: 500_000, carryMode: 'none', carryStart: null })
    .where(eq(categories.id, foodId));
  // прошлый период: потрачено 4 400 ₽ (остаток 600 ₽); текущий: 1 200 ₽ сегодня
  spend('2026-11-05', 440_000, 'Молоко');
  spend(today, 120_000, 'Пятёрочка');
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: foodId });
  router.back.mockClear();
  router.push.mockClear();
  router.replace.mockClear();
  router.canGoBack.mockReturnValue(true);
});

function spend(date: string, amount: number, note: string) {
  return insertTestTransaction(db, {
    type: 'expense',
    amount,
    date,
    note,
    fromAccountId: ids.account['Основная']!,
    categoryId: foodId,
  });
}

const mounted: ReturnType<typeof create>[] = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((tree) => tree.unmount()));
  jest.restoreAllMocks();
});

const element = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 28, left: 0, right: 0, bottom: 0 },
    }}
  >
    <CategoryBudgetPage />
  </SafeAreaProvider>
);

async function mount() {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(element());
  });
  mounted.push(tree);
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const input = (label: string) =>
    tree.root.findAllByType(TextInput).find((n) => n.props.accessibilityLabel === label)!;
  /** База изменилась: счётчик версий растёт, страница перечитывает данные. */
  const refresh = async () => {
    mockVersion += 1;
    await act(async () => tree.update(element()));
  };
  return { tree, texts, button, input, refresh };
}

describe('CategoryBudgetPage', () => {
  it('имя категории, выбранный месяц и расчёт: лимит, потрачено, осталось', async () => {
    const { texts } = await mount();
    const all = texts();
    expect(all).toEqual(expect.arrayContaining(['Продукты', title(period), 'Лимит', `5${NB}000${NB}₽`]));
    expect(all).toEqual(expect.arrayContaining(['Потрачено', `1${NB}200${NB}₽`, 'Осталось', `3${NB}800${NB}₽`]));
  });

  it('операции месяца: строки категории с комментарием и итогом; операции прошлого месяца не попадают', async () => {
    const { texts } = await mount();
    expect(texts()).toEqual(expect.arrayContaining(['Основная · Пятёрочка', `1 · 1${NB}200${NB}₽`]));
    expect(texts()).not.toContain('Основная · Молоко');
  });

  it('стрелка «назад» показывает прошлый месяц: его операции и расчёт; «вперёд» на текущем недоступна', async () => {
    const { texts, button } = await mount();
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
    await act(async () => button('Предыдущий период')!.props.onPress());
    const all = texts();
    expect(all).toContain(title(previous));
    expect(all).toContain('Основная · Молоко');
    expect(all).not.toContain('Основная · Пятёрочка');
    expect(all).toEqual(expect.arrayContaining(['Осталось', `600${NB}₽`]));
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: false });
  });

  it('новый общий лимит записывается в базу и меняет расчёт', async () => {
    const { texts, input, button, refresh } = await mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText('8 000'));
    await act(async () => button('Сохранить лимит')!.props.onPress());
    expect((await db.select().from(categories).where(eq(categories.id, foodId)).get())?.monthlyLimit).toBe(800_000);
    await refresh();
    expect(texts()).toEqual(expect.arrayContaining(['Осталось', `6${NB}800${NB}₽`]));
  });

  it('лимит только на этот месяц: пишется в limit_overrides, «Сбросить» снимает', async () => {
    const { texts, input, button, refresh } = await mount();
    act(() => input(`Только на ${title(period).toLowerCase()}, ₽`).props.onChangeText('3000'));
    await act(async () => button('Сохранить на месяц')!.props.onPress());
    const saved = await db.select().from(limitOverrides).all();
    expect(saved).toEqual([expect.objectContaining({ categoryId: foodId, period, amount: 300_000 })]);
    await refresh();
    expect(texts()).toEqual(expect.arrayContaining(['только на этот месяц', `3${NB}000${NB}₽`]));
    await act(async () => button('Сбросить')!.props.onPress());
    expect(await db.select().from(limitOverrides).all()).toHaveLength(0);
  });

  it('режим «Остаток»: пишется в базу, в таблице появляется прошлый месяц и перенос, расчёт учитывает его', async () => {
    const { texts, button, refresh } = await mount();
    await act(async () => button('Остаток')!.props.onPress());
    expect((await db.select().from(categories).where(eq(categories.id, foodId)).get())?.carryMode).toBe('surplus');
    await refresh();
    const all = texts();
    expect(all).toEqual(expect.arrayContaining([title(previous), title(period), '+600']));
    expect(all).toContain(
      `Перенос с ${['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][Number(previous.slice(5)) - 1]}`,
    );
    // 5 000 + 600 − 1 200
    expect(all).toEqual(expect.arrayContaining(['Доступно', `5${NB}600${NB}₽`, 'Осталось', `4${NB}400${NB}₽`]));
  });

  it('«С этого месяца» запоминает период начала переноса, «Не переносить» его сбрасывает', async () => {
    const { button, refresh } = await mount();
    await act(async () => button('Остаток и долг')!.props.onPress());
    await refresh();
    await act(async () => button('С этого месяца')!.props.onPress());
    expect(await db.select().from(categories).where(eq(categories.id, foodId)).get()).toMatchObject({
      carryMode: 'surplus_debt',
      carryStart: period,
    });
    await refresh();
    await act(async () => button('Не переносить')!.props.onPress());
    expect(await db.select().from(categories).where(eq(categories.id, foodId)).get()).toMatchObject({
      carryMode: 'none',
      carryStart: null,
    });
  });

  it('карандаш открывает форму категории', async () => {
    const { button } = await mount();
    act(() => button('Изменить категорию')!.props.onPress());
    expect(router.push).toHaveBeenCalledWith(`/categories/edit?id=${foodId}`);
  });

  it('«Назад» возвращается, а без истории уходит на главный экран', async () => {
    const { button } = await mount();
    act(() => button('Назад')!.props.onPress());
    expect(router.back).toHaveBeenCalledTimes(1);
    router.canGoBack.mockReturnValue(false);
    act(() => button('Назад')!.props.onPress());
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('нет такой категории и категория дохода: сообщение, а не пустой экран', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: 'нет-такой' });
    expect((await mount()).texts()).toContain('Такой категории нет.');
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: ids.category['Зарплата']! });
    expect((await mount()).texts()).toContain('Такой категории нет.');
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    expect((await mount()).texts()).toContain('Такой категории нет.');
  });

  it('сбой записи: предупреждение, данные прежние', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { input, button } = await mount();
    act(() => input('Лимит в месяц, ₽').props.onChangeText('8000'));
    jest.spyOn(db, 'update').mockImplementation(() => {
      throw new Error('база недоступна');
    });
    await act(async () => button('Сохранить лимит')!.props.onPress());
    expect(alert).toHaveBeenCalledWith('Не удалось сохранить', 'Попробуйте ещё раз.');
  });

  describe('начало месяца с 10-го числа', () => {
    beforeEach(async () => {
      await setSetting(db, 'monthStartDay', 10);
    });

    // 1 декабря при старте периода с 10-го — период «10 ноя – 9 дек» (ключ 2026-11); 5 ноября — период «10 окт – 9 ноя»
    it('заголовок и поле лимита месяца называют период датами, расчёт и операции — этого периода', async () => {
      const { texts, input } = await mount();
      const all = texts();
      expect(all).toContain('10 ноя – 9 дек');
      expect(all).toEqual(expect.arrayContaining(['Потрачено', `1${NB}200${NB}₽`, 'Основная · Пятёрочка']));
      expect(all).not.toContain('Основная · Молоко');
      expect(input('Только на 10 ноя – 9 дек, ₽')).toBeDefined();
    });

    it('«назад» — прошлый период с операцией 5 ноября, перенос подписан месяцем начала предыдущего периода', async () => {
      const { texts, button, refresh } = await mount();
      await act(async () => button('Остаток')!.props.onPress());
      await refresh();
      expect(texts()).toContain('Перенос с октября');
      await act(async () => button('Предыдущий период')!.props.onPress());
      const all = texts();
      expect(all).toContain('10 окт – 9 ноя');
      expect(all).toContain('Основная · Молоко');
    });

    it('лимит на этот период записывается под ключом периода (месяц начала), а не календарного месяца', async () => {
      const { input, button } = await mount();
      act(() => input('Только на 10 ноя – 9 дек, ₽').props.onChangeText('3000'));
      await act(async () => button('Сохранить на месяц')!.props.onPress());
      expect((await db.select().from(limitOverrides).all()).map((row) => row.period)).toEqual(['2026-11']);
    });
  });

  it('первое число месяца: «сегодняшняя» трата попадает в новый период, прошлый период — ноябрь', async () => {
    const { texts, button } = await mount();
    expect(texts()).toContain('Основная · Пятёрочка');
    await act(async () => button('Предыдущий период')!.props.onPress());
    expect(texts()).toEqual(expect.arrayContaining([title('2026-11'), 'Основная · Молоко']));
  });

  it('стрелка «вперёд» согласована с показанным месяцем: на текущем недоступна, в прошлом доступна', async () => {
    const { button } = await mount();
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
    await act(async () => button('Предыдущий период')!.props.onPress());
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: false });
    await act(async () => button('Следующий период')!.props.onPress());
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
  });

  describe('открытие на выбранном периоде (параметр back из отчётов)', () => {
    it('back=1 — прошлый период: его расчёт и операции, «вперёд» доступна', async () => {
      (useLocalSearchParams as jest.Mock).mockReturnValue({ id: foodId, back: '1' });
      const { texts, button } = await mount();
      const all = texts();
      expect(all).toContain(title(previous));
      expect(all).toContain('Основная · Молоко');
      expect(all).not.toContain('Основная · Пятёрочка');
      expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: false });
    });

    it('без back и с мусором в back — текущий период', async () => {
      for (const back of [undefined, '', '-1', '1.5', 'abc', '99999', ['1', '2']]) {
        (useLocalSearchParams as jest.Mock).mockReturnValue({ id: foodId, ...(back === undefined ? {} : { back }) });
        const { texts } = await mount();
        expect(texts()).toContain(title(period));
      }
    });

    it('offsetFromBack: целые от 0 до 999 — периоды назад, остальное — 0', () => {
      expect(offsetFromBack('0')).toBe(0);
      expect(offsetFromBack('3')).toBe(-3);
      expect(offsetFromBack('999')).toBe(-999);
      for (const bad of [undefined, '', '-1', '1.5', 'abc', '1000', ['1']]) expect(offsetFromBack(bad)).toBe(0);
    });
  });
});
