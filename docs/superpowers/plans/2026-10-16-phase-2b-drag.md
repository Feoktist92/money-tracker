# Монеты: фаза 2b — перетаскивание монет — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** на главном экране монету лотка берут долгим нажатием и перетаскивают на цель: доход → счёт, счёт → плитка категории или другой счёт. Цели подсвечиваются, недопустимые тускнеют, бросок мимо возвращает монету пружиной. Результат броска (откуда, куда) попадает в хранилище; страница показывает по нему временное уведомление, шторка суммы будет в 2c.

**Architecture:** новый срез `features/coin-drag`: чистая модель (правила, хит-тест, хранилище на zustand, реестр целей, визуальные состояния), жест Gesture Handler 2.32 + Reanimated 4.5 (колбэки на потоке UI, в JS уходят только смена цели и конец жеста) и слой призрака `DragLayer`, подключённый в корневом `_layout.tsx`. Виджеты `coin-tray` и `budget-mosaic` импортируют `@/features/coin-drag`, друг друга не знают; страница `pages/budget` читает результат броска.

**Tech Stack:** Expo SDK 57, React Native 0.86, React Compiler, react-native-gesture-handler ~2.32 (билдер `Gesture.Pan()`), react-native-reanimated 4.5.1 + react-native-worklets 0.10.1 (`scheduleOnRN`), expo-haptics, **zustand 5** (новая зависимость, чисто JS: пересборка dev-клиента не нужна), Jest 29 + jest-expo + react-test-renderer.

**Spec:** `docs/superpowers/specs/2026-10-16-phase-2b-drag-design.md`. Источники: `docs/DESIGN.md` («Перетаскивание», «Цвет»), `docs/PLAN.md` §6–8.

**Проверено:** весь код этого плана прогнан в копии проекта поверх ветки `feat/phase-2a-mosaic`: 363 теста в 34 наборах, `tsc` без ошибок, `expo lint` без замечаний, `npx expo export --platform android` собирает бандл. **Не проверено:** сам жест, призрак и взаимодействие с прокруткой лотка — в Jest они заменены заглушками, это принимается на телефоне (см. спеку, §3).

## Global Constraints

- Платформа только Android; нативных модулей не добавляем. Пакеты ставить только `npx expo install <pkg>`.
- FSD (`AGENTS.md`): слои `app → pages → widgets → features → entities → shared`, импорт только вниз; срезы одного слоя друг друга не импортируют (виджеты `coin-tray` и `budget-mosaic` независимы, оба берут жест из `features/coin-drag`); срез снаружи — только через `index.ts`; внутри своего среза — относительные пути; `features/coin-drag` зависит только от `shared`.
- API жестов — **билдер Gesture Handler 2.32** (`Gesture.Pan()…`), не `usePanGesture` (это API 3.x). Из воркилета в JS — `scheduleOnRN` из `react-native-worklets`, не `runOnJS`. Функция, передаваемая в `scheduleOnRN`, определена в JS-области (тело компонента или модуль), не внутри воркилета.
- React Compiler lint (`react-hooks/immutability`, `react-hooks/refs`): значения Reanimated меняются не в хуках, а в обычных функциях (`coinGesture.ts`, `dragActions.ts`); единственное исключение — осознанный `eslint-disable-next-line react-hooks/refs` в `useCoinDrag.ts` (ref читается только в обработчике жеста).
- Цвета — только из токенов (`useTokens()`, `useCoinColors()`, `useCoinIconColors()`); исключение — тень призрака и белое кольцо на цветной монете (`#000`, `rgba(255,255,255,…)`), как в макете.
- Координаты жеста и целей — координаты окна (`absoluteX/Y` и `measureInWindow`). Цели измеряются в момент активации жеста, не по `onLayout`. У измеряемых `View` на Android `collapsable={false}`.
- В исходниках неразрывный пробел и минус — эскейпами ` `, `−`.
- Тексты интерфейса — на русском. Файлы кода записывать **дословно** как в плане.
- Коммиты — Conventional Commits с описанием на русском, без строк `Co-Authored-By`. Хук `pre-commit` сам запускает lint-staged, `npm run typecheck` и все тесты.
- Перед каждым коммитом: `npm test`, `npm run typecheck`, `npm run lint` — без ошибок и без предупреждений в выводе тестов.

## Review Focus

1. **Бросок мимо и «чужие» ключи.** Ключ цели, которой нет среди допустимых, считается броском мимо (возврат пружиной); повторный и лишний `finish` безопасны. Тесты — задача 1 (`dragStore`).
2. **Одинаковые id у разных видов.** У монеты дохода и счёта может совпасть id: исходной считается только монета того же вида. Тесты — задача 1 (`rules`, `visuals`).
3. **Зазоры и границы.** Щель между плитками и пустое место не цель; левая/верхняя граница входит, правая/нижняя нет. Тесты — задача 1 (`hitTest`).
4. **Размонтированные и нулевые цели.** Цель, которой уже нет на экране или у которой нулевой размер, не попадает в хит-тест; старая отмена регистрации не сносит новую. Тесты — задача 1 (`registry`).
5. **Вид во время жеста.** Доход в руке: плитки расхода тускнеют, монеты счетов — цели; счёт в руке: плитки яркие, исходная монета пунктирная, чужая монета дохода тускнеет; без жеста вид обычный. Тесты — задача 3 (`Tile`, `Coin`).

---

## File Structure

```
package.json, package-lock.json                       # zustand (задача 1)
src/features/coin-drag/model/                         # задача 1: чистая модель + тесты
  types.ts rules.ts hitTest.ts dragStore.ts registry.ts visuals.ts (+ *.test.ts)
src/shared/theme/tokens/tokens.ts                     # токен dropTarget (задача 2)
src/features/coin-drag/model/                         # задача 2: жест и анимация
  motion.ts dragActions.ts coinGesture.ts useCoinDrag.ts useDropTarget.ts
src/features/coin-drag/ui/DragLayer.tsx, src/features/coin-drag/index.ts   # задача 2
jest.setup.ts                                         # заглушки Reanimated/Worklets/Gesture Handler (задача 3)
src/widgets/coin-tray/ui/Coin.tsx CoinTray.tsx (+Coin.test.tsx)            # задача 3
src/widgets/budget-mosaic/ui/Tile.tsx (+Tile.test.tsx)                     # задача 3
src/pages/budget/model/dropNotice.ts (+test), src/pages/budget/ui/BudgetPage.tsx   # задача 4
src/app/_layout.tsx                                   # DragLayer в корне (задача 4)
```

---

### Task 1: zustand и модель жеста — правила, хит-тест, хранилище, реестр целей, виды

**Files:**
- Modify: `package.json`, `package-lock.json` (через `npx expo install zustand`)
- Create: `src/features/coin-drag/model/types.ts`, `rules.ts`, `rules.test.ts`, `hitTest.ts`, `hitTest.test.ts`, `dragStore.ts`, `dragStore.test.ts`, `registry.ts`, `registry.test.ts`, `visuals.ts`, `visuals.test.ts`

**Interfaces (Produces):**

```ts
// types.ts
export interface DragSource { kind: 'income' | 'account'; id: string; name: string; icon: string; color?: string }
export interface DropTargetInfo { kind: 'account' | 'category'; id: string; name: string }
export interface TargetRect { key: string; x: number; y: number; width: number; height: number }
export const targetKey: (t: Pick<DropTargetInfo, 'kind' | 'id'>) => string;        // 'category:food'
// rules.ts
export function canDrop(source: DragSource, target: DropTargetInfo): boolean;
// hitTest.ts (воркилет)
export function hitTest(x: number, y: number, rects: readonly TargetRect[]): string | null;
// dragStore.ts
export type DragPhase = 'idle' | 'dragging' | 'returning';
export interface DropResult { source: DragSource; target: DropTargetInfo }
export const useDragStore;   // zustand: phase, source, hoverKey, candidates, dropped, begin/setHover/finish/settle/clearDrop
// registry.ts
export function registerTarget(info: DropTargetInfo, ref: RefObject<View | null>): () => void;
export function collectCandidates(source: DragSource): RegisteredTarget[];
export function measureView(ref): Promise<WindowBox | null>;
export function measureTargets(candidates): Promise<TargetRect[]>;
// visuals.ts
export type TargetVisual = 'idle' | 'valid' | 'hover' | 'dimmed';
export type CoinVisual = TargetVisual | 'source';
export function targetVisual(snapshot: DragSnapshot, target: DropTargetInfo): TargetVisual;
export function coinVisual(snapshot: DragSnapshot, self: DragSource, asTarget: DropTargetInfo | null): CoinVisual;
```

