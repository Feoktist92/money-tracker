import { eq } from 'drizzle-orm';
import { Text } from 'react-native';
import { Circle } from 'react-native-svg';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { createTag, setTransactionTags } from '@/entities/transaction';
import { setSetting } from '@/entities/settings';
import { db } from '@/shared/db/client';
import { settings, transactionTags, transactions } from '@/shared/db/schema';
import { insertTestTransaction, seededIds } from '@/shared/db/testing';

import { ReportsPage } from './ReportsPage';

// База — настоящая (better-sqlite3 в памяти с миграциями приложения); клиент приложения подменён ею
jest.mock('@/shared/db/client', () => ({ db: jest.requireActual('@/shared/db/testing').createTestDb() }));
// Слушатель изменений базы — нативный; счётчик версий в тесте двигаем вручную
let mockVersion = 0;
jest.mock('@/shared/db/useDataVersion', () => ({ useDataVersion: () => mockVersion }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

const NB = '\u00A0';
// Дата зафиксирована: 3 декабря — идущий период; настоящие часы нужны всему, кроме Date
const NOW = new Date(2026, 11, 3, 10);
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

beforeAll(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: [...REAL] });
  ids = await seededIds(db);
});
afterAll(() => jest.useRealTimers());

function expense(date: string, amount: number, category = 'Продукты', note?: string) {
  return insertTestTransaction(db, {
    type: 'expense',
    amount,
    date,
    note,
    fromAccountId: ids.account['Основная']!,
    categoryId: ids.category[category]!,
  });
}
function income(date: string, amount: number, category = 'Зарплата') {
  return insertTestTransaction(db, {
    type: 'income',
    amount,
    date,
    toAccountId: ids.account['Основная']!,
    categoryId: ids.category[category]!,
  });
}

beforeEach(async () => {
  await db.delete(transactionTags);
  await db.delete(transactions);
  await db.delete(settings);
  router.push.mockClear();
  // декабрь (до 3-го): продукты 4 200 + кафе 1 000; тот же отрезок ноября: продукты 3 000, транспорт 500
  expense('2026-12-01', 300_000, 'Продукты');
  expense('2026-12-02', 120_000, 'Продукты');
  expense('2026-12-03', 100_000, 'Кафе');
  income('2026-12-02', 5_000_000);
  expense('2026-11-02', 300_000, 'Продукты');
  expense('2026-11-03', 50_000, 'Транспорт');
  // вторая половина ноября и прошлое: в сравнение «1–3 ноября» не входят
  expense('2026-11-20', 800_000, 'Продукты');
  expense('2026-10-15', 700_000, 'Продукты');
});

/** Окружности кольца диаграммы (толщиной 24): у значков категорий свои, более тонкие. */
const ringCircles = (tree: ReturnType<typeof create>) =>
  tree.root.findAllByType(Circle).filter((c) => c.props.strokeWidth === 24);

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
    <ReportsPage />
  </SafeAreaProvider>
);

async function mount() {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(element());
  });
  mounted.push(tree);
  const texts = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).join(''));
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const refresh = async () => {
    mockVersion += 1;
    await act(async () => tree.update(element()));
  };
  return { tree, texts, button, refresh };
}

