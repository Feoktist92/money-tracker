# Монеты: фаза 2a — главный экран «Бюджет» — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** вкладка «Бюджет» выглядит как макет C-main: шапка с периодом, пилюлей «Осталось … ₽» и колокольчиком, мозаика плиток по категориям расходов, лоток монет (доход и счета). Без перетаскивания и шторки суммы. Временная сводка из фазы 1 удаляется.

**Architecture:** раскладка мозаики — чистая функция `layoutMosaic` в `shared/lib/mosaic` (проверена на данных макета до dp). Виджеты `budget-mosaic`, `budget-header`, `coin-tray` получают данные пропсами и ничего не знают о базе; страница `pages/budget` грузит обзор периода, счета и доходные категории хуком `useBudgetPage` и собирает экран. Слои FSD и запреты импортов — как в `AGENTS.md`.

**Tech Stack:** Expo SDK 57, React Native 0.86, React Compiler, TypeScript 6 strict, lucide-react-native, Jest 29 + jest-expo + react-test-renderer. Новых зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-10-15-phase-2a-main-screen-design.md`. Источники: `docs/DESIGN.md` («Раскладка мозаики», «Текст в плитке»), `docs/PLAN.md` §6–7, макет https://claude.ai/artifact/78w4GnYmarSo9TTppdfLkp (артборд C-main).

**Проверено:** весь код этого плана прогнан в копии проекта поверх ветки `feat/phase-0-1`: 312 тестов в 27 наборах, `tsc` без ошибок, `expo lint` без замечаний, `npx expo export --platform android` собирает бандл. Если команда ведёт себя не так, как написано в шаге, сначала сверьте версии из `package.json`, а не переписывайте код наугад.

## Global Constraints

- Платформа только Android; новые пакеты не ставим.
- Архитектура FSD (`AGENTS.md`): слои `app → pages → widgets → features → entities → shared`, импорт только вниз; срезы одного слоя друг друга не импортируют (виджеты `budget-mosaic`, `budget-header`, `coin-tray` независимы); срез снаружи — только через `index.ts`; внутри своего среза — относительные пути; в `shared` сегменты делятся на модули-папки с `index.ts` (`@/shared/<сегмент>/<модуль>`).
- Деньги — только целые копейки; формат и округление — только `@/shared/lib/money`. В исходниках неразрывный пробел и минус записывать эскейпами ` ` и `−`, не «сырыми» символами.
- Цвета — только из токенов (`useTokens()`, `useCoinIconColors()`); обе темы по системе. Шрифт Golos Text через `fontFamily`, цифры табличные (`fontVariant: ['tabular-nums']`).
- Цели нажатия ≥ 48 dp; у иконок-кнопок есть `accessibilityLabel`; плитка подписана `tileLabel`.
- React Compiler: компонент из словаря иконок — через `createElement(resolveIcon(name), …)`, не `<Icon />` (правило `react-hooks/static-components`).
- Тексты интерфейса — на русском. Файлы кода записывать **дословно** как в плане.
- Коммиты — Conventional Commits с описанием на русском, без строк `Co-Authored-By`. Хук `pre-commit` сам запускает lint-staged, `npm run typecheck` и все тесты; коммит не проходит при любой ошибке.
- Перед каждым коммитом: `npm test`, `npm run typecheck`, `npm run lint` — без ошибок.

## Review Focus

1. **Много категорий.** 30 плиток не сжимаются ниже 48 dp, область прокручивается. Тесты — задача 1 (`layoutMosaic`, «много категорий»), задача 5 (`Mosaic`, «много категорий»).
2. **Нулевые и отсутствующие лимиты.** Категория без лимита весит по тратам, нулевые веса делят область поровну, вес не ниже 1% суммы. Тесты — задача 1 (нулевые веса, 1%), задача 4 (`tileWeight`).
3. **Крупный шрифт.** При `fontScale` 1,3 остаток не обрезается: сначала меньшая цифра, потом прячутся подписи, в конце одна строка. Тесты — задача 4 (`planTileText`), задача 5 (`Tile`, «крупный шрифт»).
4. **Перерасход и долг прошлого периода.** Плитка со знаком «−» вместо заливки; подпись TalkBack говорит «перерасход» и «долг». Тесты — задача 4 (`tileLabel`), задача 5 (`Tile`, «перерасход»).
5. **Пустая база и неизвестная иконка.** Ни одной категории — пустая область без падения; иконка вне реестра — запасной значок, неизвестный цвет счёта — фиолетовый. Тесты — задача 5 (`Mosaic`, «без категорий»), задача 2 (`AppIcon`), задача 6 (`Coin`).

---

## File Structure

```
src/shared/lib/plural/            plural.ts, plural.test.ts, index.ts       # pluralRu (задача 1)
src/shared/lib/mosaic/            mosaic.ts, mosaic.test.ts, index.ts       # layoutMosaic (задача 1)
src/shared/theme/tokens/tokens.ts, src/shared/theme/useTokens/useTokens.ts  # coinIconColors, useCoinIconColors (задача 2)
src/shared/ui/AppIcon/            AppIcon.tsx, AppIcon.test.ts, index.ts    # реестр иконок (задача 2)
src/entities/account/model/accounts.ts (+test), index.ts                    # listAccounts (задача 3)
src/entities/category/            model/categories.ts (+test), index.ts     # listCategories (задача 3)
src/widgets/budget-mosaic/        model/{weights,tilePlan,tileLabel}.ts (+tests)   # задача 4
                                  ui/{Tile,Mosaic}.tsx (+tests), index.ts          # задача 5
src/widgets/budget-header/        ui/BudgetHeader.tsx (+test), index.ts     # задача 6
src/widgets/coin-tray/            ui/{Coin,CoinTray}.tsx (+test), index.ts  # задача 6
src/pages/budget/                 model/useBudgetPage.ts, ui/BudgetPage.tsx # задача 7
src/widgets/budget-summary/       удаляется                                 # задача 7
```

Границы: `shared/lib/mosaic` и `plural` ничего не знают о React и базе; виджеты зависят от `entities/budget` только типом `BudgetRow` и от `shared`; база и хук данных — только в `pages/budget`.

---

### Task 1: `shared/lib` — `pluralRu` и `layoutMosaic`

**Files:**
- Create: `src/shared/lib/plural/plural.ts`, `src/shared/lib/plural/plural.test.ts`, `src/shared/lib/plural/index.ts`
- Create: `src/shared/lib/mosaic/mosaic.ts`, `src/shared/lib/mosaic/mosaic.test.ts`, `src/shared/lib/mosaic/index.ts`

**Interfaces (Produces):**

```ts
// @/shared/lib/plural
export function pluralRu(n: number, forms: readonly [one: string, few: string, many: string]): string;

// @/shared/lib/mosaic
export interface MosaicItem { id: string; weight: number }
export interface MosaicOptions { width: number; height: number; gap: number; minTile: number; sidePad: number; verticalPad: number; minColumnShare: number }
export interface MosaicTile { id: string; x: number; y: number; width: number; height: number; column: 0 | 1 }
export interface MosaicLayout { tiles: MosaicTile[]; contentHeight: number }
export function layoutMosaic(items: readonly MosaicItem[], options: MosaicOptions): MosaicLayout;
```

- [ ] **Step 1: Тесты `pluralRu`** — `src/shared/lib/plural/plural.test.ts`:

```ts
import { pluralRu } from './plural';

const RUB = ['рубль', 'рубля', 'рублей'] as const;

describe('pluralRu', () => {
  it.each([
    [0, 'рублей'],
    [1, 'рубль'],
    [2, 'рубля'],
    [4, 'рубля'],
    [5, 'рублей'],
    [11, 'рублей'],
    [12, 'рублей'],
    [14, 'рублей'],
    [21, 'рубль'],
    [22, 'рубля'],
    [25, 'рублей'],
    [101, 'рубль'],
    [111, 'рублей'],
    [6760, 'рублей'],
    [-2, 'рубля'],
  ])('%p → %p', (n, expected) => {
    expect(pluralRu(n, RUB)).toBe(expected);
  });
});
```

- [ ] **Step 2: Тесты `layoutMosaic`** — `src/shared/lib/mosaic/mosaic.test.ts`:

```ts
import { layoutMosaic, type MosaicItem, type MosaicOptions } from './mosaic';

/** Область главного экрана макета C-main: 390×844 минус статус-бар 28, шапка 56, лоток 72, навигация 80. */
const SCREEN: MosaicOptions = {
  width: 390,
  height: 608,
  gap: 4,
  minTile: 48,
  sidePad: 12,
  verticalPad: 4,
  minColumnShare: 0.4,
};

/** Категории макета в порядке пользователя; вес = доступно (лимит + перенос), в рублях. */
const MOCK: MosaicItem[] = [
  { id: 'Продукты', weight: 18000 },
  { id: 'Дом и ЖКХ', weight: 9500 },
  { id: 'Кафе', weight: 7000 },
  { id: 'Одежда', weight: 8000 },
  { id: 'Транспорт', weight: 6000 },
  { id: 'Развлечения', weight: 6700 },
  { id: 'Здоровье', weight: 6800 },
  { id: 'Подписки', weight: 2500 },
];

const box = (t: { x: number; y: number; width: number; height: number }) => [t.x, t.y, t.width, t.height];