- [ ] **Step 1: Установить zustand**

Run: `npx expo install zustand`
Expected: в `package.json` появляется `"zustand": "^5.0.15"` (или совместимая 5.x), `package-lock.json` обновлён, нативных изменений нет.

- [ ] **Step 2: Типы** — `src/features/coin-drag/model/types.ts`:

```ts
/** Что тянут: монета дохода (категория дохода) или монета счёта. */
export interface DragSource {
  kind: 'income' | 'account';
  id: string;
  name: string;
  /** Имя значка из реестра AppIcon, для призрака монеты. */
  icon: string;
  /** Ключ цвета счёта (accounts.color); у монеты дохода нет. */
  color?: string;
}

/** Куда можно бросить: монета счёта в лотке или плитка категории расхода. */
export interface DropTargetInfo {
  kind: 'account' | 'category';
  id: string;
  name: string;
}

/** Прямоугольник цели в координатах окна, измеренный в момент начала жеста. */
export interface TargetRect {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const targetKey = (target: Pick<DropTargetInfo, 'kind' | 'id'>): string => `${target.kind}:${target.id}`;
```

- [ ] **Step 3: Тесты правил и хит-теста** — `rules.test.ts`, `hitTest.test.ts`:

```ts
import { canDrop } from './rules';
import type { DragSource, DropTargetInfo } from './types';

const income: DragSource = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' };
const main: DragSource = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' };
const savings: DropTargetInfo = { kind: 'account', id: 'savings', name: 'Накопления' };
const mainAsTarget: DropTargetInfo = { kind: 'account', id: 'main', name: 'Основная' };
const food: DropTargetInfo = { kind: 'category', id: 'food', name: 'Продукты' };

describe('canDrop', () => {
  it('доход можно бросить только на счёт', () => {
    expect(canDrop(income, savings)).toBe(true);
    expect(canDrop(income, food)).toBe(false);
  });

  it('счёт можно бросить на категорию', () => {
    expect(canDrop(main, food)).toBe(true);
  });

  it('счёт можно бросить на другой счёт, но не на себя', () => {
    expect(canDrop(main, savings)).toBe(true);
    expect(canDrop(main, mainAsTarget)).toBe(false);
  });

  it('совпадение id монеты дохода и счёта не мешает: проверяется и вид', () => {
    const sameId: DropTargetInfo = { kind: 'account', id: 'salary', name: 'Счёт с тем же id' };
    expect(canDrop(income, sameId)).toBe(true);
  });
});
```

```ts
import { hitTest } from './hitTest';
import type { TargetRect } from './types';

const rects: TargetRect[] = [
  { key: 'category:a', x: 12, y: 4, width: 194, height: 309 },
  { key: 'category:b', x: 12, y: 317, width: 194, height: 163 },
  { key: 'account:main', x: 210, y: 4, width: 168, height: 156 },
];

describe('hitTest', () => {
  it('находит плитку под пальцем', () => {
    expect(hitTest(100, 100, rects)).toBe('category:a');
    expect(hitTest(100, 400, rects)).toBe('category:b');
    expect(hitTest(300, 50, rects)).toBe('account:main');
  });

  it('зазор между плитками и пустое место — не цель', () => {
    expect(hitTest(100, 314, rects)).toBeNull();
    expect(hitTest(208, 100, rects)).toBeNull();
    expect(hitTest(0, 0, rects)).toBeNull();
    expect(hitTest(100, 100, [])).toBeNull();
  });

  it('границы: левая и верхняя входят, правая и нижняя нет', () => {
    expect(hitTest(12, 4, rects)).toBe('category:a');
    expect(hitTest(206, 100, rects)).toBeNull();
    expect(hitTest(100, 313, rects)).toBeNull();
  });

  it('при пересечении побеждает последний прямоугольник', () => {
    const overlapping: TargetRect[] = [
      { key: 'category:low', x: 0, y: 0, width: 100, height: 100 },
      { key: 'category:high', x: 50, y: 50, width: 100, height: 100 },
    ];
    expect(hitTest(75, 75, overlapping)).toBe('category:high');
    expect(hitTest(25, 25, overlapping)).toBe('category:low');
  });
});
```

- [ ] **Step 4: Тесты хранилища, реестра и видов** — `dragStore.test.ts`, `registry.test.ts`, `visuals.test.ts`:

```ts
import { useDragStore } from './dragStore';
import type { DragSource, DropTargetInfo } from './types';

const source: DragSource = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' };
const food: DropTargetInfo = { kind: 'category', id: 'food', name: 'Продукты' };
const savings: DropTargetInfo = { kind: 'account', id: 'savings', name: 'Накопления' };

const state = () => useDragStore.getState();

beforeEach(() => {
  useDragStore.setState({ phase: 'idle', source: null, hoverKey: null, candidates: {}, dropped: null });
});

describe('dragStore', () => {
  it('begin запоминает монету и допустимые цели', () => {
    state().begin(source, [food, savings]);
    expect(state().phase).toBe('dragging');
    expect(state().source).toEqual(source);
    expect(Object.keys(state().candidates)).toEqual(['category:food', 'account:savings']);
  });

  it('setHover работает только во время жеста', () => {
    state().setHover('category:food');
    expect(state().hoverKey).toBeNull();
    state().begin(source, [food]);
    state().setHover('category:food');
    expect(state().hoverKey).toBe('category:food');
    state().setHover(null);
    expect(state().hoverKey).toBeNull();
  });

  it('бросок на допустимую цель сохраняет результат и сбрасывает жест', () => {
    state().begin(source, [food, savings]);
    state().finish('category:food');
    expect(state().dropped).toEqual({ source, target: food });
    expect(state().phase).toBe('idle');
    expect(state().source).toBeNull();
    expect(state().candidates).toEqual({});
  });

  it('бросок мимо возвращает монету: фаза returning, результата нет', () => {
    state().begin(source, [food]);
    state().finish(null);
    expect(state().dropped).toBeNull();
    expect(state().phase).toBe('returning');
    state().settle();
    expect(state().phase).toBe('idle');
    expect(state().source).toBeNull();
  });

  it('ключ, которого нет среди допустимых целей, считается броском мимо', () => {
    state().begin(source, [food]);
    state().finish('category:unknown');
    expect(state().dropped).toBeNull();
    expect(state().phase).toBe('returning');
  });

  it('finish без жеста и повторный finish ничего не ломают', () => {
    state().finish('category:food');
    expect(state().dropped).toBeNull();
    state().begin(source, [food]);
    state().finish('category:food');
    state().finish('category:food');
    expect(state().dropped).toEqual({ source, target: food });
  });

  it('settle вне фазы returning не трогает жест, clearDrop очищает результат', () => {
    state().begin(source, [food]);
    state().settle();
    expect(state().phase).toBe('dragging');
    state().finish('category:food');
    state().clearDrop();
    expect(state().dropped).toBeNull();
  });
});
```