describe('ReportsPage: расходы', () => {
  it('итог периода и сравнение с тем же отрезком прошлого: «1–3 ноября», а не с ноябрём целиком', async () => {
    const { texts } = await mount();
    const all = texts();
    expect(all).toContain('Декабрь');
    expect(all).toContain(`5${NB}200${NB}₽`);
    // 5 200 против 3 500 (1–3 ноября): на 1 700 больше, +49%
    expect(all).toContain(`На 1${NB}700${NB}₽ больше, чем 1–3 ноября (+49%)`);
    expect(all).toContain(`Доходы 50${NB}000${NB}₽`);
  });

  it('кольцо по категориям и список: по убыванию суммы, доли в сумме 100%, изменение к прошлому', async () => {
    const { texts, tree } = await mount();
    const all = texts().join('|');
    expect(all).toContain('Продукты');
    expect(all).toContain('81%');
    expect(all).toContain('Кафе');
    expect(all).toContain('19%');
    expect(all.indexOf('Продукты')).toBeLessThan(all.indexOf('Кафе'));
    // Продукты: 4 200 против 3 000
    expect(all).toContain(`+1${NB}200${NB}₽`);
    // трек и две дуги (значки категорий тоже рисуют окружности, поэтому считаем только толстые — кольца)
    expect(ringCircles(tree)).toHaveLength(3);
  });

  it('нажатие на расходную категорию открывает её экран', async () => {
    const { button } = await mount();
    const label = 'Продукты: 4 200 рублей, 81 процент, 2 операции, на 1 200 рублей больше, чем 1–3 ноября';
    act(() => button(label)!.props.onPress());
    // текущий период: back=0
    expect(router.push).toHaveBeenCalledWith(`/categories/view?id=${ids.category['Продукты']}&back=0`);
  });

  it('из прошлого периода экран категории открывается на нём: back — число периодов назад', async () => {
    const { button } = await mount();
    await act(async () => button('Предыдущий период')!.props.onPress());
    await act(async () => button('Предыдущий период')!.props.onPress());
    // октябрь: Продукты 7 000 ₽ (и ничего другого)
    const october = 'Продукты: 7 000 рублей, 100 процентов, 1 операция, на 7 000 рублей больше, чем в сентябре';
    act(() => button(october)!.props.onPress());
    expect(router.push).toHaveBeenLastCalledWith(`/categories/view?id=${ids.category['Продукты']}&back=2`);
  });

  it('число операций в карточке итога (кольцо скрыто от TalkBack, а число должно быть доступно)', async () => {
    const { texts } = await mount();
    expect(texts()).toContain('Расходы · 3 операции');
  });

  it('категория, которой в этом периоде нет, видна строкой с изменением: изменения строк сходятся с итогом', async () => {
    const { texts } = await mount();
    const all = texts().join('|');
    expect(all).toContain('Транспорт');
    expect(all).toContain('В этом периоде не было');
    expect(all).toContain(`\u2212500${NB}₽`);
    // Продукты +1 200, Кафе +1 000, Транспорт −500 = +1 700 (итог: 5 200 − 3 500)
    expect(all).toContain(`На 1${NB}700${NB}₽ больше`);
  });

  it('стрелка «назад» — ноябрь целиком против октября; «вперёд» доступна только в прошлом', async () => {
    const { texts, button } = await mount();
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: true });
    await act(async () => button('Предыдущий период')!.props.onPress());
    const all = texts();
    expect(all).toContain('Ноябрь');
    // ноябрь: 3 000 + 500 + 8 000 = 11 500; октябрь: 7 000
    expect(all).toContain(`11${NB}500${NB}₽`);
    expect(all).toContain(`На 4${NB}500${NB}₽ больше, чем в октябре (+64%)`);
    expect(button('Следующий период')!.props.accessibilityState).toEqual({ disabled: false });
  });

  it('столбцы по месяцам: шесть периодов, выбор столбца переключает период, окно не сдвигается', async () => {
    const { texts, button } = await mount();
    expect(texts()).toEqual(expect.arrayContaining(['Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']));
    const october = 'Октябрь: расходы 7 000 рублей, доходов нет';
    await act(async () => button(october)!.props.onPress());
    expect(texts()).toContain('Октябрь');
    expect(texts()).toEqual(expect.arrayContaining(['Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']));
    expect(button(october)!.props.accessibilityState).toEqual({ selected: true });
  });

  it('в давнем окне выбор столбца не сдвигает окно', async () => {
    const { texts, button } = await mount();
    // 8 шагов назад: выбран апрель 2026, окно ноябрь 2025 … апрель 2026
    for (let i = 0; i < 8; i += 1) await act(async () => button('Предыдущий период')!.props.onPress());
    const window = ['Ноя', 'Дек', 'Янв', 'Фев', 'Мар', 'Апр'];
    expect(texts()).toEqual(expect.arrayContaining(window));
    const january = 'Январь: операций нет';
    expect(button(january)).toBeDefined();
    await act(async () => button(january)!.props.onPress());
    expect(texts()).toContain('Январь');
    expect(texts()).toEqual(expect.arrayContaining(window));
    expect(button(january)!.props.accessibilityState).toEqual({ selected: true });
    // а стрелка снова ведёт по правилу окна: назад — окно заканчивается выбранным периодом
    await act(async () => button('Предыдущий период')!.props.onPress());
    expect(texts()).toContain('Декабрь 2025');
  });

  it('смена вида на «Доходы»: свой итог, свои категории, без перехода на экран категории', async () => {
    const { tree, texts, button } = await mount();
    await act(async () => button('Доходы')!.props.onPress());
    const all = texts();
    expect(all).toContain(`50${NB}000${NB}₽`);
    expect(all).toContain('Зарплата');
    expect(all).toContain(`Расходы 5${NB}200${NB}₽`);
    expect(all).not.toContain('Продукты');
    // у доходной категории экрана нет: строка не кнопка
    const pressable = tree.root.findAll(
      (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('Зарплата'),
    );
    expect(pressable).toHaveLength(0);
  });

  it('пустой период: сообщение, итог нулевой, столбцы остаются', async () => {
    const { texts, button } = await mount();
    for (let i = 0; i < 12; i += 1) await act(async () => button('Предыдущий период')!.props.onPress());
    const all = texts();
    expect(all).toContain('В этом периоде нет расходов');
    expect(all).toContain(`0${NB}₽`);
    expect(all).toContain('По месяцам');
  });

  it('итог 0 при ненулевом прошлом: пустое состояние, изменение к прошлому и список исчезнувших категорий', async () => {
    await db.delete(transactions);
    expense('2026-11-02', 300_000, 'Продукты');
    expense('2026-11-03', 50_000, 'Транспорт');
    const { texts } = await mount();
    const all = texts().join('|');
    expect(all).toContain('В этом периоде нет расходов');
    expect(all).toContain(`На 3${NB}500${NB}₽ меньше, чем 1–3 ноября (\u2212100%)`);
    expect(all).toContain('Продукты');
    expect(all).toContain('Транспорт');
    expect(all).toContain('В этом периоде не было');
  });

  it('больше пяти категорий: пять сегментов и «Остальные» на кольце, все категории в списке', async () => {
    for (const name of ['Дом и ЖКХ', 'Одежда', 'Транспорт', 'Развлечения']) expense('2026-12-02', 10_000, name);
    const { tree, texts } = await mount();
    // пять категорий отдельно + «Остальные» + трек
    expect(ringCircles(tree)).toHaveLength(1 + 6);
    for (const name of ['Продукты', 'Кафе', 'Дом и ЖКХ', 'Одежда', 'Транспорт', 'Развлечения']) {
      expect(texts().join('|')).toContain(name);
    }
  });

  it('удалённая операция не считается, изменение базы обновляет отчёт', async () => {
    const { texts, refresh } = await mount();
    const row = await db.select().from(transactions).where(eq(transactions.amount, 120_000)).get();
    await db.update(transactions).set({ deletedAt: Date.now() }).where(eq(transactions.id, row!.id));
    await refresh();
    expect(texts()).toContain(`4${NB}000${NB}₽`);
  });
});