describe('layoutMosaic на данных макета C-main', () => {
  const { tiles, contentHeight } = layoutMosaic(MOCK, SCREEN);
  const byId = Object.fromEntries(tiles.map((t) => [t.id, t]));

  it('левая колонка — первые три категории: 194 dp, высоты 309 / 163 / 120', () => {
    expect(box(byId['Продукты']!)).toEqual([12, 4, 194, 309]);
    expect(box(byId['Дом и ЖКХ']!)).toEqual([12, 317, 194, 163]);
    expect(box(byId['Кафе']!)).toEqual([12, 484, 194, 120]);
  });

  it('правая колонка — остальные пять: 168 dp, высоты 156 / 117 / 130 / 132 / 49', () => {
    expect(box(byId['Одежда']!)).toEqual([210, 4, 168, 156]);
    expect(box(byId['Транспорт']!)).toEqual([210, 164, 168, 117]);
    expect(box(byId['Развлечения']!)).toEqual([210, 285, 168, 130]);
    expect(box(byId['Здоровье']!)).toEqual([210, 419, 168, 132]);
    expect(box(byId['Подписки']!)).toEqual([210, 555, 168, 49]);
  });

  it('помещается без прокрутки, плитки идут в порядке списка', () => {
    expect(contentHeight).toBe(608);
    expect(tiles.map((t) => t.id)).toEqual(MOCK.map((m) => m.id));
  });
});

describe('layoutMosaic: общие свойства', () => {
  it('пустой список — нет плиток', () => {
    expect(layoutMosaic([], SCREEN)).toEqual({ tiles: [], contentHeight: 608 });
  });

  it('одна плитка занимает всю область', () => {
    const { tiles } = layoutMosaic([{ id: 'a', weight: 5 }], SCREEN);
    expect(tiles.map(box)).toEqual([[12, 4, 366, 600]]);
  });

  it('две плитки равного веса делят область поровну', () => {
    const { tiles } = layoutMosaic(
      [
        { id: 'a', weight: 10 },
        { id: 'b', weight: 10 },
      ],
      SCREEN,
    );
    expect(tiles.map(box)).toEqual([
      [12, 4, 181, 600],
      [197, 4, 181, 600],
    ]);
  });

  it('нулевые веса — поровну', () => {
    const { tiles } = layoutMosaic(
      [
        { id: 'a', weight: 0 },
        { id: 'b', weight: 0 },
        { id: 'c', weight: 0 },
        { id: 'd', weight: 0 },
      ],
      SCREEN,
    );
    expect(new Set(tiles.map((t) => t.height)).size).toBe(1);
    expect(new Set(tiles.map((t) => t.width)).size).toBe(1);
  });

  it('вес меньше 1% от суммы поднимается до 1%, плитка не ниже minTile', () => {
    const { tiles } = layoutMosaic(
      [
        { id: 'big', weight: 100000 },
        { id: 'zero', weight: 0 },
        { id: 'tiny', weight: 1 },
      ],
      SCREEN,
    );
    for (const t of tiles) expect(t.height).toBeGreaterThanOrEqual(48);
  });

  it('узкая колонка не уже minColumnShare области', () => {
    const { tiles } = layoutMosaic(
      [
        { id: 'huge', weight: 100000 },
        { id: 'small', weight: 10 },
      ],
      SCREEN,
    );
    const usable = 390 - 24 - 4;
    expect(tiles.find((t) => t.id === 'small')!.width).toBeGreaterThanOrEqual(Math.round(usable * 0.4));
  });

  it('много категорий: плитки не ниже minTile, содержимое выше области — нужна прокрутка', () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, weight: 1000 + i }));
    const { tiles, contentHeight } = layoutMosaic(items, SCREEN);
    expect(contentHeight).toBeGreaterThan(608);
    for (const t of tiles) expect(t.height).toBeGreaterThanOrEqual(48);
  });

  it('те же веса — та же раскладка (она не зависит от трат, только от весов)', () => {
    expect(layoutMosaic(MOCK, SCREEN)).toEqual(
      layoutMosaic(
        MOCK.map((m) => ({ ...m })),
        SCREEN,
      ),
    );
  });
});

describe('layoutMosaic: инварианты на случайных наборах', () => {
  // Детерминированный генератор, чтобы тест воспроизводился.
  function rng(seed: number) {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  it.each([1, 2, 3, 5, 8, 12, 20])(
    '%p плиток: сумма высот колонки равна доступной, плитки не пересекаются',
    (count) => {
      const random = rng(count * 7919);
      for (let round = 0; round < 25; round += 1) {
        const items = Array.from({ length: count }, (_, i) => ({ id: `t${i}`, weight: Math.floor(random() * 50000) }));
        const { tiles, contentHeight } = layoutMosaic(items, SCREEN);
        expect(tiles).toHaveLength(count);
        for (const col of [0, 1] as const) {
          const column = tiles.filter((t) => t.column === col);
          if (column.length === 0) continue;
          const sum = column.reduce((a, t) => a + t.height, 0) + 4 * (column.length - 1);
          if (contentHeight === 608) expect(sum).toBe(600);
          else expect(sum).toBeLessThanOrEqual(contentHeight - 8);
          column.slice(1).forEach((t, i) => expect(t.y).toBe(column[i]!.y + column[i]!.height + 4));
        }
        for (const t of tiles) {
          expect(t.x).toBeGreaterThanOrEqual(12);
          expect(t.x + t.width).toBeLessThanOrEqual(390 - 12);
          expect(Number.isInteger(t.height) && Number.isInteger(t.width)).toBe(true);
        }
      }
    },
  );
});
```

- [ ] **Step 3: Запустить — должны упасть**

Run: `npx jest src/shared/lib/plural src/shared/lib/mosaic`
Expected: FAIL — `Cannot find module './plural'` и `'./mosaic'`.

- [ ] **Step 4: Реализация `pluralRu`** — `src/shared/lib/plural/plural.ts` и `index.ts`:

```ts
/** Русское склонение по числу: pluralRu(1, ['рубль', 'рубля', 'рублей']) → 'рубль'. */
export function pluralRu(n: number, forms: readonly [one: string, few: string, many: string]): string {
  const abs = Math.abs(Math.trunc(n));
  const lastTwo = abs % 100;
  const last = abs % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}
```

```ts
export * from './plural';
```

- [ ] **Step 5: Реализация `layoutMosaic`** — `src/shared/lib/mosaic/mosaic.ts` и `index.ts`:

```ts
/**
 * Раскладка мозаики плиток (DESIGN.md, «Раскладка мозаики»). Чистая функция без UI.
 *
 * Плитки идут в порядке списка и делятся на две колонки подряд: граница ставится там, где
 * сумма весов левой колонки ближе всего к половине. Так порядок категорий пользователя сохраняется,
 * а раскладка зависит только от весов (лимитов и переноса), а не от каждой траты.
 * Ширина колонки пропорциональна сумме её весов (но не уже minColumnShare области), высота плитки —
 * весу внутри колонки. Плитка не ниже minTile: нехватку забирают у самых больших плиток колонки.
 * Если плитки не помещаются, высота контента больше области — её нужно прокручивать.
 */
export interface MosaicItem {
  id: string;
  /** Вес плитки: обычно max(доступно, потрачено). Не отрицательный. */
  weight: number;
}

export interface MosaicOptions {
  width: number;
  height: number;
  gap: number;
  minTile: number;
  /** Отступ слева и справа. */
  sidePad: number;
  /** Отступ сверху и снизу. */
  verticalPad: number;
  /** Минимальная доля области на колонку, 0–0.5. */
  minColumnShare: number;
}

export interface MosaicTile {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  column: 0 | 1;
}

export interface MosaicLayout {
  tiles: MosaicTile[];
  /** Высота содержимого; больше options.height, если нужна прокрутка. */
  contentHeight: number;
}

/** Вес не меньше 1% от суммы весов; если все веса нулевые — поровну. */
function effectiveWeights(items: readonly MosaicItem[]): number[] {
  const raw = items.map((item) => (Number.isFinite(item.weight) && item.weight > 0 ? item.weight : 0));
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum === 0) return raw.map(() => 1);
  const floor = sum * 0.01;
  return raw.map((w) => Math.max(w, floor));
}

/** Сколько плиток слева: сумма весов слева ближе всего к половине (при равенстве — меньше плиток слева). */
function splitIndex(weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let best = 1;
  let bestDiff = Infinity;
  let left = 0;
  for (let i = 1; i < weights.length; i += 1) {
    left += weights[i - 1]!;
    const diff = Math.abs(2 * left - total);
    if (diff < bestDiff - 1e-9) {
      bestDiff = diff;
      best = i;
    }
  }
  return best;
}

/** Делит total между долями пропорционально весам; целые числа, сумма ровно total (метод наибольших остатков). */
function apportion(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (total * w) / sum);
  const floors = exact.map(Math.floor);
  let rest = total - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const { index } of order) {
    if (rest <= 0) break;
    floors[index]! += 1;
    rest -= 1;
  }
  return floors;
}

/** Высоты плиток колонки: не ниже minTile, нехватка берётся у больших плиток пропорционально их высоте. */
function columnHeights(
  weights: readonly number[],
  available: number,
  minTile: number,
): { heights: number[]; scrolls: boolean } {
  const count = weights.length;
  if (count * minTile > available) {
    return { heights: weights.map(() => minTile), scrolls: true };
  }
  const heights = apportion(available, weights);
  for (let guard = 0; guard < count; guard += 1) {
    const small = heights.map((h) => h < minTile);
    if (!small.some(Boolean)) break;
    let deficit = 0;
    heights.forEach((h, i) => {
      if (small[i]) {
        deficit += minTile - h;
        heights[i] = minTile;
      }
    });
    const bigIndexes = heights.map((_, i) => i).filter((i) => !small[i]);
    const bigTotal = bigIndexes.reduce((acc, i) => acc + (heights[i]! - minTile), 0);
    if (bigTotal <= 0) break;
    const takes = apportion(
      deficit,
      bigIndexes.map((i) => heights[i]! - minTile),
    );
    bigIndexes.forEach((i, k) => {
      heights[i]! -= takes[k]!;
    });
  }
  return { heights, scrolls: false };
}