```ts
import type { RefObject } from 'react';
import type { View } from 'react-native';

import { collectCandidates, measureTargets, registerTarget } from './registry';
import type { DragSource, DropTargetInfo } from './types';

const fakeRef = (box: [number, number, number, number] | null): RefObject<View | null> =>
  ({
    current: box ? ({ measureInWindow: (cb: (...a: number[]) => void) => cb(...box) } as unknown as View) : null,
  }) as RefObject<View | null>;

const food: DropTargetInfo = { kind: 'category', id: 'food', name: 'Продукты' };
const savings: DropTargetInfo = { kind: 'account', id: 'savings', name: 'Накопления' };
const main: DropTargetInfo = { kind: 'account', id: 'main', name: 'Основная' };
const account: DragSource = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' };
const income: DragSource = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' };

let cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.forEach((fn) => fn());
  cleanups = [];
});
const register = (info: DropTargetInfo, box: [number, number, number, number] | null) => {
  const ref = fakeRef(box);
  cleanups.push(registerTarget(info, ref));
  return ref;
};

describe('registry', () => {
  it('collectCandidates оставляет только допустимые цели', () => {
    register(food, [0, 0, 10, 10]);
    register(savings, [0, 0, 10, 10]);
    register(main, [0, 0, 10, 10]);
    expect(
      collectCandidates(account)
        .map((c) => c.info.id)
        .sort(),
    ).toEqual(['food', 'savings']);
    expect(
      collectCandidates(income)
        .map((c) => c.info.id)
        .sort(),
    ).toEqual(['main', 'savings']);
  });

  it('отмена регистрации убирает цель', () => {
    const off = registerTarget(food, fakeRef([0, 0, 10, 10]));
    expect(collectCandidates(account)).toHaveLength(1);
    off();
    expect(collectCandidates(account)).toHaveLength(0);
  });

  it('старая отмена не сносит новую регистрацию того же ключа', () => {
    const offOld = registerTarget(food, fakeRef([0, 0, 10, 10]));
    cleanups.push(registerTarget(food, fakeRef([5, 5, 20, 20])));
    offOld();
    expect(collectCandidates(account)).toHaveLength(1);
  });

  it('measureTargets возвращает прямоугольники с ключами', async () => {
    register(food, [12, 4, 194, 309]);
    register(savings, [210, 4, 168, 156]);
    const rects = await measureTargets(collectCandidates(account));
    expect(rects).toEqual(
      expect.arrayContaining([
        { key: 'category:food', x: 12, y: 4, width: 194, height: 309 },
        { key: 'account:savings', x: 210, y: 4, width: 168, height: 156 },
      ]),
    );
    expect(rects).toHaveLength(2);
  });

  it('размонтированные и нулевые по размеру цели отбрасываются', async () => {
    register(food, null);
    register(savings, [0, 0, 0, 40]);
    expect(await measureTargets(collectCandidates(account))).toEqual([]);
  });
});
```

```ts
import { coinVisual, targetVisual, type DragSnapshot } from './visuals';
import type { DragSource, DropTargetInfo } from './types';

const main: DragSource = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' };
const salary: DragSource = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' };
const food: DropTargetInfo = { kind: 'category', id: 'food', name: 'Продукты' };
const savings: DropTargetInfo = { kind: 'account', id: 'savings', name: 'Накопления' };
const mainTarget: DropTargetInfo = { kind: 'account', id: 'main', name: 'Основная' };

const idle: DragSnapshot = { phase: 'idle', source: null, hoverKey: null };
const dragging = (source: DragSource, hoverKey: string | null = null): DragSnapshot => ({
  phase: 'dragging',
  source,
  hoverKey,
});

describe('targetVisual', () => {
  it('без жеста — idle', () => {
    expect(targetVisual(idle, food)).toBe('idle');
  });

  it('счёт в руке: категория и другой счёт допустимы, под пальцем — hover', () => {
    expect(targetVisual(dragging(main), food)).toBe('valid');
    expect(targetVisual(dragging(main, 'category:food'), food)).toBe('hover');
    expect(targetVisual(dragging(main, 'category:food'), savings)).toBe('valid');
  });

  it('доход в руке: категории тускнеют, счета допустимы', () => {
    expect(targetVisual(dragging(salary), food)).toBe('dimmed');
    expect(targetVisual(dragging(salary), savings)).toBe('valid');
  });

  it('при возврате монеты подсветка снимается', () => {
    expect(targetVisual({ phase: 'returning', source: main, hoverKey: null }, food)).toBe('idle');
  });
});

describe('coinVisual', () => {
  it('исходная монета — source, пока жест и пока летит назад', () => {
    expect(coinVisual(dragging(main), main, mainTarget)).toBe('source');
    expect(coinVisual({ phase: 'returning', source: main, hoverKey: null }, main, mainTarget)).toBe('source');
    expect(coinVisual(idle, main, mainTarget)).toBe('idle');
  });

  it('монета-цель ведёт себя как плитка', () => {
    expect(coinVisual(dragging(salary), main, mainTarget)).toBe('valid');
    expect(coinVisual(dragging(salary, 'account:main'), main, mainTarget)).toBe('hover');
  });

  it('монета дохода не цель: при чужом жесте тускнеет', () => {
    expect(coinVisual(dragging(main), salary, null)).toBe('dimmed');
  });

  it('монета с тем же id, но другого вида, не считается исходной', () => {
    const sameId: DragSource = { kind: 'income', id: 'main', name: 'Доход с тем же id', icon: 'laptop' };
    expect(coinVisual(dragging(main), sameId, null)).toBe('dimmed');
  });

  it('при возврате чужие монеты не тускнеют', () => {
    expect(coinVisual({ phase: 'returning', source: main, hoverKey: null }, salary, null)).toBe('idle');
  });
});
```

- [ ] **Step 5: Запустить — должны упасть**

Run: `npx jest src/features/coin-drag`
Expected: FAIL — `Cannot find module './rules'`, `'./hitTest'`, `'./dragStore'`, `'./registry'`, `'./visuals'`.

- [ ] **Step 6: Реализация**

`src/features/coin-drag/model/rules.ts`:

```ts
import type { DragSource, DropTargetInfo } from './types';

/** Допустимые пары (DESIGN.md, «Перетаскивание»): доход → счёт, счёт → категория, счёт → другой счёт. */
export function canDrop(source: DragSource, target: DropTargetInfo): boolean {
  if (source.kind === 'income') return target.kind === 'account';
  if (target.kind === 'category') return true;
  return target.id !== source.id;
}
```

`src/features/coin-drag/model/hitTest.ts`:

```ts
import type { TargetRect } from './types';

/**
 * Ключ цели под пальцем или null. Работает на потоке UI (воркилет), поэтому без замыканий и импортов.
 * Границы включительно слева и сверху, исключительно справа и снизу: соседние плитки не перекрываются.
 * Если прямоугольники всё же пересеклись, побеждает последняя в списке (нарисованная выше).
 */
export function hitTest(x: number, y: number, rects: readonly TargetRect[]): string | null {
  'worklet';
  let hit: string | null = null;
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    if (x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height) hit = r.key;
  }
  return hit;
}
```

`src/features/coin-drag/model/dragStore.ts`:

```ts
import { create } from 'zustand';

import type { DragSource, DropTargetInfo } from './types';
import { targetKey } from './types';

export interface DropResult {
  source: DragSource;
  target: DropTargetInfo;
}

/** Фаза жеста: dragging — монета в руке, returning — летит обратно в лоток, idle — жеста нет. */
export type DragPhase = 'idle' | 'dragging' | 'returning';

interface DragState {
  phase: DragPhase;
  source: DragSource | null;
  /** Ключ цели под пальцем (targetKey) или null. */
  hoverKey: string | null;
  /** Допустимые цели текущего жеста: по ключу. Заполняется при старте жеста. */
  candidates: Record<string, DropTargetInfo>;
  /** Результат последнего броска на цель; потребитель (страница) обрабатывает его и вызывает clearDrop. */
  dropped: DropResult | null;
  begin: (source: DragSource, candidates: DropTargetInfo[]) => void;
  setHover: (key: string | null) => void;
  /** Конец жеста: бросок на цель с таким ключом или null — мимо. */
  finish: (key: string | null) => void;
  settle: () => void;
  clearDrop: () => void;
}

const idle = { phase: 'idle', source: null, hoverKey: null, candidates: {} } as const;

export const useDragStore = create<DragState>((set, get) => ({
  ...idle,
  dropped: null,
  begin: (source, candidates) =>
    set({
      phase: 'dragging',
      source,
      hoverKey: null,
      candidates: Object.fromEntries(candidates.map((target) => [targetKey(target), target])),
    }),
  setHover: (key) => {
    if (get().phase === 'dragging') set({ hoverKey: key });
  },
  finish: (key) => {
    const { source, candidates, phase } = get();
    if (phase !== 'dragging' || !source) return;
    const target = key ? candidates[key] : undefined;
    if (target) set({ ...idle, dropped: { source, target } });
    else set({ phase: 'returning', hoverKey: null, candidates: {} });
  },
  settle: () => {
    if (get().phase === 'returning') set(idle);
  },
  clearDrop: () => set({ dropped: null }),
}));
```