describe('ReportsPage: теги', () => {
  it('раздел скрыт, пока нет ни одного тега', async () => {
    const { texts } = await mount();
    expect(texts()).not.toContain('По тегам');
  });

  it('только «Без тега» (настоящих тегов за период нет): раздел скрыт', async () => {
    const tag = await createTag(db, 'еда');
    // тег есть, но у операций выбранного периода его нет
    const october = await db.select().from(transactions).where(eq(transactions.date, '2026-10-15')).get();
    await setTransactionTags(db, october!.id, [tag.id]);
    const { texts } = await mount();
    expect(texts()).not.toContain('По тегам');
  });

  it('теги периода и «Без тега»: суммы и доли от общего итога', async () => {
    const tag = await createTag(db, 'еда');
    const first = await db.select().from(transactions).where(eq(transactions.amount, 300_000)).all();
    const inDecember = first.find((row) => row.date === '2026-12-01')!;
    await setTransactionTags(db, inDecember.id, [tag.id]);
    const { texts } = await mount();
    const all = texts().join('|');
    expect(all).toContain('По тегам');
    expect(all).toContain('#еда');
    expect(all).toContain('Без тега');
    // 3 000 из 5 200 — 58%
    expect(all).toContain('58%');
    expect(all).toContain('Операция с несколькими тегами входит в каждый из них');
  });
});