export function layoutMosaic(items: readonly MosaicItem[], options: MosaicOptions): MosaicLayout {
  const { width, height, gap, minTile, sidePad, verticalPad, minColumnShare } = options;
  if (items.length === 0) return { tiles: [], contentHeight: height };

  const weights = effectiveWeights(items);
  const innerWidth = width - 2 * sidePad;
  const tiles: MosaicTile[] = [];
  let contentHeight = height;

  const columns: { from: number; to: number }[] =
    items.length === 1
      ? [{ from: 0, to: 1 }]
      : [
          { from: 0, to: splitIndex(weights) },
          { from: splitIndex(weights), to: items.length },
        ];

  let widths: number[];
  if (columns.length === 1) {
    widths = [innerWidth];
  } else {
    const usable = innerWidth - gap;
    const total = weights.reduce((a, b) => a + b, 0);
    const leftSum = weights.slice(columns[0]!.from, columns[0]!.to).reduce((a, b) => a + b, 0);
    const minWidth = Math.round(usable * minColumnShare);
    const left = Math.min(Math.max(Math.round((usable * leftSum) / total), minWidth), usable - minWidth);
    widths = [left, usable - left];
  }

  let x = sidePad;
  columns.forEach((range, columnIndex) => {
    const columnItems = items.slice(range.from, range.to);
    const columnWeights = weights.slice(range.from, range.to);
    const available = height - 2 * verticalPad - gap * (columnItems.length - 1);
    const { heights, scrolls } = columnHeights(columnWeights, available, minTile);
    let y = verticalPad;
    columnItems.forEach((item, i) => {
      tiles.push({ id: item.id, x, y, width: widths[columnIndex]!, height: heights[i]!, column: columnIndex as 0 | 1 });
      y += heights[i]! + gap;
    });
    if (scrolls) contentHeight = Math.max(contentHeight, y - gap + verticalPad);
    x += widths[columnIndex]! + gap;
  });

  const order = new Map(items.map((item, index) => [item.id, index]));
  tiles.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { tiles, contentHeight };
}
```

```ts
export * from './mosaic';
```

- [ ] **Step 6: Запустить — должны пройти**

Run: `npx jest src/shared/lib/plural src/shared/lib/mosaic`
Expected: PASS — `plural` 15 тестов, `mosaic` 18 тестов.

- [ ] **Step 7: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/plural src/shared/lib/mosaic
git commit -m "feat: pluralRu и layoutMosaic — раскладка мозаики по данным макета C-main"
```

---

### Task 2: Цвета значка монеты и `AppIcon`

**Files:**
- Modify: `src/shared/theme/tokens/tokens.ts`, `src/shared/theme/useTokens/useTokens.ts`
- Create: `src/shared/ui/AppIcon/AppIcon.tsx`, `src/shared/ui/AppIcon/AppIcon.test.ts`, `src/shared/ui/AppIcon/index.ts`

**Interfaces (Produces):**

```ts
// @/shared/theme/tokens
export const coinIconColors: { light: {violet,teal,amber}; dark: {violet,teal,amber} }   // цвет значка внутри монеты счёта
// @/shared/theme/useTokens
export function useCoinIconColors(): (typeof coinIconColors)['light'] | (typeof coinIconColors)['dark'];
// @/shared/ui/AppIcon
export const ICONS: Readonly<Record<string, LucideIcon>>;
export function resolveIcon(name: string): LucideIcon;     // неизвестное имя → Shapes
export function AppIcon(props: { name: string; size?: number; color: string; … }): ReactElement;
```

- [ ] **Step 1: Токены** — в `src/shared/theme/tokens/tokens.ts` сразу после строки `export type CoinColor = keyof (typeof coinColors)['light'];` (перед `export const radii`) добавить пустую строку и:

```ts
/** Цвет значка внутри монеты счёта (DESIGN.md): белый; в тёмной теме на бирюзовой и янтарной монете — тёмный. */
export const coinIconColors = {
  light: { violet: '#FFFFFF', teal: '#FFFFFF', amber: '#FFFFFF' },
  dark: { violet: '#FFFFFF', teal: '#06201D', amber: '#2B1A04' },
} as const;
```

В `src/shared/theme/useTokens/useTokens.ts` заменить строку импорта `import { coinColors, type ThemeTokens, tokens } from '../tokens';` на `import { coinColors, coinIconColors, type ThemeTokens, tokens } from '../tokens';` и в конец файла добавить:

```ts

export function useCoinIconColors(): (typeof coinIconColors)['light'] | (typeof coinIconColors)['dark'] {
  return useColorScheme() === 'dark' ? coinIconColors.dark : coinIconColors.light;
}
```

- [ ] **Step 2: Тест `AppIcon`** — `src/shared/ui/AppIcon/AppIcon.test.ts`:

```ts
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '@/shared/db/seed';

import { ICONS, resolveIcon } from './AppIcon';

describe('AppIcon', () => {
  it('у каждого значка счетов и категорий из сида есть компонент', () => {
    const names = [...DEFAULT_ACCOUNTS, ...DEFAULT_CATEGORIES].map((item) => item.icon);
    const missing = names.filter((name) => !(name in ICONS));
    expect(missing).toEqual([]);
  });

  it('значки интерфейса зарегистрированы', () => {
    for (const name of ['chevron-down', 'arrow-down-right', 'bell']) expect(name in ICONS).toBe(true);
  });

  it('неизвестное имя даёт запасной значок, а не undefined', () => {
    const fallback = resolveIcon('нет-такого-значка');
    expect(fallback).toBeDefined();
    expect(fallback).not.toBe(ICONS['house']);
  });
});
```

- [ ] **Step 3: Запустить — должен упасть**

Run: `npx jest src/shared/ui/AppIcon`
Expected: FAIL — `Cannot find module './AppIcon'`.

- [ ] **Step 4: Реализация** — `src/shared/ui/AppIcon/AppIcon.tsx` и `index.ts`:

```tsx
import { createElement } from 'react';
import {
  ArrowDownRight,
  ArrowDownToLine,
  Banknote,
  Bell,
  Bus,
  ChevronDown,
  Coffee,
  CreditCard,
  Heart,
  House,
  Laptop,
  type LucideIcon,
  PiggyBank,
  RefreshCw,
  Shapes,
  Shirt,
  ShoppingBasket,
  Tv,
} from 'lucide-react-native';

/** Значки по именам, которые хранятся в базе (accounts.icon, categories.icon) и нужны интерфейсу. */
export const ICONS: Readonly<Record<string, LucideIcon>> = {
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  banknote: Banknote,
  'arrow-down-to-line': ArrowDownToLine,
  laptop: Laptop,
  'shopping-basket': ShoppingBasket,
  house: House,
  coffee: Coffee,
  shirt: Shirt,
  bus: Bus,
  tv: Tv,
  heart: Heart,
  'refresh-cw': RefreshCw,
  'chevron-down': ChevronDown,
  'arrow-down-right': ArrowDownRight,
  bell: Bell,
};

/** Неизвестное имя (например, из будущей версии базы) не роняет экран, а показывает запасной значок. */
export function resolveIcon(name: string): LucideIcon {
  return ICONS[name] ?? Shapes;
}

export function AppIcon({
  name,
  size = 24,
  color,
  strokeWidth = 1.8,
}: {
  name: string;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  // Значок выбирается из статического реестра; createElement, а не <Icon/>, чтобы правило React Compiler не считало это созданием компонента в рендере.
  return createElement(resolveIcon(name), { size, color, strokeWidth, 'aria-hidden': true });
}
```

```ts
export { AppIcon, ICONS, resolveIcon } from './AppIcon';
```

- [ ] **Step 5: Запустить — должен пройти**

Run: `npx jest src/shared`
Expected: PASS — все наборы `shared`, у `AppIcon` 3 теста.

- [ ] **Step 6: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/theme src/shared/ui/AppIcon
git commit -m "feat: AppIcon с реестром иконок и цвета значка монеты в токенах"
```

---

### Task 3: Запросы `listAccounts` и `listCategories`

**Files:**
- Create: `src/entities/account/model/accounts.ts`, `src/entities/account/model/accounts.test.ts`
- Modify: `src/entities/account/index.ts`
- Create: `src/entities/category/model/categories.ts`, `src/entities/category/model/categories.test.ts`, `src/entities/category/index.ts`

**Interfaces (Produces):**

```ts
// @/entities/account (добавляется к getAccountBalances)
export function listAccounts(db: Db): Promise<Account[]>;                 // не архивные, по sort_order
// @/entities/category
export function listCategories(db: Db, kind: Category['kind']): Promise<Category[]>;   // не архивные, по sort_order
```

- [ ] **Step 1: Тесты** — `src/entities/account/model/accounts.test.ts` и `src/entities/category/model/categories.test.ts`:

```ts
import { eq } from 'drizzle-orm';

import { accounts } from '@/shared/db/schema';
import { createTestDb, seededIds } from '@/shared/db/testing';

import { listAccounts } from './accounts';