`src/features/coin-drag/model/registry.ts`:

```ts
import type { RefObject } from 'react';
import type { View } from 'react-native';

import { canDrop } from './rules';
import type { DragSource, DropTargetInfo, TargetRect } from './types';
import { targetKey } from './types';

export interface RegisteredTarget {
  info: DropTargetInfo;
  ref: RefObject<View | null>;
}

export interface WindowBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const targets = new Map<string, RegisteredTarget>();

/** Регистрирует вид как цель броска; возвращает функцию отмены регистрации (для cleanup эффекта). */
export function registerTarget(info: DropTargetInfo, ref: RefObject<View | null>): () => void {
  const key = targetKey(info);
  const entry: RegisteredTarget = { info, ref };
  targets.set(key, entry);
  return () => {
    // не сносим регистрацию, если ключ успел занять другой вид
    if (targets.get(key) === entry) targets.delete(key);
  };
}

/** Цели, на которые эту монету можно бросить. */
export function collectCandidates(source: DragSource): RegisteredTarget[] {
  return [...targets.values()].filter((entry) => canDrop(source, entry.info));
}

/** Положение вида в координатах окна; null, если вид уже размонтирован. */
export function measureView(ref: RefObject<View | null>): Promise<WindowBox | null> {
  return new Promise((resolve) => {
    const node = ref.current;
    if (!node) {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}

/**
 * Измеряет цели в момент начала жеста (а не по onLayout): после прокрутки мозаики координаты устарели бы.
 * Размонтированные и нулевые по размеру цели отбрасываются.
 */
export async function measureTargets(candidates: readonly RegisteredTarget[]): Promise<TargetRect[]> {
  const boxes = await Promise.all(candidates.map((entry) => measureView(entry.ref)));
  const rects: TargetRect[] = [];
  candidates.forEach((entry, index) => {
    const box = boxes[index];
    if (box && box.width > 0 && box.height > 0) rects.push({ key: targetKey(entry.info), ...box });
  });
  return rects;
}
```

`src/features/coin-drag/model/visuals.ts`:

```ts
import { canDrop } from './rules';
import type { DragSource, DropTargetInfo } from './types';
import { targetKey } from './types';

/** Нужная для вида часть состояния жеста. */
export interface DragSnapshot {
  phase: 'idle' | 'dragging' | 'returning';
  source: DragSource | null;
  hoverKey: string | null;
}

/** idle — жеста нет; valid — сюда можно бросить; hover — монета над целью; dimmed — сюда нельзя. */
export type TargetVisual = 'idle' | 'valid' | 'hover' | 'dimmed';
/** Монета в лотке: source — исходный слот (пунктирный круг), остальное как у цели. */
export type CoinVisual = TargetVisual | 'source';

/** Вид плитки или монеты-цели во время жеста. */
export function targetVisual(snapshot: DragSnapshot, target: DropTargetInfo): TargetVisual {
  if (snapshot.phase !== 'dragging' || !snapshot.source) return 'idle';
  if (!canDrop(snapshot.source, target)) return 'dimmed';
  return snapshot.hoverKey === targetKey(target) ? 'hover' : 'valid';
}

/** Вид монеты лотка: её саму тянут (source), она цель (как у плитки) или не цель вовсе (income) и тускнеет. */
export function coinVisual(snapshot: DragSnapshot, self: DragSource, asTarget: DropTargetInfo | null): CoinVisual {
  const active = snapshot.source;
  if (snapshot.phase === 'idle' || !active) return 'idle';
  if (active.kind === self.kind && active.id === self.id) return 'source';
  if (snapshot.phase !== 'dragging') return 'idle';
  return asTarget ? targetVisual(snapshot, asTarget) : 'dimmed';
}
```

- [ ] **Step 7: Запустить — должны пройти**

Run: `npx jest src/features/coin-drag`
Expected: PASS — `rules` 4, `hitTest` 4, `dragStore` 7, `registry` 5, `visuals` 9 тестов (29).

- [ ] **Step 8: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add package.json package-lock.json src/features/coin-drag
git commit -m "feat: модель перетаскивания монет — правила, хит-тест, хранилище на zustand, реестр целей, виды"
```

---

### Task 2: Жест, призрак монеты и токен drop-target

**Files:**
- Modify: `src/shared/theme/tokens/tokens.ts`
- Create: `src/features/coin-drag/model/motion.ts`, `dragActions.ts`, `coinGesture.ts`, `useCoinDrag.ts`, `useDropTarget.ts`
- Create: `src/features/coin-drag/ui/DragLayer.tsx`, `src/features/coin-drag/index.ts`

Для этой задачи нет юнит-тестов: жест, анимация и слой призрака выполняются на нативных потоках (Reanimated, Worklets, Gesture Handler), в Jest они заменены заглушками. Проверка — `typecheck`, `lint` и сборка бандла, вид жеста принимается на телефоне. Покрывают код косвенно тесты виджетов из задачи 3.

**Interfaces (Consumes):** модель из задачи 1; `useTokens`, `useCoinColors`, `useCoinIconColors` из `@/shared/theme/useTokens`; `AppIcon`, `AppText` из `@/shared/ui`.

**Interfaces (Produces):**

```ts
// @/features/coin-drag
export const dragMotion;                              // общие значения жеста (x, y, originX/Y, rects, hoverKey, active)
export const useDragStore;  export type DropResult;
export function useCoinDrag(source: DragSource, asTarget: DropTargetInfo | null): { ref: RefObject<View>; gesture: PanGesture; visual: CoinVisual };
export function useDropTarget(info: DropTargetInfo): { ref: RefObject<View | null>; visual: TargetVisual };
export type { DragSource, DropTargetInfo, CoinVisual, TargetVisual };
export function DragLayer(): ReactElement | null;
```

- [ ] **Step 1: Токен `dropTarget`** — в `src/shared/theme/tokens/tokens.ts`:

1. В интерфейс `ThemeTokens` после строки `over: { tile: string; text: string };` добавить:

```ts
  /** Плитка или монета под пальцем во время перетаскивания. */
  dropTarget: { tile: string; fill: string; border: string };
```

2. В `tokens.light` после строки `over: { tile: '#F3B6B3', text: '#6E0D14' },` добавить `    dropTarget: { tile: '#E7E4F4', fill: '#B8ADEA', border: '#5B3FD6' },`.
3. В `tokens.dark` после строки `over: { tile: '#5A2025', text: '#FFC9C6' },` добавить `    dropTarget: { tile: '#2A2546', fill: '#4A4086', border: '#A99BFF' },`.

Остальные токены и `tokens.test.ts` не менять (тест сверяет только переменные `global.css`).

- [ ] **Step 2: Общие значения и действия жеста**

`src/features/coin-drag/model/motion.ts`:

```ts
import { makeMutable } from 'react-native-reanimated';

import type { TargetRect } from './types';

/** Общие значения жеста: пишутся на потоке UI из жеста, читаются слоем призрака. Один жест в один момент. */
export const dragMotion = {
  /** Палец, координаты окна. */
  x: makeMutable(0),
  y: makeMutable(0),
  /** Центр исходной монеты в лотке — туда призрак возвращается. */
  originX: makeMutable(0),
  originY: makeMutable(0),
  /** Измеренные в начале жеста допустимые цели. */
  rects: makeMutable<TargetRect[]>([]),
  hoverKey: makeMutable<string | null>(null),
  /** 1 — палец ещё держит монету (между onStart и onEnd). */
  active: makeMutable(0),
};
```

`src/features/coin-drag/model/dragActions.ts`:

```ts
import * as Haptics from 'expo-haptics';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useDragStore } from './dragStore';
import { dragMotion } from './motion';
import { collectCandidates, measureTargets, measureView } from './registry';
import type { DragSource } from './types';

/**
 * Начало жеста (JS-поток): запоминает допустимые цели, даёт хаптик и измеряет цели и исходную монету в окне.
 * Цели измеряются именно здесь, в момент активации, а не по onLayout: после прокрутки мозаики координаты устарели бы.
 */