describe('ReportsPage: начало месяца с 10-го числа', () => {
  it('сравнение «до того же дня» через границу календарного месяца: 3 декабря — 24-й день периода с 10 ноября', async () => {
    await setSetting(db, 'monthStartDay', 10);
    await db.delete(transactions);
    // период «10 ноя – 9 дек» идёт 24-й день (10 ноября … 3 декабря), прошлый — «10 окт – 9 ноя»: первые 24 дня до 2 ноября
    expense('2026-11-12', 200_000, 'Продукты'); // в текущем
    expense('2026-12-03', 100_000, 'Продукты'); // в текущем
    expense('2026-10-12', 150_000, 'Продукты'); // тот же отрезок прошлого
    expense('2026-11-05', 900_000, 'Продукты'); // позже отрезка прошлого периода: в сравнение не входит
    const { texts } = await mount();
    const all = texts();
    expect(all).toContain('10 ноя – 9 дек');
    expect(all).toContain(`3${NB}000${NB}₽`);
    // отрезок прошлого периода: 10 октября … 2 ноября (24 дня); 5 ноября в него не попало
    expect(all).toContain(`На 1${NB}500${NB}₽ больше, чем 10 окт – 2 ноя (+100%)`);
  });

  it('3 декабря при старте с 10-го — период «10 ноя – 9 дек»', async () => {
    await setSetting(db, 'monthStartDay', 10);
    const { texts } = await mount();
    expect(texts()).toContain('10 ноя – 9 дек');
  });
});

describe('ReportsPage: быстрая смена вида', () => {
  it('«Доходы» → «Расходы» подряд: показывается последний выбор, ответ на устаревший запрос ничего не портит', async () => {
    const { texts, button } = await mount();
    await act(async () => {
      button('Доходы')!.props.onPress();
      button('Расходы')!.props.onPress();
    });
    const all = texts();
    expect(all).toContain(`5${NB}200${NB}₽`);
    expect(all).toContain('Продукты');
    expect(button('Расходы')!.props.accessibilityState).toEqual({ selected: true });
  });
});

describe('ReportsPage: сбои', () => {
  it('перезагрузка не удалась при уже показанных данных: прежние данные остаются и сказано, что обновить не вышло', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { texts, button } = await mount();
    jest.spyOn(db, 'select').mockImplementation(() => {
      throw new Error('база недоступна');
    });
    await act(async () => button('Доходы')!.props.onPress());
    const all = texts();
    expect(all).toContain('Не удалось обновить отчёт. На экране прежние данные.');
    // данные расходов на месте
    expect(all).toContain(`5${NB}200${NB}₽`);
  });

  it('база не читается: сообщение об ошибке вместо пустого экрана', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(db, 'select').mockImplementation(() => {
      throw new Error('база недоступна');
    });
    const { texts } = await mount();
    expect(texts()).toContain('Не удалось загрузить отчёты. Закройте приложение и откройте снова.');
    expect(log).toHaveBeenCalled();
  });
});