describe('listAccounts', () => {
  it('счета сида в порядке сортировки', async () => {
    const db = createTestDb();
    await seededIds(db);
    expect((await listAccounts(db)).map((a) => a.name)).toEqual(['Основная', 'Накопления', 'Наличные']);
  });

  it('архивные счета не показываются', async () => {
    const db = createTestDb();
    const { account } = await seededIds(db);
    await db.update(accounts).set({ archived: true }).where(eq(accounts.id, account['Накопления']!));
    expect((await listAccounts(db)).map((a) => a.name)).toEqual(['Основная', 'Наличные']);
  });
});
```

```ts
import { eq } from 'drizzle-orm';

import { categories } from '@/shared/db/schema';
import { createTestDb, seededIds } from '@/shared/db/testing';

import { listCategories } from './categories';

describe('listCategories', () => {
  it('доходы и расходы сида в порядке сортировки', async () => {
    const db = createTestDb();
    await seededIds(db);
    expect((await listCategories(db, 'income')).map((c) => c.name)).toEqual(['Зарплата', 'Подработка']);
    expect((await listCategories(db, 'expense')).map((c) => c.name)).toEqual([
      'Продукты',
      'Дом и ЖКХ',
      'Кафе',
      'Одежда',
      'Транспорт',
      'Развлечения',
      'Здоровье',
      'Подписки',
    ]);
  });

  it('архивные категории не показываются', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await db.update(categories).set({ archived: true }).where(eq(categories.id, category['Подработка']!));
    expect((await listCategories(db, 'income')).map((c) => c.name)).toEqual(['Зарплата']);
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/entities/account/model/accounts.test.ts src/entities/category`
Expected: FAIL — `Cannot find module './accounts'` и `'./categories'`.

- [ ] **Step 3: Реализация**

```ts
import { asc, eq } from 'drizzle-orm';

import { accounts } from '@/shared/db/schema';
import type { Account, Db } from '@/shared/db/types';

/** Активные счета в порядке, заданном пользователем. */
export async function listAccounts(db: Db): Promise<Account[]> {
  return db
    .select()
    .from(accounts)
    .where(eq(accounts.archived, false))
    .orderBy(asc(accounts.sortOrder), asc(accounts.name));
}
```

```ts
import { and, asc, eq } from 'drizzle-orm';

import { categories } from '@/shared/db/schema';
import type { Category, Db } from '@/shared/db/types';

/** Активные категории одного вида (доходы или расходы) в порядке, заданном пользователем. */
export async function listCategories(db: Db, kind: Category['kind']): Promise<Category[]> {
  return db
    .select()
    .from(categories)
    .where(and(eq(categories.kind, kind), eq(categories.archived, false)))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}
```

`src/entities/category/index.ts`:

```ts
export { listCategories } from './model/categories';
```

`src/entities/account/index.ts` целиком:

```ts
export { listAccounts } from './model/accounts';
export { getAccountBalances } from './model/balances';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/entities`
Expected: PASS — `accounts` 2 теста, `categories` 2 теста, остальные наборы `entities` без изменений.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/entities/account src/entities/category
git commit -m "feat: listAccounts и срез entities/category с listCategories"
```

---

### Task 4: `widgets/budget-mosaic` — модель: вес, план текста, подпись

**Files:**
- Create: `src/widgets/budget-mosaic/model/weights.ts`, `weights.test.ts`, `tilePlan.ts`, `tilePlan.test.ts`, `tileLabel.ts`, `tileLabel.test.ts`

**Interfaces (Consumes):** `BudgetRow` из `@/entities/budget`; `formatMoney`, `formatPercent` из `@/shared/lib/money`; `pluralRu` из `@/shared/lib/plural`.

**Interfaces (Produces):**

```ts
// model/weights.ts
export function tileWeight(row: BudgetRow): number;      // hasLimit ? max(available, spent) : spent
// model/tilePlan.ts
export const AMOUNT_STEPS: readonly [30, 26, 24, 20, 15];
export interface TilePlan { mode: 'stacked' | 'row'; amountSize: AmountSize; showCaption: boolean; showCarry: boolean; padVertical: number; padHorizontal: number }
export function planTileText(input: { width: number; height: number; fontScale: number; hasCarry: boolean }): TilePlan;
// model/tileLabel.ts
export function tileLabel(row: BudgetRow): string;       // «Продукты, осталось 6 760 рублей из 18 000, потрачено 62 процента»
```

- [ ] **Step 1: Тесты** — три файла:

`src/widgets/budget-mosaic/model/weights.test.ts`:

```ts
import type { BudgetRow } from '@/entities/budget';

import { tileWeight } from './weights';

const row = (patch: Partial<BudgetRow>): BudgetRow => ({
  categoryId: 'c',
  name: 'Категория',
  icon: 'house',
  hasLimit: true,
  limit: 1000,
  carryIn: 0,
  available: 1000,
  spent: 0,
  remaining: 1000,
  state: 'normal',
  ...patch,
});

describe('tileWeight', () => {
  it('обычная плитка: доступно (лимит + перенос)', () => {
    expect(tileWeight(row({ limit: 600_000, carryIn: 70_000, available: 670_000, spent: 214_000 }))).toBe(670_000);
  });

  it('перерасход: вес равен тратам', () => {
    expect(tileWeight(row({ limit: 700_000, available: 700_000, spent: 786_000, remaining: -86_000 }))).toBe(786_000);
  });

  it('без лимита: вес равен тратам', () => {
    expect(tileWeight(row({ hasLimit: false, limit: 0, available: 0, spent: 99_000 }))).toBe(99_000);
  });

  it('трата внутри лимита вес не меняет', () => {
    expect(tileWeight(row({ spent: 0 }))).toBe(tileWeight(row({ spent: 900 })));
  });
});
```

`src/widgets/budget-mosaic/model/tilePlan.test.ts`:

```ts
import { planTileText } from './tilePlan';

/** Размеры плиток и размеры шрифта остатка в макете C-main (масштаб 1). */
describe('planTileText на плитках макета', () => {
  it.each([
    ['Продукты', 194, 309, false, 30],
    ['Дом и ЖКХ', 194, 163, false, 26],
    ['Кафе', 194, 120, false, 26],
    ['Одежда', 168, 156, false, 24],
    ['Транспорт', 168, 117, false, 20],
    ['Развлечения (с переносом)', 168, 130, true, 20],
    ['Здоровье (с переносом)', 168, 132, true, 20],
  ])('%s %p×%p → цифра %p', (_name, width, height, hasCarry, size) => {
    const plan = planTileText({ width, height, fontScale: 1, hasCarry });
    expect(plan.mode).toBe('stacked');
    expect(plan.amountSize).toBe(size);
    expect(plan.showCaption).toBe(true);
    expect(plan.showCarry).toBe(hasCarry);
  });

  it('«Подписки» 168×49 — одна строка с цифрой 15', () => {
    expect(planTileText({ width: 168, height: 49, fontScale: 1, hasCarry: false })).toMatchObject({
      mode: 'row',
      amountSize: 15,
      showCaption: false,
    });
  });

  it('отступы: 14×16 на высоких плитках, 12×14 на низких', () => {
    expect(planTileText({ width: 194, height: 309, fontScale: 1, hasCarry: false })).toMatchObject({
      padVertical: 14,
      padHorizontal: 16,
    });
    expect(planTileText({ width: 168, height: 117, fontScale: 1, hasCarry: false })).toMatchObject({
      padVertical: 12,
      padHorizontal: 14,
    });
  });
});

describe('planTileText при крупном шрифте', () => {
  it('масштаб 1,3 на плитках макета: цифра остаётся читаемой, подпись на месте', () => {
    const plan = planTileText({ width: 168, height: 117, fontScale: 1.3, hasCarry: false });
    expect(plan.mode).toBe('stacked');
    expect(plan.showCaption).toBe(true);
  });

  it('если не влезает — цифра уменьшается, потом прячется подпись, потом перенос, потом одна строка', () => {
    const small = { width: 168, height: 90, hasCarry: true };
    const steps = [1, 1.3, 1.6, 2, 3].map((fontScale) => planTileText({ ...small, fontScale }));
    // чем крупнее шрифт, тем меньше деталей: показанных строк не прибавляется
    const detail = steps.map((p) => (p.mode === 'row' ? 0 : 1 + Number(p.showCaption) + Number(p.showCarry)));
    expect(detail).toEqual([...detail].sort((a, b) => b - a));
    expect(steps[steps.length - 1]!.mode).toBe('row');
  });

  it('масштаб меньше 1 считается как 1', () => {
    const a = planTileText({ width: 194, height: 163, fontScale: 0.8, hasCarry: false });
    const b = planTileText({ width: 194, height: 163, fontScale: 1, hasCarry: false });
    expect(a).toEqual(b);
  });

  it('остаток не обрезается: у каждого плана высота текста не больше высоты плитки', () => {
    for (const height of [64, 80, 100, 117, 130, 163, 250, 309]) {
      for (const fontScale of [1, 1.3, 1.6, 2]) {
        const plan = planTileText({ width: 168, height, fontScale, hasCarry: true });
        if (plan.mode === 'row') continue;
        const lines = 2 + Number(plan.showCaption) + Number(plan.showCarry);
        // грубая нижняя оценка: строки не могут быть выше 14·1,25·масштаб каждая
        expect(2 * plan.padVertical + lines * 12 * fontScale).toBeLessThanOrEqual(height + 1);
      }
    }
  });
});
```

`src/widgets/budget-mosaic/model/tileLabel.test.ts`:

```ts
import type { BudgetRow } from '@/entities/budget';

import { tileLabel } from './tileLabel';

const row = (patch: Partial<BudgetRow>): BudgetRow => ({
  categoryId: 'c',
  name: 'Продукты',
  icon: 'shopping-basket',
  hasLimit: true,
  limit: 1_800_000,
  carryIn: 0,
  available: 1_800_000,
  spent: 1_124_000,
  remaining: 676_000,
  state: 'normal',
  ...patch,
});

describe('tileLabel', () => {
  it('пример из PLAN.md §6', () => {
    expect(tileLabel(row({}))).toBe('Продукты, осталось 6 760 рублей из 18 000, потрачено 62 процента');
  });

  it('перерасход', () => {
    expect(
      tileLabel(
        row({ name: 'Кафе', limit: 700_000, available: 700_000, spent: 786_000, remaining: -86_000, state: 'over' }),
      ),
    ).toBe('Кафе, перерасход 860 рублей: потрачено 7 860 из 7 000');
  });

  it('перенос добавляется в конец', () => {
    expect(
      tileLabel(
        row({
          name: 'Здоровье',
          limit: 500_000,
          carryIn: 180_000,
          available: 680_000,
          spent: 80_000,
          remaining: 600_000,
        }),
      ),
    ).toBe('Здоровье, осталось 6 000 рублей из 6 800, потрачено 12 процентов, с переносом 1 800 рублей');
  });

  it('долг прошлого месяца', () => {
    expect(tileLabel(row({ carryIn: -30_000, available: 1_770_000, remaining: 646_000 }))).toContain(
      'долг прошлого месяца 300 рублей',
    );
  });

  it('без лимита', () => {
    expect(
      tileLabel(row({ name: 'Прочее', hasLimit: false, limit: 0, available: 0, spent: 9_900, remaining: -9_900 })),
    ).toBe('Прочее, лимита нет, потрачено 99 рублей');
  });

  it.each([
    [100, '1 процент'],
    [200, '2 процента'],
    [500, '5 процентов'],
    [1100, '11 процентов'],
    [2100, '21 процент'],
  ])('склонение процентов: %p копеек из 100 000 → %p', (spent, phrase) => {
    const available = 10_000;
    const label = tileLabel(row({ available, limit: available, spent, remaining: available - spent }));
    expect(label.includes(phrase)).toBe(true);
  });

  it('склонение рублей: 1, 2, 5, 11, 21', () => {
    const labels = [100, 200, 500, 1100, 2100].map((remaining) =>
      tileLabel(row({ available: 1_000_000, limit: 1_000_000, spent: 0, remaining })),
    );
    expect(labels.map((l) => l.split('осталось ')[1]!.split(' из')[0])).toEqual([
      '1 рубль',
      '2 рубля',
      '5 рублей',
      '11 рублей',
      '21 рубль',
    ]);
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/widgets/budget-mosaic/model`
Expected: FAIL — `Cannot find module './weights'`, `'./tilePlan'`, `'./tileLabel'`.

- [ ] **Step 3: Реализация**

`src/widgets/budget-mosaic/model/weights.ts`:

```ts
import type { BudgetRow } from '@/entities/budget';

/**
 * Вес плитки в раскладке: сколько доступно за период (лимит + перенос), а при перерасходе — сколько потрачено.
 * У категории без лимита вес равен тратам. Раскладка зависит от лимитов и переноса и меняется только когда расход
 * выходит за доступное, поэтому плитки не прыгают при каждой трате.
 */
export function tileWeight(row: BudgetRow): number {
  return row.hasLimit ? Math.max(row.available, row.spent) : row.spent;
}
```

`src/widgets/budget-mosaic/model/tilePlan.ts`:

```ts
/** Ступени крупной цифры остатка в плитке (DESIGN.md, «Типографика»), sp. */
export const AMOUNT_STEPS = [30, 26, 24, 20, 15] as const;
export type AmountSize = (typeof AMOUNT_STEPS)[number];

export interface TilePlanInput {
  width: number;
  height: number;
  /** Масштаб системного шрифта (PixelRatio.getFontScale / useWindowDimensions().fontScale). */
  fontScale: number;
  /** Есть ли строка «+700 с сентября». */
  hasCarry: boolean;
}

export interface TilePlan {
  /** stacked: имя, остаток, подпись; row: одна строка «имя … остаток» для низких плиток. */
  mode: 'stacked' | 'row';
  amountSize: AmountSize;
  showCaption: boolean;
  showCarry: boolean;
  padVertical: number;
  padHorizontal: number;
}

const LINE_HEIGHT = 1.25;
const NAME_SIZE = 14;
const CAPTION_SIZE = 12;

const lineHeight = (size: number, fontScale: number) => Math.ceil(size * LINE_HEIGHT * fontScale);

/** Ступень по размеру плитки. Пороги выведены из макета C-main (все восемь плиток дают его размеры шрифта). */
function baseStep(width: number, height: number): number {
  if (height >= 250) return 0; // 30
  if (height >= 150) return width >= 180 ? 1 : 2; // 26 или 24
  if (height >= 100) return width >= 180 ? 1 : 3; // 26 или 20
  return 3; // 20
}

function requiredHeight(plan: TilePlan, fontScale: number): number {
  const margin = plan.amountSize >= 30 ? 6 : plan.amountSize >= 24 ? 4 : 2;
  const lines = 2 + (plan.showCaption ? 1 : 0) + (plan.showCarry ? 1 : 0);
  return (
    2 * plan.padVertical +
    lineHeight(NAME_SIZE, fontScale) +
    margin +
    lineHeight(plan.amountSize, fontScale) +
    (plan.showCaption ? lineHeight(CAPTION_SIZE, fontScale) : 0) +
    (plan.showCarry ? lineHeight(CAPTION_SIZE, fontScale) : 0) +
    2 * (lines - 2)
  );
}

/**
 * Как разместить текст в плитке. Начинаем со ступени по размеру плитки; если при текущем масштабе шрифта текст
 * не помещается, идём вниз: меньшая цифра → прячем «потрачено из …» → прячем перенос → одна строка.
 * Остаток поэтому никогда не обрезается (DESIGN.md: проверять при font_scale 1,3).
 */
export function planTileText({ width, height, fontScale, hasCarry }: TilePlanInput): TilePlan {
  const scale = Math.max(1, fontScale);
  const tall = height >= 160;
  const rowPlan: TilePlan = {
    mode: 'row',
    amountSize: 15,
    showCaption: false,
    showCarry: false,
    padVertical: 0,
    padHorizontal: 14,
  };
  if (height < 64) return rowPlan;

  const plan: TilePlan = {
    mode: 'stacked',
    amountSize: AMOUNT_STEPS[baseStep(width, height)]!,
    showCaption: true,
    showCarry: hasCarry,
    padVertical: tall ? 14 : 12,
    padHorizontal: tall ? 16 : 14,
  };
  let step = AMOUNT_STEPS.indexOf(plan.amountSize);
  while (requiredHeight(plan, scale) > height) {
    if (step < AMOUNT_STEPS.length - 2) {
      step += 1;
      plan.amountSize = AMOUNT_STEPS[step]!;
    } else if (plan.showCaption) {
      plan.showCaption = false;
    } else if (plan.showCarry) {
      plan.showCarry = false;
    } else {
      return rowPlan;
    }
  }
  return plan;
}
```

`src/widgets/budget-mosaic/model/tileLabel.ts`:

```ts
import type { BudgetRow } from '@/entities/budget';
import { formatMoney, formatPercent, type Kopecks } from '@/shared/lib/money';
import { pluralRu } from '@/shared/lib/plural';

const RUBLES = ['рубль', 'рубля', 'рублей'] as const;
const PERCENT = ['процент', 'процента', 'процентов'] as const;

/** «6 760» — обычные пробелы, чтобы TalkBack читал число как одно. */
const spoken = (v: Kopecks) => formatMoney(Math.abs(v), { currency: false, kopecks: 'never' }).replace(/\u00A0/g, ' ');
const rubles = (v: Kopecks) => `${spoken(v)} ${pluralRu(Math.round(Math.abs(v) / 100), RUBLES)}`;

/** Подпись плитки для TalkBack (PLAN.md §6): «Продукты, осталось 6 760 рублей из 18 000, потрачено 62 процента». */
export function tileLabel(row: BudgetRow): string {
  if (!row.hasLimit) return `${row.name}, лимита нет, потрачено ${rubles(row.spent)}`;
  const percent = formatPercent(row.spent, row.available);
  const carry =
    row.carryIn > 0
      ? `, с переносом ${rubles(row.carryIn)}`
      : row.carryIn < 0
        ? `, долг прошлого месяца ${rubles(row.carryIn)}`
        : '';
  if (row.remaining < 0) {
    return `${row.name}, перерасход ${rubles(row.remaining)}: потрачено ${spoken(row.spent)} из ${spoken(row.available)}${carry}`;
  }
  return `${row.name}, осталось ${rubles(row.remaining)} из ${spoken(row.available)}, потрачено ${percent} ${pluralRu(percent, PERCENT)}${carry}`;
}
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/widgets/budget-mosaic/model`
Expected: PASS — `weights` 4, `tilePlan` 13, `tileLabel` 11 тестов.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/widgets/budget-mosaic
git commit -m "feat: модель плитки мозаики — вес, план текста по размеру и крупному шрифту, подпись для TalkBack"
```

---

### Task 5: `widgets/budget-mosaic` — `Tile` и `Mosaic`

**Files:**
- Create: `src/widgets/budget-mosaic/ui/Tile.tsx`, `Tile.test.tsx`, `Mosaic.tsx`, `Mosaic.test.tsx`, `src/widgets/budget-mosaic/index.ts`

**Interfaces (Consumes):** `layoutMosaic` (задача 1); `tileWeight`, `planTileText`, `tileLabel` (задача 4); `AppText` из `@/shared/ui/AppText`; `useTokens` из `@/shared/theme/useTokens`; `formatMoney` из `@/shared/lib/money`.

**Interfaces (Produces):**

```ts
// @/widgets/budget-mosaic
export function Mosaic(props: { rows: BudgetRow[]; carryFrom: string }): ReactElement;   // carryFrom — «сентября» (для «+700 с сентября»)
export function tileLabel(row: BudgetRow): string;
// ui/Tile.tsx (внутри среза)
export function Tile(props: { row: BudgetRow; rect: TileRect; carryFrom: string; fontScale: number }): ReactElement;
```

- [ ] **Step 1: Тесты** — `src/widgets/budget-mosaic/ui/Tile.test.tsx` и `Mosaic.test.tsx`:

```tsx
import { type ReactTestInstance } from 'react-test-renderer';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

import type { BudgetRow } from '@/entities/budget';

import { Tile } from './Tile';

const NB = ' ';

const row = (patch: Partial<BudgetRow>): BudgetRow => ({
  categoryId: 'c',
  name: 'Продукты',
  icon: 'shopping-basket',
  hasLimit: true,
  limit: 1_800_000,
  carryIn: 0,
  available: 1_800_000,
  spent: 1_124_000,
  remaining: 676_000,
  state: 'normal',
  ...patch,
});

function render(tileRow: BudgetRow, rect = { x: 12, y: 4, width: 194, height: 309 }, fontScale = 1) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Tile row={tileRow} rect={rect} carryFrom="сентября" fontScale={fontScale} />);
  });
  const texts = tree.root
    .findAllByType(Text)
    .map((node: ReactTestInstance) => String(node.props.children).replace(/,/g, ''));
  return { tree, texts };
}