export async function startDrag(source: DragSource, sourceRef: RefObject<View | null>): Promise<void> {
  const candidates = collectCandidates(source);
  useDragStore.getState().begin(
    source,
    candidates.map((entry) => entry.info),
  );
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

  const [rects, origin] = await Promise.all([measureTargets(candidates), measureView(sourceRef)]);
  // палец мог уже отпустить монету, пока шло измерение
  if (useDragStore.getState().phase !== 'dragging') return;
  dragMotion.rects.value = rects;
  if (origin) {
    dragMotion.originX.value = origin.x + origin.width / 2;
    dragMotion.originY.value = origin.y + origin.height / 2;
  }
}

/** Монета оказалась над другой целью (или ушла с цели): слабый хаптик «щелчка». */
export function hoverDrag(key: string | null): void {
  useDragStore.getState().setHover(key);
  if (key) void Haptics.selectionAsync();
}

/** Палец отпущен: key — цель под ним или null. Бросок на цель кладёт результат в хранилище. */
export function finishDrag(key: string | null): void {
  useDragStore.getState().finish(key);
}

/** Призрак вернулся в лоток. */
export function settleDrag(): void {
  useDragStore.getState().settle();
}

/** Призрак и палец: центр призрака лежит левее и выше пальца на SHIFT − GHOST / 2 (см. DragLayer). */
export const GHOST = 64;
export const SHIFT = GHOST + 8;
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 } as const;