describe('Tile', () => {
  it('обычная плитка: имя, остаток крупно и «потрачено из лимита»', () => {
    const { texts } = render(row({}));
    expect(texts).toContain('Продукты');
    expect(texts).toContain(`6${NB}760${NB}₽`);
    expect(texts).toContain(`11${NB}240 из 18${NB}000`);
  });

  it('перерасход: остаток со знаком «−»', () => {
    const { texts } = render(
      row({ name: 'Кафе', limit: 700_000, available: 700_000, spent: 786_000, remaining: -86_000, state: 'over' }),
      { x: 12, y: 484, width: 194, height: 120 },
    );
    expect(texts).toContain(`−860${NB}₽`);
  });

  it('перенос: третья строка «+700 с сентября»', () => {
    const { texts } = render(
      row({
        name: 'Развлечения',
        limit: 600_000,
        carryIn: 70_000,
        available: 670_000,
        spent: 214_000,
        remaining: 456_000,
      }),
      { x: 210, y: 285, width: 168, height: 130 },
    );
    expect(texts.some((t) => t.includes('+700') && t.includes('с сентября'))).toBe(true);
  });

  it('низкая плитка: одна строка, без «потрачено из»', () => {
    const { texts } = render(
      row({ name: 'Подписки', limit: 250_000, available: 250_000, spent: 234_000, remaining: 16_000, state: 'near' }),
      { x: 210, y: 555, width: 168, height: 49 },
    );
    expect(texts).toEqual(['Подписки', `160${NB}₽`]);
  });

  it('крупный шрифт: остаток остаётся, лишние строки прячутся', () => {
    const carryRow = row({
      name: 'Развлечения',
      limit: 600_000,
      carryIn: 70_000,
      available: 670_000,
      spent: 214_000,
      remaining: 456_000,
    });
    const rect = { x: 210, y: 285, width: 168, height: 130 };
    const normal = render(carryRow, rect, 1).texts;
    const large = render(carryRow, rect, 2).texts;
    expect(large).toContain(`4${NB}560${NB}₽`);
    expect(large.length).toBeLessThan(normal.length);
  });

  it('у плитки есть подпись для TalkBack', () => {
    const { tree } = render(row({}));
    const node = tree.root.findByProps({ accessible: true });
    expect(node.props.accessibilityLabel).toBe('Продукты, осталось 6 760 рублей из 18 000, потрачено 62 процента');
  });

  it('размер и положение берутся из раскладки', () => {
    const { tree } = render(row({}), { x: 12, y: 317, width: 194, height: 163 });
    const style = tree.root.findByProps({ accessible: true }).props.style;
    expect(JSON.stringify(style)).toContain('"left":12');
    expect(JSON.stringify(style)).toContain('"height":163');
  });
});
```

```tsx
import { ScrollView, View } from 'react-native';
import { act, create } from 'react-test-renderer';

import type { BudgetRow } from '@/entities/budget';

import { Mosaic } from './Mosaic';
import { Tile } from './Tile';

const row = (i: number, patch: Partial<BudgetRow> = {}): BudgetRow => ({
  categoryId: `c${i}`,
  name: `Категория ${i}`,
  icon: 'house',
  hasLimit: true,
  limit: 100_000 + i,
  carryIn: 0,
  available: 100_000 + i,
  spent: 10_000,
  remaining: 90_000 + i,
  state: 'normal',
  ...patch,
});

/** Рендерит мозаику и сообщает ей размер области, как это делает onLayout на устройстве. */
function render(rows: BudgetRow[], size = { width: 390, height: 608 }) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Mosaic rows={rows} carryFrom="сентября" />);
  });
  const root = tree.root.findAllByType(View)[0]!;
  act(() => {
    root.props.onLayout({ nativeEvent: { layout: size } });
  });
  return tree;
}

describe('Mosaic', () => {
  it('до измерения области плиток нет', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Mosaic rows={[row(1)]} carryFrom="сентября" />);
    });
    expect(tree.root.findAllByType(Tile)).toHaveLength(0);
  });

  it('после измерения — по плитке на категорию, без прокрутки', () => {
    const tree = render(Array.from({ length: 8 }, (_, i) => row(i)));
    expect(tree.root.findAllByType(Tile)).toHaveLength(8);
    expect(tree.root.findAllByType(ScrollView)).toHaveLength(0);
  });

  it('много категорий — область прокручивается, плитки не сжимаются ниже минимума', () => {
    const tree = render(Array.from({ length: 30 }, (_, i) => row(i)));
    expect(tree.root.findAllByType(ScrollView)).toHaveLength(1);
    for (const tile of tree.root.findAllByType(Tile)) expect(tile.props.rect.height).toBeGreaterThanOrEqual(48);
  });

  it('без категорий ничего не рисует и не падает', () => {
    expect(render([]).root.findAllByType(Tile)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/widgets/budget-mosaic/ui`
Expected: FAIL — `Cannot find module './Tile'`, `'./Mosaic'`.

- [ ] **Step 3: Реализация**

`src/widgets/budget-mosaic/ui/Tile.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { formatMoney } from '@/shared/lib/money';
import { radii } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { planTileText } from '../model/tilePlan';
import { tileLabel } from '../model/tileLabel';

export interface TileRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const rub = (v: number) => formatMoney(v, { kopecks: 'never' });
const plain = (v: number) => formatMoney(v, { kopecks: 'never', currency: false });

/** Плитка категории (DESIGN.md, C-main): площадь задаёт раскладка, заливка снизу — доля потраченного. */
export function Tile({
  row,
  rect,
  carryFrom,
  fontScale,
}: {
  row: BudgetRow;
  rect: TileRect;
  carryFrom: string;
  /** Масштаб системного шрифта: от него зависит, сколько строк поместится в плитку. */
  fontScale: number;
}) {
  const t = useTokens();
  const plan = planTileText({ width: rect.width, height: rect.height, fontScale, hasCarry: row.carryIn !== 0 });

  const palette =
    row.state === 'over'
      ? { background: t.over.tile, fill: null, ink: t.over.text, secondary: t.over.text, carry: t.over.text }
      : row.state === 'near'
        ? { background: t.near.tile, fill: t.near.fill, ink: t.near.text, secondary: t.near.text, carry: t.near.text }
        : { background: t.tile, fill: t.fill, ink: t.ink, secondary: t.inkSecondary, carry: t.carry };

  const fillPercent =
    palette.fill && row.hasLimit && row.available > 0 ? Math.min(100, (row.spent / row.available) * 100) : 0;
  const amount = rub(row.hasLimit ? row.remaining : row.spent);
  const caption = row.hasLimit ? `${plain(row.spent)} из ${plain(row.limit)}` : 'без лимита';

  return (
    <View
      accessible
      accessibilityLabel={tileLabel(row)}
      style={[
        styles.tile,
        { left: rect.x, top: rect.y, width: rect.width, height: rect.height, backgroundColor: palette.background },
      ]}
    >
      {fillPercent > 0 && (
        <View style={[styles.fill, { height: `${fillPercent}%`, backgroundColor: palette.fill ?? undefined }]} />
      )}
      {plan.mode === 'row' ? (
        <View style={[styles.rowMode, { paddingHorizontal: plan.padHorizontal }]}>
          <View style={styles.nameRow}>
            <AppIcon name={row.icon} size={16} color={palette.ink} />
            <AppText variant="tileName" color={palette.ink} numberOfLines={1} style={styles.shrink}>
              {row.name}
            </AppText>
          </View>
          <AppText variant="tileAmount" color={palette.ink} numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>
            {amount}
          </AppText>
        </View>
      ) : (
        <View style={{ paddingVertical: plan.padVertical, paddingHorizontal: plan.padHorizontal, gap: 2 }}>
          <View style={styles.nameRow}>
            <AppIcon name={row.icon} size={18} color={palette.ink} />
            <AppText variant="tileName" color={palette.ink} numberOfLines={1} style={styles.shrink}>
              {row.name}
            </AppText>
          </View>
          <AppText
            variant="tileAmount"
            color={palette.ink}
            numberOfLines={1}
            style={{
              fontSize: plan.amountSize,
              lineHeight: Math.ceil(plan.amountSize * 1.25),
              letterSpacing: -0.02 * plan.amountSize,
              marginTop: plan.amountSize >= 30 ? 6 : plan.amountSize >= 24 ? 4 : 2,
            }}
          >
            {amount}
          </AppText>
          {plan.showCaption && (
            <AppText variant="caption" color={palette.secondary} numberOfLines={1}>
              {caption}
            </AppText>
          )}
          {plan.showCarry && (
            <View style={styles.carryRow}>
              <AppIcon name="arrow-down-right" size={12} color={palette.carry} strokeWidth={2} />
              <AppText variant="caption" weight={600} color={palette.carry} numberOfLines={1}>
                {formatMoney(row.carryIn, { sign: 'always', kopecks: 'never', currency: false })} с {carryFrom}
              </AppText>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', borderRadius: radii.tile, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  carryRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowMode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
```

`src/widgets/budget-mosaic/ui/Mosaic.tsx`:

```tsx
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { layoutMosaic } from '@/shared/lib/mosaic';
import { layout } from '@/shared/theme/tokens';

import { tileWeight } from '../model/weights';
import { Tile } from './Tile';

/** Мозаика бюджета месяца: плитки по категориям; раскладку считает layoutMosaic, область измеряется onLayout. */
export function Mosaic({ rows, carryFrom }: { rows: BudgetRow[]; carryFrom: string }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { fontScale } = useWindowDimensions();

  const mosaic = useMemo(
    () =>
      size
        ? layoutMosaic(
            rows.map((row) => ({ id: row.categoryId, weight: tileWeight(row) })),
            {
              width: size.width,
              height: size.height,
              gap: layout.gap,
              minTile: layout.minTile,
              sidePad: layout.sidePad,
              verticalPad: layout.gap,
              minColumnShare: layout.minColumnShare,
            },
          )
        : null,
    [rows, size],
  );

  const rowById = useMemo(() => new Map(rows.map((row) => [row.categoryId, row])), [rows]);
  const tiles = mosaic?.tiles.map((rect) => {
    const row = rowById.get(rect.id);
    return row ? <Tile key={rect.id} row={row} rect={rect} carryFrom={carryFrom} fontScale={fontScale} /> : null;
  });

  return (
    <View
      style={styles.root}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {mosaic &&
        size &&
        (mosaic.contentHeight > size.height ? (
          <ScrollView>
            <View style={{ height: mosaic.contentHeight }}>{tiles}</View>
          </ScrollView>
        ) : (
          tiles
        ))}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
```

`src/widgets/budget-mosaic/index.ts`:

```ts
export { Mosaic } from './ui/Mosaic';
export { tileLabel } from './model/tileLabel';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/widgets/budget-mosaic`
Expected: PASS — всего в срезе 39 тестов (модель 28, `Tile` 7, `Mosaic` 4).

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/widgets/budget-mosaic
git commit -m "feat: виджет budget-mosaic — плитки с заливкой, прокруткой и крупным шрифтом"
```

---

### Task 6: `widgets/budget-header` и `widgets/coin-tray`

**Files:**
- Create: `src/widgets/budget-header/ui/BudgetHeader.tsx`, `BudgetHeader.test.tsx`, `src/widgets/budget-header/index.ts`
- Create: `src/widgets/coin-tray/ui/Coin.tsx`, `Coin.test.tsx`, `CoinTray.tsx`, `src/widgets/coin-tray/index.ts`

**Interfaces (Consumes):** `AppIcon` (задача 2); `useTokens`, `useCoinIconColors` (задача 2); `AppText`; `formatMoney`.

**Interfaces (Produces):**

```ts
// @/widgets/budget-header
export interface BudgetHeaderProps { title: string; remaining: Kopecks; summary: string; notificationCount: number }
export function BudgetHeader(props: BudgetHeaderProps): ReactElement;   // кнопка периода и колокольчик пока без действия
// @/widgets/coin-tray
export interface TrayIncome { id: string; name: string; icon: string }
export interface TrayAccount extends TrayIncome { color: string; balance: Kopecks }
export function CoinTray(props: { income: TrayIncome[]; accounts: TrayAccount[] }): ReactElement;
```

- [ ] **Step 1: Тесты** — `BudgetHeader.test.tsx` и `Coin.test.tsx`:

```tsx
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { BudgetHeader } from './BudgetHeader';

const NB = '\u00A0';

function render(notificationCount: number) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <BudgetHeader
        title="Октябрь"
        remaining={2_239_000}
        summary="17 дней до конца периода"
        notificationCount={notificationCount}
      />,
    );
  });
  return tree;
}

const texts = (tree: ReturnType<typeof create>) =>
  tree.root
    .findAllByType(Text)
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children)));

describe('BudgetHeader', () => {
  it('показывает период и «Осталось …»', () => {
    expect(texts(render(0))).toEqual(['Октябрь', `Осталось 22${NB}390${NB}₽`]);
  });

  it('бейдж колокольчика виден, только если есть новые операции', () => {
    expect(texts(render(0))).not.toContain('3');
    expect(texts(render(3))).toContain('3');
  });

  it('подписи для TalkBack: период, остаток с итогом дня, колокольчик', () => {
    const labels = (count: number) =>
      // findAll отдаёт и составные, и host-элементы с одним и тем же пропсом — оставляем только host
      render(count)
        .root.findAll((n) => typeof n.type === 'string' && typeof n.props.accessibilityLabel === 'string')
        .map((n) => n.props.accessibilityLabel as string);
    expect(labels(0)).toEqual([
      'Выбрать период: Октябрь',
      `Осталось 22${NB}390${NB}₽. 17 дней до конца периода`,
      'Из уведомлений',
    ]);
    expect(labels(3)).toContain('Из уведомлений: 3 ждут подтверждения');
  });
});
```

```tsx
import { act, create } from 'react-test-renderer';

import { Coin } from './Coin';

const NB = '\u00A0';

function label(element: React.ReactElement) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(element);
  });
  return tree.root.findByProps({ accessible: true }).props.accessibilityLabel as string;
}

describe('Coin', () => {
  it('монета дохода подписана «доход»', () => {
    expect(label(<Coin kind="income" name="Зарплата" icon="arrow-down-to-line" />)).toBe('Зарплата, доход');
  });

  it('монета счёта подписана балансом', () => {
    expect(label(<Coin kind="account" name="Основная" icon="credit-card" color="violet" balance={4_821_500} />)).toBe(
      `Основная, баланс 48${NB}215${NB}₽`,
    );
  });

  it('неизвестный цвет счёта не роняет экран', () => {
    expect(() =>
      label(<Coin kind="account" name="Счёт" icon="banknote" color="неизвестный" balance={0} />),
    ).not.toThrow();
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/widgets/budget-header src/widgets/coin-tray`
Expected: FAIL — `Cannot find module './BudgetHeader'`, `'./Coin'`.

- [ ] **Step 3: Реализация**

`src/widgets/budget-header/ui/BudgetHeader.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { layout } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

export interface BudgetHeaderProps {
  /** «Октябрь» или «10 окт – 9 ноя». */
  title: string;
  remaining: Kopecks;
  /** Подпись для TalkBack: сколько дней осталось и сколько можно тратить в день. */
  summary: string;
  /** Число новых операций из уведомлений; 0 — бейдж скрыт. */
  notificationCount: number;
  onPeriodPress?: () => void;
  onNotificationsPress?: () => void;
}

/** Шапка главного экрана (C-main): период, пилюля «Осталось …», колокольчик «Из уведомлений» с бейджем. */
export function BudgetHeader({
  title,
  remaining,
  summary,
  notificationCount,
  onPeriodPress,
  onNotificationsPress,
}: BudgetHeaderProps) {
  const t = useTokens();
  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Выбрать период: ${title}`}
        onPress={onPeriodPress}
        style={styles.period}
      >
        <AppText variant="titleApp" style={{ letterSpacing: -0.22 }}>
          {title}
        </AppText>
        <AppIcon name="chevron-down" size={20} color={t.inkSecondary} strokeWidth={2} />
      </Pressable>
      <View style={styles.right}>
        <View
          accessible
          accessibilityLabel={`Осталось ${formatMoney(remaining, { kopecks: 'never' })}. ${summary}`}
          style={[styles.pill, { backgroundColor: t.tonal }]}
        >
          <AppText variant="label" color={t.onTonal}>
            Осталось {formatMoney(remaining, { kopecks: 'never' })}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            notificationCount > 0 ? `Из уведомлений: ${notificationCount} ждут подтверждения` : 'Из уведомлений'
          }
          onPress={onNotificationsPress}
          style={styles.bell}
        >
          <AppIcon name="bell" size={24} color={t.ink} />
          {notificationCount > 0 && (
            <View style={[styles.badge, { backgroundColor: t.accent }]}>
              <AppText variant="caption" weight={700} color={t.onAccent} style={styles.badgeText}>
                {notificationCount}
              </AppText>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    minHeight: layout.header,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 4,
  },
  period: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', gap: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  pill: { minHeight: 32, borderRadius: 16, paddingHorizontal: 14, justifyContent: 'center' },
  bell: { width: layout.touch, height: layout.touch, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, lineHeight: 14 },
});
```

`src/widgets/budget-header/index.ts`:

```ts
export { BudgetHeader, type BudgetHeaderProps } from './ui/BudgetHeader';
```

`src/widgets/coin-tray/ui/Coin.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { type CoinColor } from '@/shared/theme/tokens';
import { useCoinColors, useCoinIconColors, useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

export type CoinProps =
  | { kind: 'income'; name: string; icon: string }
  | { kind: 'account'; name: string; icon: string; color: string; balance: Kopecks };

const isCoinColor = (value: string, palette: Record<CoinColor, string>): value is CoinColor => value in palette;

/** Монета-пилюля лотка: доход — кольцо цвета accent без заливки, счёт — цветной круг со значком и балансом. */
export function Coin(props: CoinProps) {
  const t = useTokens();
  const fills = useCoinColors();
  const icons = useCoinIconColors();
  const income = props.kind === 'income';
  const colorKey: CoinColor = !income && isCoinColor(props.color, fills) ? props.color : 'violet';

  return (
    <View
      accessible
      accessibilityLabel={
        income ? `${props.name}, доход` : `${props.name}, баланс ${formatMoney(props.balance, { kopecks: 'never' })}`
      }
      style={[styles.pill, income ? { borderWidth: 2, borderColor: t.accent } : { backgroundColor: t.surface }]}
    >
      <View
        style={[
          styles.avatar,
          income ? { borderWidth: 2, borderColor: t.accent } : { backgroundColor: fills[colorKey] },
        ]}
      >
        {!income && <View style={styles.innerRing} />}
        <AppIcon name={props.icon} size={income ? 20 : 18} color={income ? t.accent : icons[colorKey]} />
      </View>
      <View>
        <AppText variant="label" weight={600} style={styles.name}>
          {props.name}
        </AppText>
        <AppText variant="caption" color={t.inkSecondary}>
          {income ? 'доход' : formatMoney(props.balance, { kopecks: 'never' })}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: 28,
  },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  innerRing: {
    position: 'absolute',
    top: 4,
    right: 4,
    bottom: 4,
    left: 4,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  name: { fontSize: 13, lineHeight: 16 },
});
```

`src/widgets/coin-tray/ui/CoinTray.tsx`:

```tsx
import { ScrollView, StyleSheet } from 'react-native';

import type { Kopecks } from '@/shared/lib/money';
import { layout } from '@/shared/theme/tokens';

import { Coin } from './Coin';

export interface TrayIncome {
  id: string;
  name: string;
  icon: string;
}
export interface TrayAccount extends TrayIncome {
  color: string;
  balance: Kopecks;
}

/** Лоток монет (C-main): горизонтальная лента, сначала монеты дохода, затем счета. Пока только вид, без жестов. */
export function CoinTray({ income, accounts }: { income: TrayIncome[]; accounts: TrayAccount[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.root}
      contentContainerStyle={styles.content}
    >
      {income.map((coin) => (
        <Coin key={coin.id} kind="income" name={coin.name} icon={coin.icon} />
      ))}
      {accounts.map((coin) => (
        <Coin
          key={coin.id}
          kind="account"
          name={coin.name}
          icon={coin.icon}
          color={coin.color}
          balance={coin.balance}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 0, height: layout.tray },
  content: { paddingHorizontal: layout.sidePad, paddingVertical: 8, gap: 8, alignItems: 'center' },
});
```

`src/widgets/coin-tray/index.ts`:

```ts
export { CoinTray, type TrayAccount, type TrayIncome } from './ui/CoinTray';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/widgets/budget-header src/widgets/coin-tray`
Expected: PASS — `BudgetHeader` 3 теста, `Coin` 3 теста.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/widgets/budget-header src/widgets/coin-tray
git commit -m "feat: виджеты budget-header и coin-tray — шапка и лоток монет"
```

---

### Task 7: Страница «Бюджет» и удаление временной сводки

**Files:**
- Create: `src/pages/budget/model/useBudgetPage.ts`
- Modify: `src/pages/budget/ui/BudgetPage.tsx` (заменить целиком)
- Delete: `src/widgets/budget-summary/` (весь каталог)

**Interfaces (Consumes):** `listAccounts`, `getAccountBalances` (`@/entities/account`); `getBudgetOverview`, `BudgetOverview` (`@/entities/budget`); `listCategories` (`@/entities/category`); `getSettings` (`@/entities/settings`); `db` (`@/shared/db/client`); `useDataVersion`; `Mosaic`, `BudgetHeader`, `CoinTray` (задачи 5–6); `pluralRu`, `periodTitle`, `monthNameGenitive`, `shiftPeriod`.

**Interfaces (Produces):** `BudgetPage` из `@/pages/budget` (как и раньше — маршрут `src/app/(tabs)/index.tsx` не меняется).

- [ ] **Step 1: Хук данных** — `src/pages/budget/model/useBudgetPage.ts`:

```ts
import { useEffect, useState } from 'react';

import { getAccountBalances, listAccounts } from '@/entities/account';
import { type BudgetOverview, getBudgetOverview } from '@/entities/budget';
import { listCategories } from '@/entities/category';
import { getSettings } from '@/entities/settings';
import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';
import type { Kopecks } from '@/shared/lib/money';
import { type DateKey, toDateKey } from '@/shared/lib/period';

export interface BudgetPageData {
  today: DateKey;
  overview: BudgetOverview;
  income: { id: string; name: string; icon: string }[];
  accounts: { id: string; name: string; icon: string; color: string; balance: Kopecks }[];
}

type State = { data: BudgetPageData | null; error: Error | null };

async function load(): Promise<BudgetPageData> {
  const today = toDateKey(new Date());
  const settings = await getSettings(db);
  const [overview, accounts, balances, income] = await Promise.all([
    getBudgetOverview(db, today, settings),
    listAccounts(db),
    getAccountBalances(db),
    listCategories(db, 'income'),
  ]);
  return {
    today,
    overview,
    income: income.map(({ id, name, icon }) => ({ id, name, icon })),
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      icon: a.icon,
      color: a.color,
      balance: balances[a.id] ?? 0,
    })),
  };
}

/** Данные главного экрана; пересчитываются после каждого изменения базы и при возврате в приложение. */
export function useBudgetPage(): State {
  const version = useDataVersion();
  const [state, setState] = useState<State>({ data: null, error: null });
  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => !cancelled && setState({ data, error: null }),
      (e: unknown) => !cancelled && setState({ data: null, error: e instanceof Error ? e : new Error(String(e)) }),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);
  return state;
}
```

- [ ] **Step 2: Страница** — `src/pages/budget/ui/BudgetPage.tsx` заменить целиком:

```tsx
import { StyleSheet, View } from 'react-native';

import { BudgetHeader } from '@/widgets/budget-header';
import { Mosaic } from '@/widgets/budget-mosaic';
import { CoinTray } from '@/widgets/coin-tray';
import { formatMoney } from '@/shared/lib/money';
import { monthNameGenitive, periodTitle, shiftPeriod } from '@/shared/lib/period';
import { pluralRu } from '@/shared/lib/plural';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';

import { useBudgetPage } from '../model/useBudgetPage';

const DAYS = ['день', 'дня', 'дней'] as const;

/** Главный экран (макет C-main): шапка, мозаика категорий, лоток монет. Нижнюю навигацию рисует layout вкладок. */
export function BudgetPage() {
  const { data, error } = useBudgetPage();
  if (error) {
    return (
      <Screen>
        <View style={styles.message}>
          <AppText>Не удалось посчитать бюджет: {error.message}</AppText>
        </View>
      </Screen>
    );
  }
  if (!data) return <Screen />;

  const { overview, today } = data;
  const summary = `${overview.daysLeft} ${pluralRu(overview.daysLeft, DAYS)} до конца периода, по ${formatMoney(overview.perDay, { kopecks: 'never' })} в день`;
  return (
    <Screen>
      <BudgetHeader
        title={periodTitle(overview.period, overview.startDay, today)}
        remaining={overview.totalRemaining}
        summary={summary}
        notificationCount={0}
      />
      <Mosaic rows={overview.rows} carryFrom={monthNameGenitive(shiftPeriod(overview.period, -1))} />
      <CoinTray income={data.income} accounts={data.accounts} />
    </Screen>
  );
}

const styles = StyleSheet.create({ message: { padding: 20 } });
```

- [ ] **Step 3: Удалить временную сводку**

```bash
git rm -r src/widgets/budget-summary
grep -rn "budget-summary" src && echo "ОСТАЛИСЬ ССЫЛКИ" || echo "ссылок нет"
```

Expected: `ссылок нет`. Если у удалённого `budget-summary` были тесты, они уходят вместе с каталогом.

- [ ] **Step 4: Полная проверка**

```bash
npm run typecheck && npm run lint && npm test
npx expo export --platform android --clear --output-dir /tmp/coinkeeper-export-2a
```

Expected: типы и линт чистые; все наборы проходят (в проекте-эталоне 312 тестов в 27 наборах); последняя команда пишет `android bundles (1)`. Каталог `/tmp/coinkeeper-export-2a` после проверки удалить.

- [ ] **Step 5: Коммит**

```bash
git add -A src
git commit -m "feat: главный экран по макету C-main — шапка, мозаика, лоток монет; временная сводка удалена"
```

---

## Приёмка на телефоне (после всех задач, делает контроллер)

1. `npm run adb`, `npm start`, открыть приложение; «Ещё» → «Загрузить демо-данные».
2. Вкладка «Бюджет»: «Осталось 22 390 ₽», 8 плиток с размерами макета (Продукты 194×309, Подписки 168×49 в одну строку), лоток: «доход», «Основная», «Накопления», «Наличные».
3. Скриншот `adb exec-out screencap -p`, сравнить с C-main в светлой и тёмной темах; масштаб шрифта 1,3 — остаток не обрезается.