/** Бросок мимо: призрак пружиной летит в исходный слот лотка, затем жест считается законченным. */
export function returnGhost(reduceMotion: boolean): void {
  // центр призрака (x − SHIFT + GHOST / 2) должен лечь на центр исходной монеты
  const toX = dragMotion.originX.value + SHIFT - GHOST / 2;
  const toY = dragMotion.originY.value + SHIFT - GHOST / 2;
  if (reduceMotion) {
    dragMotion.x.value = toX;
    dragMotion.y.value = toY;
    settleDrag();
    return;
  }
  dragMotion.x.value = withSpring(toX, SPRING);
  dragMotion.y.value = withSpring(toY, SPRING, (finished) => {
    'worklet';
    if (finished) scheduleOnRN(settleDrag);
  });
}
```

- [ ] **Step 3: Жест и хуки**

`src/features/coin-drag/model/coinGesture.ts`:

```ts
import { Gesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { finishDrag, hoverDrag } from './dragActions';
import { hitTest } from './hitTest';
import { dragMotion } from './motion';

/** Долгое нажатие перед началом перетаскивания (DESIGN.md): короче — это прокрутка лотка. */
export const LONG_PRESS_MS = 150;

/**
 * Жест перетаскивания монеты. Колбэки работают на потоке UI и пишут в общие значения dragMotion; в JS уходят только
 * смена цели под пальцем и конец жеста. `begin` вызывается в JS при активации жеста.
 * Вынесено из хука: линтер запрещает менять значения вне компонента прямо в хуке.
 */
export function createCoinGesture(begin: () => void) {
  return Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .onStart((event) => {
      'worklet';
      dragMotion.active.value = 1;
      dragMotion.hoverKey.value = null;
      dragMotion.rects.value = [];
      dragMotion.x.value = event.absoluteX;
      dragMotion.y.value = event.absoluteY;
      scheduleOnRN(begin);
    })
    .onUpdate((event) => {
      'worklet';
      dragMotion.x.value = event.absoluteX;
      dragMotion.y.value = event.absoluteY;
      const key = hitTest(event.absoluteX, event.absoluteY, dragMotion.rects.value);
      if (key !== dragMotion.hoverKey.value) {
        dragMotion.hoverKey.value = key;
        scheduleOnRN(hoverDrag, key);
      }
    })
    .onEnd(() => {
      'worklet';
      dragMotion.active.value = 0;
      scheduleOnRN(finishDrag, dragMotion.hoverKey.value);
    })
    .onFinalize(() => {
      'worklet';
      // жест прерван системой (звонок, смена экрана) без onEnd: монета возвращается
      if (dragMotion.active.value === 1) {
        dragMotion.active.value = 0;
        scheduleOnRN(finishDrag, null);
      }
    });
}
```

`src/features/coin-drag/model/useCoinDrag.ts`:

```ts
import { useEffect, useMemo, useRef } from 'react';
import type { View } from 'react-native';

import { createCoinGesture } from './coinGesture';
import { startDrag } from './dragActions';
import { useDragStore } from './dragStore';
import { registerTarget } from './registry';
import type { DragSource, DropTargetInfo } from './types';
import { coinVisual, type CoinVisual } from './visuals';

/**
 * Монета лотка: жест перетаскивания, вид по состоянию жеста и (для счёта) регистрация как цели броска.
 * Вешать `ref` на вид монеты, `gesture` — на GestureDetector.
 */
export function useCoinDrag(source: DragSource, asTarget: DropTargetInfo | null) {
  const ref = useRef<View>(null);
  const { kind, id, name, icon, color } = source;
  const stableSource = useMemo<DragSource>(() => ({ kind, id, name, icon, color }), [kind, id, name, icon, color]);

  const targetKind = asTarget?.kind;
  const targetId = asTarget?.id;
  const targetName = asTarget?.name;
  const stableTarget = useMemo<DropTargetInfo | null>(
    () => (targetKind && targetId && targetName ? { kind: targetKind, id: targetId, name: targetName } : null),
    [targetKind, targetId, targetName],
  );
  useEffect(() => (stableTarget ? registerTarget(stableTarget, ref) : undefined), [stableTarget]);

  const visual: CoinVisual = useDragStore((state) => coinVisual(state, stableSource, stableTarget));

  const gesture = useMemo(
    // ref читается только когда жест активируется (в обработчике), а не при рендере
    // eslint-disable-next-line react-hooks/refs
    () => createCoinGesture(() => void startDrag(stableSource, ref)),
    [stableSource],
  );

  return { ref, gesture, visual };
}
```

`src/features/coin-drag/model/useDropTarget.ts`:

```ts
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import type { View } from 'react-native';

import { useDragStore } from './dragStore';
import { registerTarget } from './registry';
import type { DropTargetInfo } from './types';
import { targetVisual, type TargetVisual } from './visuals';

/** Плитка-цель: регистрирует вид для броска и отдаёт его вид по состоянию жеста. `ref` — на корневой View плитки. */
export function useDropTarget(info: DropTargetInfo): { ref: RefObject<View | null>; visual: TargetVisual } {
  const ref = useRef<View>(null);
  const { kind, id, name } = info;
  const stable = useMemo<DropTargetInfo>(() => ({ kind, id, name }), [kind, id, name]);
  useEffect(() => registerTarget(stable, ref), [stable]);
  const visual = useDragStore((state) => targetVisual(state, stable));
  return { ref, visual };
}
```

- [ ] **Step 4: Слой призрака и публичный API**

`src/features/coin-drag/ui/DragLayer.tsx`:

```tsx
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { type CoinColor } from '@/shared/theme/tokens';
import { useCoinColors, useCoinIconColors, useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { GHOST, returnGhost, SHIFT } from '../model/dragActions';
import { useDragStore } from '../model/dragStore';
import { dragMotion } from '../model/motion';

const isCoinColor = (value: string, palette: Record<CoinColor, string>): value is CoinColor =>
  Object.hasOwn(palette, value);

/**
 * Призрак монеты и плавающая метка «Основная → Продукты». Кладётся поверх всего экрана и не перехватывает касания.
 * Пока монета в руке, положение берётся из общих значений жеста; при броске мимо призрак пружиной летит в лоток.
 */
export function DragLayer() {
  const phase = useDragStore((state) => state.phase);
  const source = useDragStore((state) => state.source);
  const hoverKey = useDragStore((state) => state.hoverKey);
  const hoverName = useDragStore((state) => (state.hoverKey ? state.candidates[state.hoverKey]?.name : undefined));
  const reduceMotion = useReducedMotion();
  const t = useTokens();
  const fills = useCoinColors();
  const icons = useCoinIconColors();

  useEffect(() => {
    if (phase === 'returning') returnGhost(reduceMotion);
  }, [phase, reduceMotion]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: dragMotion.x.value - SHIFT }, { translateY: dragMotion.y.value - SHIFT }],
  }));

  if (phase === 'idle' || !source) return null;

  const income = source.kind === 'income';
  const colorKey: CoinColor = !income && source.color && isCoinColor(source.color, fills) ? source.color : 'violet';
  const label = hoverKey && hoverName ? `${source.name} → ${hoverName}` : source.name;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.anchor, animated]}>
        <View style={[styles.label, { backgroundColor: t.ink }]}>
          <AppText variant="label" color={t.ground} numberOfLines={1}>
            {label}
          </AppText>
        </View>
        <View
          style={[
            styles.ghost,
            income
              ? { backgroundColor: t.surface, borderWidth: 3, borderColor: t.accent }
              : { backgroundColor: fills[colorKey], borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
          ]}
        >
          <AppIcon name={source.icon} size={26} color={income ? t.accent : icons[colorKey]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', top: 0, left: 0, width: GHOST },
  ghost: {
    width: GHOST,
    height: GHOST,
    borderRadius: GHOST / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  label: {
    position: 'absolute',
    bottom: GHOST + 8,
    left: 0,
    minWidth: GHOST,
    maxWidth: 220,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
});
```

`src/features/coin-drag/index.ts`:

```ts
export { dragMotion } from './model/motion';
export { useDragStore, type DropResult } from './model/dragStore';
export { useCoinDrag } from './model/useCoinDrag';
export { useDropTarget } from './model/useDropTarget';
export type { DragSource, DropTargetInfo } from './model/types';
export type { CoinVisual, TargetVisual } from './model/visuals';
export { DragLayer } from './ui/DragLayer';
```

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint && npm test
git add src/shared/theme/tokens/tokens.ts src/features/coin-drag
git commit -m "feat: жест перетаскивания монеты, призрак и токен drop-target"
```

Expected: типы и линтер чистые (в `useCoinDrag.ts` ровно один `eslint-disable-next-line react-hooks/refs`), все прежние тесты проходят.

---

### Task 3: Монеты и плитки участвуют в жесте

**Files:**
- Modify: `jest.setup.ts`, `src/widgets/coin-tray/ui/Coin.tsx`, `src/widgets/coin-tray/ui/CoinTray.tsx`, `src/widgets/coin-tray/ui/Coin.test.tsx`, `src/widgets/budget-mosaic/ui/Tile.tsx`, `src/widgets/budget-mosaic/ui/Tile.test.tsx`

**Interfaces (Consumes):** `useCoinDrag`, `useDropTarget`, `useDragStore`, `DragSource`, `DropTargetInfo` из `@/features/coin-drag` (задача 2); токен `dropTarget`.

**Interfaces (Produces):** `Coin` получает обязательный проп `id` (id счёта или категории дохода): `CoinProps = { kind: 'income'; id; name; icon } | { kind: 'account'; id; name; icon; color; balance }`. `CoinTray` и `Tile` публичный интерфейс не меняют.

- [ ] **Step 1: Заглушки нативных модулей в Jest** — в конец `jest.setup.ts` добавить:

```ts

// Reanimated, Worklets и Gesture Handler — нативные модули; в Jest берём их официальные заглушки.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
require('react-native-gesture-handler/jestSetup');
```

- [ ] **Step 2: Тесты** — `src/widgets/coin-tray/ui/Coin.test.tsx` и `src/widgets/budget-mosaic/ui/Tile.test.tsx` заменить целиком:

```tsx
import { act, create } from 'react-test-renderer';

import { StyleSheet } from 'react-native';

import { useDragStore } from '@/features/coin-drag';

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
    expect(label(<Coin kind="income" id="salary" name="Зарплата" icon="arrow-down-to-line" />)).toBe('Зарплата, доход');
  });

  it('монета счёта подписана балансом', () => {
    expect(
      label(<Coin kind="account" id="main" name="Основная" icon="credit-card" color="violet" balance={4_821_500} />),
    ).toBe(`Основная, баланс 48${NB}215${NB}₽`);
  });

  it('неизвестный цвет счёта не роняет экран', () => {
    expect(() =>
      label(<Coin kind="account" id="main" name="Счёт" icon="banknote" color="неизвестный" balance={0} />),
    ).not.toThrow();
  });

  it('ключ из прототипа («constructor») откатывается к violet, а не ломает палитру', () => {
    const json = (element: React.ReactElement) => {
      let tree!: ReturnType<typeof create>;
      act(() => {
        tree = create(element);
      });
      return tree.toJSON();
    };
    expect(() =>
      json(<Coin kind="account" id="main" name="Счёт" icon="banknote" color="constructor" balance={0} />),
    ).not.toThrow();
    expect(json(<Coin kind="account" id="main" name="Счёт" icon="banknote" color="constructor" balance={0} />)).toEqual(
      json(<Coin kind="account" id="main" name="Счёт" icon="banknote" color="violet" balance={0} />),
    );
  });

  describe('во время перетаскивания', () => {
    const main = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' } as const;
    const salary = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' } as const;
    const pill = (element: React.ReactElement) => {
      let tree!: ReturnType<typeof create>;
      act(() => {
        tree = create(element);
      });
      return StyleSheet.flatten(tree.root.findByProps({ accessible: true }).props.style);
    };
    const incomeCoin = <Coin kind="income" id="salary" name="Зарплата" icon="arrow-down-to-line" />;
    const accountCoin = <Coin kind="account" id="main" name="Основная" icon="credit-card" color="violet" balance={0} />;

    afterEach(() => {
      act(() => {
        useDragStore.setState({ phase: 'idle', source: null, hoverKey: null, candidates: {}, dropped: null });
      });
    });

    it('исходная монета — пунктирный слот', () => {
      act(() => useDragStore.getState().begin(main, []));
      expect(pill(accountCoin).borderStyle).toBe('dashed');
    });

    it('чужая монета дохода тускнеет: она не цель', () => {
      act(() => useDragStore.getState().begin(main, []));
      expect(pill(incomeCoin).opacity).toBe(0.35);
    });

    it('монета счёта при броске дохода — цель, под пальцем получает рамку', () => {
      act(() => useDragStore.getState().begin(salary, []));
      expect(pill(accountCoin).opacity).toBeUndefined();
      act(() => useDragStore.getState().setHover('account:main'));
      expect(pill(accountCoin).borderWidth).toBe(3);
    });

    it('без жеста вид обычный', () => {
      expect(pill(accountCoin).borderStyle).toBeUndefined();
      expect(pill(accountCoin).opacity).toBeUndefined();
    });
  });
});
```

```tsx
import { type ReactTestInstance } from 'react-test-renderer';
import { act, create } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { useDragStore } from '@/features/coin-drag';

import { Tile } from './Tile';

const NB = '\u00A0';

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

  it('перерасход: остаток со знаком «\u2212»', () => {
    const { texts } = render(
      row({ name: 'Кафе', limit: 700_000, available: 700_000, spent: 786_000, remaining: -86_000, state: 'over' }),
      { x: 12, y: 484, width: 194, height: 120 },
    );
    expect(texts).toContain(`\u2212860${NB}₽`);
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

  it('низкая плитка с длинным названием: название сжимается, а остаток остаётся', () => {
    const longName = 'Очень длинное название категории которое не должно вытеснять сумму из плитки';
    const { tree, texts } = render(
      row({ name: longName, limit: 250_000, available: 250_000, spent: 234_000, remaining: 16_000, state: 'near' }),
      { x: 210, y: 555, width: 168, height: 49 },
    );
    expect(texts).toContain(`160${NB}₽`);
    const nameText = tree.root.findAllByType(Text).find((node) => node.props.children === longName);
    let container: ReactTestInstance | null = nameText ?? null;
    while (container && StyleSheet.flatten(container.props.style)?.minWidth !== 0) container = container.parent;
    expect(container).not.toBeNull();
    expect(StyleSheet.flatten(container!.props.style)).toMatchObject({ flexShrink: 1 });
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

  describe('во время перетаскивания монеты', () => {
    const account = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' } as const;
    const income = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' } as const;
    const target = { kind: 'category', id: 'c', name: 'Продукты' } as const;
    const root = (tree: ReturnType<typeof create>) => tree.root.findByProps({ accessible: true });
    const flat = (tree: ReturnType<typeof create>) => StyleSheet.flatten(root(tree).props.style);

    afterEach(() => {
      act(() => {
        useDragStore.setState({ phase: 'idle', source: null, hoverKey: null, candidates: {}, dropped: null });
      });
    });

    it('доход в руке: плитка расхода тускнеет, бросить на неё нельзя', () => {
      act(() => useDragStore.getState().begin(income, []));
      expect(flat(render(row({})).tree).opacity).toBe(0.55);
    });

    it('счёт в руке: плитка остаётся яркой, а под пальцем получает рамку', () => {
      act(() => useDragStore.getState().begin(account, [target]));
      const plain = render(row({}));
      expect(flat(plain.tree).opacity).toBeUndefined();
      expect(plain.tree.root.findAllByProps({ pointerEvents: 'none' })).toHaveLength(0);
      act(() => useDragStore.getState().setHover('category:c'));
      const hovered = render(row({}));
      expect(hovered.tree.root.findAllByProps({ pointerEvents: 'none' }).length).toBeGreaterThan(0);
    });

    it('без жеста вид обычный', () => {
      const { tree } = render(row({}));
      expect(flat(tree).opacity).toBeUndefined();
    });
  });
});
```

- [ ] **Step 3: Запустить — должны упасть**

Run: `npx jest src/widgets`
Expected: FAIL — `Coin` не принимает `id`/не реагирует на состояние жеста, у `Tile` нет `opacity` 0,55 и рамки.

- [ ] **Step 4: Реализация**

`src/widgets/coin-tray/ui/Coin.tsx` заменить целиком:

```tsx
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { type DragSource, type DropTargetInfo, useCoinDrag } from '@/features/coin-drag';

import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { type CoinColor } from '@/shared/theme/tokens';
import { useCoinColors, useCoinIconColors, useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

export type CoinProps =
  | { kind: 'income'; id: string; name: string; icon: string }
  | { kind: 'account'; id: string; name: string; icon: string; color: string; balance: Kopecks };

const isCoinColor = (value: string, palette: Record<CoinColor, string>): value is CoinColor =>
  Object.hasOwn(palette, value);

/** Монета-пилюля лотка: доход — кольцо цвета accent без заливки, счёт — цветной круг со значком и балансом. */
export function Coin(props: CoinProps) {
  const t = useTokens();
  const fills = useCoinColors();
  const icons = useCoinIconColors();
  const income = props.kind === 'income';
  const colorKey: CoinColor = !income && isCoinColor(props.color, fills) ? props.color : 'violet';

  const source: DragSource = income
    ? { kind: 'income', id: props.id, name: props.name, icon: props.icon }
    : { kind: 'account', id: props.id, name: props.name, icon: props.icon, color: props.color };
  const asTarget: DropTargetInfo | null = income ? null : { kind: 'account', id: props.id, name: props.name };
  const { ref, gesture, visual } = useCoinDrag(source, asTarget);

  const pillStyle =
    visual === 'source'
      ? { borderWidth: 2, borderStyle: 'dashed' as const, borderColor: t.divider }
      : visual === 'hover'
        ? { borderWidth: 3, borderColor: t.dropTarget.border, backgroundColor: t.dropTarget.tile }
        : income
          ? { borderWidth: 2, borderColor: t.accent }
          : { backgroundColor: t.surface };

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={ref}
        collapsable={false}
        accessible
        accessibilityLabel={
          income ? `${props.name}, доход` : `${props.name}, баланс ${formatMoney(props.balance, { kopecks: 'never' })}`
        }
        style={[styles.pill, pillStyle, visual === 'dimmed' && styles.dimmed]}
      >
        <View
          style={[
            styles.avatar,
            visual === 'source' && styles.hidden,
            income ? { borderWidth: 2, borderColor: t.accent } : { backgroundColor: fills[colorKey] },
          ]}
        >
          {!income && <View style={styles.innerRing} />}
          <AppIcon name={props.icon} size={income ? 20 : 18} color={income ? t.accent : icons[colorKey]} />
        </View>
        <View style={[styles.text, visual === 'source' && styles.hidden]}>
          <AppText variant="label" weight={600} numberOfLines={1} style={styles.name}>
            {props.name}
          </AppText>
          <AppText variant="caption" color={t.inkSecondary}>
            {income ? 'доход' : formatMoney(props.balance, { kopecks: 'never' })}
          </AppText>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 56,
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
  text: { maxWidth: 140 },
  dimmed: { opacity: 0.35 },
  hidden: { opacity: 0 },
  name: { fontSize: 13, lineHeight: 16 },
});
```

В `src/widgets/coin-tray/ui/CoinTray.tsx` три правки: в комментарии над компонентом заменить «Пока только вид, без жестов.» на «Монеты перетаскиваются долгим нажатием.»; строку `<Coin key={coin.id} kind="income" name={coin.name} icon={coin.icon} />` заменить на `<Coin key={coin.id} kind="income" id={coin.id} name={coin.name} icon={coin.icon} />`; в монете счёта между `kind="account"` и `name={coin.name}` вставить строку `id={coin.id}`. После правок файл должен совпадать с эталоном:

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

/** Лоток монет (C-main): горизонтальная лента, сначала монеты дохода, затем счета. Монеты перетаскиваются долгим нажатием. */
export function CoinTray({ income, accounts }: { income: TrayIncome[]; accounts: TrayAccount[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.root}
      contentContainerStyle={styles.content}
    >
      {income.map((coin) => (
        <Coin key={coin.id} kind="income" id={coin.id} name={coin.name} icon={coin.icon} />
      ))}
      {accounts.map((coin) => (
        <Coin
          key={coin.id}
          kind="account"
          id={coin.id}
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
  root: { flexGrow: 0, minHeight: layout.tray },
  content: { paddingHorizontal: layout.sidePad, paddingVertical: 8, gap: 8, alignItems: 'center' },
});
```

`src/widgets/budget-mosaic/ui/Tile.tsx` заменить целиком:

```tsx
import { StyleSheet, View } from 'react-native';

import { useDropTarget } from '@/features/coin-drag';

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
  const { ref, visual } = useDropTarget({ kind: 'category', id: row.categoryId, name: row.name });
  const plan = planTileText({ width: rect.width, height: rect.height, fontScale, hasCarry: row.carryIn !== 0 });

  const base =
    row.state === 'over'
      ? { background: t.over.tile, fill: null, ink: t.over.text, secondary: t.over.text, carry: t.over.text }
      : row.state === 'near'
        ? { background: t.near.tile, fill: t.near.fill, ink: t.near.text, secondary: t.near.text, carry: t.near.text }
        : { background: t.tile, fill: t.fill, ink: t.ink, secondary: t.inkSecondary, carry: t.carry };
  // Плитка под монетой: фон и заливка из токенов drop-target, поверх — рамка accent 3 px
  const palette = visual === 'hover' ? { ...base, background: t.dropTarget.tile, fill: t.dropTarget.fill } : base;

  const fillPercent =
    palette.fill && row.hasLimit && row.available > 0 ? Math.min(100, (row.spent / row.available) * 100) : 0;
  const amount = rub(row.hasLimit ? row.remaining : row.spent);
  const caption = row.hasLimit ? `${plain(row.spent)} из ${plain(row.limit)}` : 'без лимита';

  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityLabel={tileLabel(row)}
      style={[
        styles.tile,
        { left: rect.x, top: rect.y, width: rect.width, height: rect.height, backgroundColor: palette.background },
        visual === 'dimmed' && styles.dimmed,
      ]}
    >
      {fillPercent > 0 && (
        <View style={[styles.fill, { height: `${fillPercent}%`, backgroundColor: palette.fill ?? undefined }]} />
      )}
      {plan.mode === 'row' ? (
        <View style={[styles.rowMode, { paddingHorizontal: plan.padHorizontal }]}>
          <View style={[styles.nameRow, styles.shrinkBox]}>
            <AppIcon name={row.icon} size={16} color={palette.ink} />
            <AppText variant="tileName" color={palette.ink} numberOfLines={1} style={styles.shrink}>
              {row.name}
            </AppText>
          </View>
          <AppText
            variant="tileAmount"
            color={palette.ink}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{ fontSize: 15, lineHeight: 19, flexShrink: 0 }}
          >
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
            adjustsFontSizeToFit
            minimumFontScale={0.7}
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
      {visual === 'hover' && (
        <View pointerEvents="none" style={[styles.dropBorder, { borderColor: t.dropTarget.border }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', borderRadius: radii.tile, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dimmed: { opacity: 0.55 },
  dropBorder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 3, borderRadius: radii.tile },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  shrinkBox: { flexShrink: 1, minWidth: 0 },
  carryRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowMode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
```

- [ ] **Step 5: Запустить — должны пройти**

Run: `npx jest src/widgets`
Expected: PASS без предупреждений (`act`) — `Coin` 8 тестов, `Tile` 11 тестов, остальные наборы виджетов без изменений.

- [ ] **Step 6: Проверки и коммит**

```bash
npm run typecheck && npm run lint && npm test
git add jest.setup.ts src/widgets
git commit -m "feat: монеты лотка и плитки мозаики участвуют в перетаскивании"
```

---

### Task 4: Страница, корневой слой призрака и документы

**Files:**
- Create: `src/pages/budget/model/dropNotice.ts`, `src/pages/budget/model/dropNotice.test.ts`
- Modify: `src/pages/budget/ui/BudgetPage.tsx`, `src/app/_layout.tsx`, `docs/DESIGN.md`, `docs/PLAN.md`

**Interfaces (Consumes):** `useDragStore`, `DragLayer`, `DropResult` из `@/features/coin-drag`.

- [ ] **Step 1: Тест** — `src/pages/budget/model/dropNotice.test.ts`:

```ts
import type { DropResult } from '@/features/coin-drag';

import { describeDrop } from './dropNotice';

const account = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' } as const;
const income = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' } as const;

const drop = (source: DropResult['source'], target: DropResult['target']): DropResult => ({ source, target });

describe('describeDrop', () => {
  it('счёт → категория — расход', () => {
    expect(describeDrop(drop(account, { kind: 'category', id: 'food', name: 'Продукты' })).title).toBe(
      'Расход: Основная → Продукты',
    );
  });

  it('доход → счёт — доход', () => {
    expect(describeDrop(drop(income, { kind: 'account', id: 'main', name: 'Основная' })).title).toBe(
      'Доход: Зарплата → Основная',
    );
  });

  it('счёт → счёт — перевод', () => {
    expect(describeDrop(drop(account, { kind: 'account', id: 'savings', name: 'Накопления' })).title).toBe(
      'Перевод: Основная → Накопления',
    );
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/pages/budget/model/dropNotice.test.ts`
Expected: FAIL — `Cannot find module './dropNotice'`.

- [ ] **Step 3: Реализация**

`src/pages/budget/model/dropNotice.ts`:

```ts
import type { DropResult } from '@/features/coin-drag';

/** Текст временного уведомления о броске монеты; в фазе 2c его заменит шторка ввода суммы. */
export function describeDrop({ source, target }: DropResult): { title: string; body: string } {
  const what = target.kind === 'category' ? 'Расход' : source.kind === 'income' ? 'Доход' : 'Перевод';
  return {
    title: `${what}: ${source.name} → ${target.name}`,
    body: 'Ввод суммы появится в следующем обновлении.',
  };
}
```

`src/pages/budget/ui/BudgetPage.tsx` заменить целиком:

```tsx
import { useEffect } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useDragStore } from '@/features/coin-drag';

import { BudgetHeader } from '@/widgets/budget-header';
import { Mosaic } from '@/widgets/budget-mosaic';
import { CoinTray } from '@/widgets/coin-tray';
import { monthNameGenitive, periodTitle, shiftPeriod } from '@/shared/lib/period';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';

import { budgetSummary } from '../model/budgetSummary';
import { describeDrop } from '../model/dropNotice';
import { useBudgetPage } from '../model/useBudgetPage';

/** Главный экран (макет C-main): шапка, мозаика категорий, лоток монет. Нижнюю навигацию рисует layout вкладок. */
export function BudgetPage() {
  const { data, error } = useBudgetPage();
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);
  // Монета брошена на цель. Шторка суммы (фаза 2c) заменит это временное уведомление.
  const dropped = useDragStore((state) => state.dropped);
  useEffect(() => {
    if (!dropped) return;
    const { title, body } = describeDrop(dropped);
    useDragStore.getState().clearDrop();
    Alert.alert(title, body);
  }, [dropped]);
  if (!data) {
    if (!error) return <Screen />;
    return (
      <Screen>
        <View style={styles.message}>
          <AppText>Не удалось посчитать бюджет. Закройте приложение и откройте снова.</AppText>
        </View>
      </Screen>
    );
  }

  const { overview, today } = data;
  const summary = budgetSummary(overview);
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

В `src/app/_layout.tsx`: добавить импорт `import { DragLayer } from '@/features/coin-drag';` перед строкой `import { DatabaseGate } from '@/shared/db/DatabaseGate';` и после строки `<Stack screenOptions={{ headerShown: false }} />` добавить строку `<DragLayer />` с тем же отступом. Файл должен совпадать с эталоном:

```tsx
import '../../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DragLayer } from '@/features/coin-drag';
import { DatabaseGate } from '@/shared/db/DatabaseGate';
import { fontAssets } from '@/shared/theme/fonts';

import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Сплэш скрывает DatabaseGate, когда база готова (или показал ошибку).
  if (!fontsLoaded && fontError === null) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <StatusBar style="auto" />
        <DatabaseGate migrations={migrations}>
          <Stack screenOptions={{ headerShown: false }} />
          <DragLayer />
        </DatabaseGate>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
```

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/pages`
Expected: PASS — `dropNotice` 3 теста, `budgetSummary` без изменений.

- [ ] **Step 5: Документы** (git-отслеживаемые, но только локальные)

В `docs/DESIGN.md`, раздел «Перетаскивание», после списка пунктов добавить абзац:

```md
Реализация (фаза 2b, `src/features/coin-drag`): жест — `Gesture.Pan().activateAfterLongPress(150)` (Gesture Handler 2.32, билдер), хит-тест на потоке UI, цели измеряются `measureInWindow` при активации; призрак — `DragLayer` в корневом layout (координаты окна); состояние жеста — zustand. Допустимые пары и виды целей — `rules.ts` и `visuals.ts` (светлая тема drop-target подобрана по ролям тёмной: `#E7E4F4` / `#B8ADEA`, рамка accent). Бросок на цель пока показывает временное уведомление, шторку суммы добавит фаза 2c.
```

В `docs/PLAN.md`, в абзаце «Фаза 2», после слов «шторка суммы с клавиатурой и калькулятором, недавние суммы, snackbar с отменой.» ничего не менять; в конец абзаца добавить предложение: «Порядок: 2a — экран по макету, 2b — перетаскивание (zustand), 2c — шторка суммы и запись операций, 2d — CRUD счетов и категорий.»

- [ ] **Step 6: Полная проверка**

```bash
npm run typecheck && npm run lint && npm test
npx expo export --platform android --clear --output-dir /tmp/coinkeeper-export-2b
rm -rf /tmp/coinkeeper-export-2b
```

Expected: типы и линтер чистые; все наборы проходят (в проекте-эталоне 363 теста в 34 наборах); `android bundles (1)`.

- [ ] **Step 7: Коммит**

```bash
git add src/pages src/app/_layout.tsx docs
git commit -m "feat: бросок монеты на цель — временное уведомление на странице, DragLayer в корневом layout"
```

---

## Приёмка на телефоне (после всех задач, делает контроллер)

Нужен dev-клиент из фазы 0, `npm run adb`, `npm start`, демо-данные («Ещё»). Чек-лист — в спеке, §3: долгое нажатие поднимает монету, свайп прокручивает лоток; призрак идёт за пальцем без вертикального сдвига; подсветка как в артборде 2 макета; бросок на плитку — «Расход: Основная → Продукты»; бросок мимо — пружина; светлая и тёмная темы; «Убрать анимации».
