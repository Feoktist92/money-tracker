# Монеты: фаза 2c — шторка ввода суммы и запись операций — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** бросок монеты на цель и нажатие на плитку открывают шторку ввода суммы (своя клавиатура с калькулятором, чипы недавних сумм, комментарий, «Останется», поднятая плитка-превью). «Записать» пишет расход, доход или перевод; snackbar «Записано · Отменить» на 5 секунд откатывает запись.

**Architecture:** чистая модель ввода `shared/lib/amount-input` (одно нажатие → новая строка выражения, вычисляет готовый `calc.ts`); запросы подсказок в `entities/transaction` и `projectExpense` в `entities/budget`; новый срез `features/amount-entry` (zustand-хранилища сессии шторки и отмены, модель подписей и сборки операции, UI `Keypad`, `AmountSheet` на `Modal`, `UndoSnackbar`; UI не знает о базе); `widgets/budget-mosaic` получает нажатие плитки и `TilePreview`; `pages/budget` склеивает поток (`useEntryFlow`) и пишет в базу; `UndoSnackbar` встаёт в корневой `_layout.tsx`.

**Tech Stack:** Expo SDK 57, React Native 0.86 (`Modal`), React Compiler, TypeScript 6 strict, Reanimated 4.5 (`SlideInDown`), zustand 5 (уже установлен в 2b), expo-haptics, Jest 29 + jest-expo + react-test-renderer. Новых зависимостей нет.

**Spec:** `docs/superpowers/specs/2026-10-16-phase-2c-amount-sheet-design.md`. Источники: `docs/PLAN.md` §5.1, `docs/DESIGN.md` (экран «Быстрый ввод суммы»).

**Проверено:** весь код этого плана прогнан в копии проекта поверх ветки `feat/phase-2b-drag`: 477 тестов в 46 наборах, `tsc` без ошибок, `expo lint` без замечаний, `npx expo export --platform android` собирает бандл. **Не проверено на телефоне:** вид шторки, `Modal` поверх навигации, клавиатура комментария, хаптик — в Jest это заглушки, принимается на устройстве (спека, §3).

## Global Constraints

- Платформа только Android; новые пакеты не ставим.
- FSD (`AGENTS.md`): слои `app → pages → widgets → features → entities → shared`, импорт только вниз; срезы одного слоя друг друга не импортируют (`features/amount-entry` и `features/coin-drag` независимы; их склеивает страница); срез снаружи — только через `index.ts`; внутри своего среза — относительные пути; в `shared` модуль — папка с `index.ts` (`@/shared/<сегмент>/<модуль>`). `features/amount-entry` не импортирует `@/shared/db/client` и не знает о базе: данные и действия приходят пропсами; базу трогают страница и `app`.
- Деньги — только целые копейки; формат и округление — только `@/shared/lib/money`. Неразрывный пробел и минус в исходниках — эскейпами ` `, `−`, не «сырыми» символами.
- Цвета — только из токенов (`useTokens()`); исключения: затемнение фона шторки `rgba(0,0,0,0.4)` и тени.
- Цели нажатия ≥ 48 dp (ключи клавиатуры 54, кнопка «Записать» 56); у всех кнопок есть `accessibilityLabel`.
- React Compiler lint (`react-hooks/*`): без `setState` синхронно в эффекте, значения Reanimated не меняются в хуках.
- Тексты интерфейса — на русском. Файлы кода записывать **дословно** как в плане.
- Коммиты — Conventional Commits с описанием на русском, без строк `Co-Authored-By`. Хук `pre-commit` сам запускает lint-staged, `npm run typecheck` и все тесты.
- Перед каждым коммитом: `npm test`, `npm run typecheck`, `npm run lint` — без ошибок и без предупреждений в выводе тестов.

## Review Focus

1. **Мусор в вводе.** Десятая цифра, третий знак после запятой, вторая запятая, оператор в начале, оператор после оператора, оператор после запятой, бесконечные нажатия не ломают строку и не раздувают её. Тесты — задача 1 (`pressKey`).
2. **Нельзя записать пустое.** Ноль, пустой ввод, деление на ноль, отрицательный итог: кнопка недоступна, `onRecord` не вызывается. Тесты — задача 1 (`describeAmount`), задача 4 (`AmountSheet`).
3. **Недавние суммы.** Окно ровно 30 дней (17 сентября вне окна 15 октября, 16-е внутри), удалённые операции и чужие категории не считаются, порядок чаще → позже → меньше. Тесты — задача 2 (`getRecentAmounts`).
4. **Отмена.** Snackbar исчезает ровно через 5 секунд, новая запись перезапускает отсчёт, «Отменить» откатывает именно свою запись по id. Тесты — задача 4 (`UndoSnackbar`), задача 3 (`undoStore`).
5. **Превью не цель броска.** Плитка-превью над шторкой не регистрируется как цель перетаскивания и не тускнеет вместе с настоящей: иначе после закрытия шторки настоящая плитка перестала бы принимать монеты. Тесты — задача 5 (`Tile`, «превью»).

---

## File Structure

```
src/shared/lib/amount-input/        amountInput.ts (+test), index.ts           # задача 1
src/shared/ui/AppIcon/              AppIcon.tsx (+test)                         # задача 1
src/entities/transaction/           model/suggestions.ts (+test), index.ts      # задача 2
src/entities/budget/                model/overview.ts (+test), index.ts         # задача 2 (projectExpense)
src/features/amount-entry/model/    session.ts entryStore.ts undoStore.ts (+tests), useKeyboardInset.ts   # задача 3
src/features/amount-entry/ui/       Keypad.tsx AmountSheet.tsx UndoSnackbar.tsx testUtils.tsx (+tests)    # задача 4
src/features/amount-entry/index.ts                                              # задача 4
src/features/coin-drag/model/useDropTarget.ts                                   # задача 5 (параметр enabled)
src/widgets/budget-mosaic/          model/previewStrip.ts (+test), ui/Tile.tsx Mosaic.tsx TilePreview.tsx (+tests), index.ts   # задача 5
src/pages/budget/model/             entrySession.ts (+test), useEntryFlow.ts; dropNotice.ts(+test) удаляются   # задача 6
src/pages/budget/ui/BudgetPage.tsx, src/app/_layout.tsx                          # задача 6
```

---

### Task 1: Модель ввода суммы и значки

**Files:**
- Create: `src/shared/lib/amount-input/amountInput.ts`, `amountInput.test.ts`, `index.ts`
- Modify: `src/shared/ui/AppIcon/AppIcon.tsx`, `src/shared/ui/AppIcon/AppIcon.test.ts`

**Interfaces (Produces):**

```ts
// @/shared/lib/amount-input
export type AmountKey = '0'…'9' | ',' | '+' | '−' | '×' | '÷' | 'back' | 'clear';
export const MAX_INTEGER_DIGITS = 9;
export function pressKey(expr: string, key: AmountKey): string;
export function formatExpression(expr: string): string;              // «1000+240» → «1 000 + 240»
export interface AmountView { expression: string | null; display: string; value: Kopecks | null }
export function describeAmount(expr: string): AmountView;
export function isRecordable(view: AmountView): view is AmountView & { value: Kopecks };
export function expressionFromKopecks(amount: Kopecks): string;      // 124000 → «1240», 12050 → «120,5»
// @/shared/ui/AppIcon: ICONS получает 'delete' и 'message-square'; resolveIcon не путает имена из прототипа объекта
```

- [ ] **Step 1: Тесты** — `src/shared/lib/amount-input/amountInput.test.ts` и новый тест в `src/shared/ui/AppIcon/AppIcon.test.ts` (файл заменить целиком):

```ts
import {
  type AmountKey,
  describeAmount,
  expressionFromKopecks,
  formatExpression,
  isRecordable,
  MAX_INTEGER_DIGITS,
  pressKey,
} from './amountInput';

const MINUS = '−';
const NB = ' ';

/** Набрать строку клавиш подряд. */
const type = (...keys: AmountKey[]) => keys.reduce((expr, key) => pressKey(expr, key), '');

describe('pressKey', () => {
  it('цифры дописываются, ведущий ноль заменяется', () => {
    expect(type('1', '2', '4', '0')).toBe('1240');
    expect(type('0', '5')).toBe('5');
    expect(type('0', '0', '0')).toBe('0');
  });

  it('целая часть — не больше девяти цифр', () => {
    const nine = type(...(Array(MAX_INTEGER_DIGITS).fill('9') as AmountKey[]));
    expect(nine).toBe('999999999');
    expect(pressKey(nine, '1')).toBe(nine);
    // в новом числе после оператора счёт цифр начинается заново
    expect(pressKey(pressKey(nine, '+'), '1')).toBe('999999999+1');
  });

  it('запятая: одна на число, пустое число начинается с «0,», не больше двух знаков', () => {
    expect(type(',')).toBe('0,');
    expect(type('5', ',', ',')).toBe('5,');
    expect(type('5', ',', '2', '5', '7')).toBe('5,25');
    expect(type('5', '+', ',')).toBe('5+0,');
    expect(type('5', ',', '5', '+', '2', ',', '5')).toBe('5,5+2,5');
  });

  it('оператор: не в начале, повторный заменяет предыдущий, после запятой убирает её', () => {
    expect(type('+')).toBe('');
    expect(type(MINUS as AmountKey)).toBe('');
    expect(type('5', '+')).toBe('5+');
    expect(type('5', '+', '×')).toBe('5×');
    expect(type('5', ',', '+')).toBe('5+');
    expect(type('1', '0', '÷', '4')).toBe('10÷4');
  });

  it('ввод ограничен по длине строки', () => {
    let expr = '1';
    for (let i = 0; i < 100; i += 1) expr = pressKey(pressKey(expr, '+'), '1');
    expect(expr.length).toBeLessThanOrEqual(40);
  });

  it('стереть: последний символ; очистить: всё', () => {
    expect(pressKey('12+3', 'back')).toBe('12+');
    expect(pressKey('', 'back')).toBe('');
    expect(pressKey('12+3', 'clear')).toBe('');
  });
});

describe('formatExpression', () => {
  it('группы по три цифры через неразрывный пробел, пробелы вокруг операторов', () => {
    expect(formatExpression('1000+240')).toBe(`1${NB}000 + 240`);
    expect(formatExpression('1234567,5×2')).toBe(`1${NB}234${NB}567,5 × 2`);
    expect(formatExpression('5')).toBe('5');
    expect(formatExpression('')).toBe('');
    expect(formatExpression('5,')).toBe('5,');
    expect(formatExpression(`10${MINUS}3`)).toBe(`10 ${MINUS} 3`);
  });
});

describe('describeAmount', () => {
  it('пусто — «0», итога нет, записать нельзя', () => {
    const view = describeAmount('');
    expect(view).toEqual({ expression: null, display: '0', value: null });
    expect(isRecordable(view)).toBe(false);
  });

  it('просто число: показывается как набрано (с запятой на конце), итог в копейках', () => {
    expect(describeAmount('1240')).toEqual({ expression: null, display: `1${NB}240`, value: 124000 });
    expect(describeAmount('5,').display).toBe('5,');
    expect(describeAmount('5,5').value).toBe(550);
  });

  it('выражение: строка выражения над суммой и результат вместо набранного', () => {
    const view = describeAmount('1000+240');
    expect(view.expression).toBe(`1${NB}000 + 240`);
    expect(view.display).toBe(`1${NB}240`);
    expect(view.value).toBe(124000);
    expect(isRecordable(view)).toBe(true);
  });

  it('висящий оператор не мешает записи, но выражением не считается', () => {
    const view = describeAmount('1000+');
    expect(view.expression).toBeNull();
    expect(view.value).toBe(100000);
  });

  it('деление на ноль и отрицательный итог записать нельзя', () => {
    expect(isRecordable(describeAmount('5÷0'))).toBe(false);
    expect(describeAmount('5÷0').value).toBeNull();
    expect(isRecordable(describeAmount(`5${MINUS}10`))).toBe(false);
    expect(isRecordable(describeAmount('0'))).toBe(false);
  });

  it('копейки в итоге показываются, когда они есть', () => {
    expect(describeAmount('10÷4').display).toBe('2,50');
    expect(describeAmount('0,01+0,02').value).toBe(3);
  });
});

describe('expressionFromKopecks', () => {
  it.each([
    [124000, '1240'],
    [12050, '120,5'],
    [12005, '120,05'],
    [50, '0,5'],
    [1, '0,01'],
    [100, '1'],
  ])('%p коп. → «%s»', (kopecks, expected) => {
    expect(expressionFromKopecks(kopecks)).toBe(expected);
  });

  it('результат читается калькулятором обратно в ту же сумму', () => {
    for (const kopecks of [1, 50, 99, 100, 12050, 12005, 124000, 99999999]) {
      expect(describeAmount(expressionFromKopecks(kopecks)).value).toBe(kopecks);
    }
  });
});
```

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
    for (const name of ['chevron-down', 'arrow-down-right', 'bell', 'delete', 'message-square'])
      expect(name in ICONS).toBe(true);
  });

  it('неизвестное имя даёт запасной значок, а не undefined', () => {
    const fallback = resolveIcon('нет-такого-значка');
    expect(fallback).toBeDefined();
    expect(fallback).not.toBe(ICONS['house']);
  });

  it('имена из прототипа объекта («constructor») тоже дают запасной значок', () => {
    expect(resolveIcon('constructor')).toBe(resolveIcon('нет-такого-значка'));
    expect(resolveIcon('toString')).toBe(resolveIcon('нет-такого-значка'));
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/shared/lib/amount-input src/shared/ui/AppIcon`
Expected: FAIL — `Cannot find module './amountInput'`; тест `AppIcon` про `delete` и `constructor` падает.

- [ ] **Step 3: Реализация**

`src/shared/lib/amount-input/amountInput.ts`:

```ts
import { evaluateExpression, isExpression } from '../calc';
import { formatMoney, type Kopecks } from '../money';

/** Клавиши своей клавиатуры шторки суммы. */
export type AmountKey =
  '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | '+' | '−' | '×' | '÷' | 'back' | 'clear';

/** Целая часть числа — не больше 9 цифр (PLAN.md, 5.1). */
export const MAX_INTEGER_DIGITS = 9;
const MAX_DECIMALS = 2;
const MAX_LENGTH = 40;
const OPERATORS = '+−×÷';

const isOperator = (char: string | undefined): boolean => char !== undefined && OPERATORS.includes(char);

/** Число, которое сейчас набирается: всё после последнего оператора. */
function currentOperand(expr: string): string {
  let i = expr.length;
  while (i > 0 && !isOperator(expr[i - 1])) i -= 1;
  return expr.slice(i);
}

/**
 * Одно нажатие клавиши: новая строка выражения. Лишние нажатия (четвёртый знак после запятой, десятая цифра,
 * вторая запятая, оператор в начале) игнорируются. Оператор после оператора заменяет его; оператор сразу
 * после запятой убирает её. «0» перед цифрой заменяется этой цифрой.
 */
export function pressKey(expr: string, key: AmountKey): string {
  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);

  const operand = currentOperand(expr);

  if (isOperator(key)) {
    if (expr === '') return expr;
    const last = expr[expr.length - 1];
    if (isOperator(last)) return expr.slice(0, -1) + key;
    if (last === ',') return expr.slice(0, -1) + key;
    return expr.length >= MAX_LENGTH ? expr : expr + key;
  }

  if (expr.length >= MAX_LENGTH) return expr;

  if (key === ',') {
    if (operand.includes(',')) return expr;
    return operand === '' ? `${expr}0,` : `${expr},`;
  }

  // цифра
  if (operand.includes(',')) {
    const decimals = operand.length - operand.indexOf(',') - 1;
    return decimals >= MAX_DECIMALS ? expr : expr + key;
  }
  if (operand === '0') return expr.slice(0, -1) + key;
  if (operand.length >= MAX_INTEGER_DIGITS) return expr;
  return expr + key;
}

/** Выражение для показа: группы по три цифры через неразрывный пробел, вокруг операторов обычные пробелы. */
export function formatExpression(expr: string): string {
  return expr
    .replace(/\d+(?:,\d*)?/g, (number) => {
      const [integer = '', fraction] = number.split(',');
      const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      return fraction === undefined ? grouped : `${grouped},${fraction}`;
    })
    .replace(/([+−×÷])/g, ' $1 ')
    .trim();
}

export interface AmountView {
  /** Строка выражения над суммой («1 000 + 240»); null, если набрано просто число. */
  expression: string | null;
  /** Крупная сумма: набранное число или результат выражения. */
  display: string;
  /** Итог в копейках; null — выражение пустое или с ошибкой (деление на ноль и т. п.). */
  value: Kopecks | null;
}

/** Всё, что нужно шторке для показа текущего ввода. */
export function describeAmount(expr: string): AmountView {
  const result = evaluateExpression(expr);
  const value = result.ok ? result.value : null;
  const expression = isExpression(expr) ? formatExpression(expr) : null;
  const display =
    expression !== null && value !== null
      ? formatMoney(value, { currency: false, kopecks: 'auto' })
      : formatExpression(expr) || '0';
  return { expression, display, value };
}

/** Можно ли записывать: итог есть и он положительный. */
export function isRecordable(view: AmountView): view is AmountView & { value: Kopecks } {
  return view.value !== null && view.value > 0;
}

/** Ввод из готовой суммы (чип недавних сумм): 124000 → «1240», 12050 → «120,5». */
export function expressionFromKopecks(amount: Kopecks): string {
  const rubles = Math.trunc(amount / 100);
  const rest = amount % 100;
  if (rest === 0) return String(rubles);
  return `${rubles},${String(rest).padStart(2, '0').replace(/0$/, '')}`;
}
```

`src/shared/lib/amount-input/index.ts`:

```ts
export * from './amountInput';
```

`src/shared/ui/AppIcon/AppIcon.tsx` заменить целиком:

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
  Delete,
  Heart,
  House,
  Laptop,
  type LucideIcon,
  MessageSquare,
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
  delete: Delete,
  'message-square': MessageSquare,
};

/** Неизвестное имя (например, из будущей версии базы) не роняет экран, а показывает запасной значок. */
export function resolveIcon(name: string): LucideIcon {
  return Object.hasOwn(ICONS, name) ? ICONS[name]! : Shapes;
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

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/shared/lib/amount-input src/shared/ui/AppIcon`
Expected: PASS — `amountInput` 20 тестов, `AppIcon` 4.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/amount-input src/shared/ui/AppIcon
git commit -m "feat: модель ввода суммы — нажатия клавиш, выражение, итог; значки delete и message-square"
```

---

### Task 2: Подсказки по категории и превью расхода

**Files:**
- Create: `src/entities/transaction/model/suggestions.ts`, `suggestions.test.ts`
- Modify: `src/entities/transaction/index.ts`, `src/entities/budget/model/overview.ts`, `src/entities/budget/model/overview.test.ts`, `src/entities/budget/index.ts`

**Interfaces (Produces):**

```ts
// @/entities/transaction (к addTransaction, softDeleteTransaction)
export function getRecentAmounts(db: Db, categoryId: string, today: DateKey, limit = 3): Promise<Kopecks[]>;
export function getLastAccountForCategory(db: Db, categoryId: string): Promise<string | null>;
// @/entities/budget (к getBudgetOverview)
export function projectExpense(row: BudgetRow, amount: Kopecks, nearThreshold: number): BudgetRow;
```

- [ ] **Step 1: Тесты** — `src/entities/transaction/model/suggestions.test.ts` (новый); в `src/entities/budget/model/overview.test.ts` заменить строку импорта `import { type BudgetSettings, getBudgetOverview, tileState } from './overview';` на `import { type BudgetRow, type BudgetSettings, getBudgetOverview, projectExpense, tileState } from './overview';` и дописать в конец файла блок `describe('projectExpense', …)`:

```ts
import { createTestDb, insertTestTransaction, seededIds } from '@/shared/db/testing';

import { getLastAccountForCategory, getRecentAmounts } from './suggestions';

async function setup() {
  const db = createTestDb();
  const { account, category } = await seededIds(db);
  const expense = (amount: number, date: string, patch: Record<string, unknown> = {}) =>
    insertTestTransaction(db, {
      type: 'expense',
      amount,
      date,
      fromAccountId: account['Основная']!,
      categoryId: category['Продукты']!,
      ...patch,
    });
  return { db, account, category, expense };
}

const TODAY = '2026-10-15';

describe('getRecentAmounts', () => {
  it('самые частые суммы: чаще → позже → меньше, не больше трёх', async () => {
    const { db, category, expense } = await setup();
    expense(50000, '2026-10-01');
    expense(50000, '2026-10-02');
    expense(50000, '2026-10-03');
    expense(124000, '2026-10-05');
    expense(124000, '2026-10-06');
    expense(30000, '2026-10-14'); // раз, но позже всех
    expense(20000, '2026-10-10'); // раз, раньше
    expense(10000, '2026-10-10'); // раз, раньше, меньше
    expect(await getRecentAmounts(db, category['Продукты']!, TODAY)).toEqual([50000, 124000, 30000]);
    expect(await getRecentAmounts(db, category['Продукты']!, TODAY, 5)).toEqual([50000, 124000, 30000, 10000, 20000]);
  });

  it('окно — 30 дней включая сегодня: 17 сентября уже вне, 16-е ещё внутри', async () => {
    const { db, category, expense } = await setup();
    expense(111, '2026-09-15');
    expense(222, '2026-09-16');
    expect(await getRecentAmounts(db, category['Продукты']!, TODAY)).toEqual([222]);
    expense(333, '2026-09-17');
    expect(await getRecentAmounts(db, category['Продукты']!, '2026-10-16')).toEqual([333]);
  });

  it('удалённые операции и чужие категории не учитываются', async () => {
    const { db, category, expense } = await setup();
    expense(70000, '2026-10-10', { deletedAt: Date.now() });
    expense(80000, '2026-10-10', { categoryId: category['Кафе']! });
    expect(await getRecentAmounts(db, category['Продукты']!, TODAY)).toEqual([]);
  });

  it('без операций — пусто', async () => {
    const { db, category } = await setup();
    expect(await getRecentAmounts(db, category['Кафе']!, TODAY)).toEqual([]);
  });
});

describe('getLastAccountForCategory', () => {
  it('счёт самой поздней операции категории', async () => {
    const { db, account, category, expense } = await setup();
    expense(1000, '2026-10-01', { fromAccountId: account['Основная']! });
    expense(1000, '2026-10-09', { fromAccountId: account['Накопления']! });
    expect(await getLastAccountForCategory(db, category['Продукты']!)).toBe(account['Накопления']);
  });

  it('при одной дате побеждает позже созданная запись', async () => {
    const { db, account, category, expense } = await setup();
    expense(1000, '2026-10-09', { fromAccountId: account['Основная']!, createdAt: 1000 });
    expense(1000, '2026-10-09', { fromAccountId: account['Накопления']!, createdAt: 2000 });
    expect(await getLastAccountForCategory(db, category['Продукты']!)).toBe(account['Накопления']);
  });

  it('доход: счёт зачисления; удалённые пропускаются; нет операций — null', async () => {
    const { db, account, category, expense } = await setup();
    expect(await getLastAccountForCategory(db, category['Продукты']!)).toBeNull();
    insertTestTransaction(db, {
      type: 'income',
      amount: 5000000,
      date: '2026-10-01',
      toAccountId: account['Накопления']!,
      categoryId: category['Зарплата']!,
    });
    expect(await getLastAccountForCategory(db, category['Зарплата']!)).toBe(account['Накопления']);
    expense(1000, '2026-10-12', { fromAccountId: account['Накопления']!, deletedAt: Date.now() });
    expense(1000, '2026-10-02', { fromAccountId: account['Основная']! });
    expect(await getLastAccountForCategory(db, category['Продукты']!)).toBe(account['Основная']);
  });
});
```

```ts

describe('projectExpense', () => {
  const base: BudgetRow = {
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
  };

  it('прибавляет трату и уменьшает остаток, исходная строка не меняется', () => {
    const next = projectExpense(base, 124_000, 0.9);
    expect(next).toMatchObject({ spent: 1_248_000, remaining: 552_000, state: 'normal' });
    expect(base.spent).toBe(1_124_000);
  });

  it('состояние пересчитывается: «почти» с 90%, «перерасход» выше доступного', () => {
    expect(projectExpense(base, 500_000, 0.9).state).toBe('near');
    const over = projectExpense(base, 800_000, 0.9);
    expect(over).toMatchObject({ remaining: -124_000, state: 'over' });
  });

  it('категория без лимита остаётся «обычной», тратится только spent', () => {
    const free: BudgetRow = { ...base, hasLimit: false, limit: 0, available: 0, spent: 5_000, remaining: 0 };
    const next = projectExpense(free, 10_000, 0.9);
    expect(next.state).toBe('normal');
    expect(next.spent).toBe(15_000);
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/entities/transaction/model/suggestions.test.ts src/entities/budget/model/overview.test.ts`
Expected: FAIL — `Cannot find module './suggestions'`; `projectExpense is not a function`.

- [ ] **Step 3: Реализация**

`src/entities/transaction/model/suggestions.ts`:

```ts
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';

import { transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { Kopecks } from '@/shared/lib/money';
import { addDays, type DateKey } from '@/shared/lib/period';

/** Окно «недавних» сумм: последние 30 дней включая сегодня. */
const RECENT_DAYS = 30;

/**
 * Самые частые суммы по категории за последние 30 дней (чипы шторки ввода). Порядок: чаще → позже → меньше.
 * Учитываются расходы и доходы с этой категорией; удалённые операции — нет.
 */
export async function getRecentAmounts(db: Db, categoryId: string, today: DateKey, limit = 3): Promise<Kopecks[]> {
  const since = addDays(today, -(RECENT_DAYS - 1));
  const rows = await db
    .select({
      amount: transactions.amount,
      uses: sql<number>`count(*)`,
      latest: sql<string>`max(${transactions.date})`,
    })
    .from(transactions)
    .where(and(eq(transactions.categoryId, categoryId), isNull(transactions.deletedAt), gte(transactions.date, since)))
    .groupBy(transactions.amount)
    .orderBy(desc(sql`count(*)`), desc(sql`max(${transactions.date})`), transactions.amount)
    .limit(limit);
  return rows.map((row) => row.amount);
}

/**
 * Счёт, которым в последний раз пользовались для категории (расход — откуда, доход — куда); null, если операций не было.
 * Нужен, чтобы тап по плитке сразу открывал шторку с привычным счётом.
 */
export async function getLastAccountForCategory(db: Db, categoryId: string): Promise<string | null> {
  const row = await db
    .select({ from: transactions.fromAccountId, to: transactions.toAccountId, type: transactions.type })
    .from(transactions)
    .where(and(eq(transactions.categoryId, categoryId), isNull(transactions.deletedAt)))
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(1)
    .get();
  if (!row) return null;
  return row.type === 'income' ? row.to : row.from;
}
```

`src/entities/transaction/index.ts` заменить целиком:

```ts
export { addTransaction, type NewTransaction, softDeleteTransaction } from './model/transactions';
export { getLastAccountForCategory, getRecentAmounts } from './model/suggestions';
```

В конец `src/entities/budget/model/overview.ts` дописать:

```ts

/** Как изменится плитка, если записать ещё один расход на `amount` (превью шторки ввода суммы). */
export function projectExpense(row: BudgetRow, amount: Kopecks, nearThreshold: number): BudgetRow {
  const spent = row.spent + amount;
  return {
    ...row,
    spent,
    remaining: row.remaining - amount,
    state: row.hasLimit ? tileState(row.available, spent, nearThreshold) : 'normal',
  };
}
```

`src/entities/budget/index.ts` заменить целиком:

```ts
export {
  type BudgetOverview,
  type BudgetRow,
  type BudgetSettings,
  getBudgetOverview,
  projectExpense,
  type TileState,
  tileState,
} from './model/overview';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/entities`
Expected: PASS — `suggestions` 7 тестов, `overview` 22 теста, остальные наборы без изменений.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/entities
git commit -m "feat: недавние суммы и последний счёт категории, projectExpense для превью шторки"
```

---

### Task 3: Модель шторки: сессия, хранилища, подписи

**Files:**
- Create: `src/features/amount-entry/model/session.ts`, `session.test.ts`, `entryStore.ts`, `entryStore.test.ts`, `undoStore.ts`, `undoStore.test.ts`, `useKeyboardInset.ts`

Индекс среза (`index.ts`) создаётся в задаче 4 вместе с UI.

**Interfaces (Consumes):** `pressKey`, `AmountKey` из `@/shared/lib/amount-input`; `NewTransaction` из `@/entities/transaction`; `formatMoney`, `addDays`.

**Interfaces (Produces):**

```ts
// session.ts
export interface Party { id: string; name: string }
export type EntrySession = { type: 'expense'; account: Party; category: Party } | { type: 'income'; category: Party; account: Party } | { type: 'transfer'; from: Party; to: Party };
export type DayOffset = 0 | -1;
export interface EntryDraft { session: EntrySession; amount: Kopecks; dayOffset: DayOffset; note: string }
export interface EntryInfo { categoryRemaining?: Kopecks; sourceBalance?: Kopecks; targetBalance?: Kopecks }
export function contextLabel(session: EntrySession): string;                 // «Основная → Продукты»
export function actionLabel(session: EntrySession, amount: Kopecks | null): string;   // «Записать −1 240 ₽»
export function afterLine(session: EntrySession, info: EntryInfo, amount: Kopecks | null): string | null;
export function buildTransaction(draft: EntryDraft, today: DateKey): NewTransaction;
// entryStore.ts
export const useEntryStore;   // zustand: session, expression, dayOffset, note, open/close/press/setExpression/setDayOffset/setNote
// undoStore.ts
export const UNDO_MS = 5000;  export interface UndoEntry { id: string; label: string }
export const useUndoStore;    // zustand: entry, token, show, dismiss
// useKeyboardInset.ts
export function useKeyboardInset(): number;
```

- [ ] **Step 1: Тесты** — `session.test.ts`, `entryStore.test.ts`, `undoStore.test.ts`:

```ts
import { actionLabel, afterLine, buildTransaction, contextLabel, type EntryDraft, type EntrySession } from './session';

const NB = ' ';
const MINUS = '−';

const expense: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};
const income: EntrySession = {
  type: 'income',
  category: { id: 'salary', name: 'Зарплата' },
  account: { id: 'main', name: 'Основная' },
};
const transfer: EntrySession = {
  type: 'transfer',
  from: { id: 'main', name: 'Основная' },
  to: { id: 'savings', name: 'Накопления' },
};

describe('contextLabel', () => {
  it('откуда → куда для всех трёх видов', () => {
    expect(contextLabel(expense)).toBe('Основная → Продукты');
    expect(contextLabel(income)).toBe('Зарплата → Основная');
    expect(contextLabel(transfer)).toBe('Основная → Накопления');
  });
});

describe('actionLabel', () => {
  it('расход со знаком «−», доход с «+», перевод без знака', () => {
    expect(actionLabel(expense, 124000)).toBe(`Записать ${MINUS}1${NB}240${NB}₽`);
    expect(actionLabel(income, 5000000)).toBe(`Записать +50${NB}000${NB}₽`);
    expect(actionLabel(transfer, 124050)).toBe(`Перевести 1${NB}240,50${NB}₽`);
  });

  it('без суммы — просто глагол', () => {
    expect(actionLabel(expense, null)).toBe('Записать');
    expect(actionLabel(transfer, null)).toBe('Перевести');
  });
});

describe('afterLine', () => {
  it('расход: остаток категории минус сумма; ниже нуля — перерасход', () => {
    expect(afterLine(expense, { categoryRemaining: 676000 }, 124000)).toBe(`Останется: 5${NB}520${NB}₽`);
    expect(afterLine(expense, { categoryRemaining: 676000 }, null)).toBe(`Останется: 6${NB}760${NB}₽`);
    expect(afterLine(expense, { categoryRemaining: 100000 }, 186000)).toBe(`Перерасход: 860${NB}₽`);
    expect(afterLine(expense, { categoryRemaining: 100000 }, 100000)).toBe(`Останется: 0${NB}₽`);
  });

  it('уже ушедшая в минус категория: остаток отрицательный — перерасход растёт', () => {
    expect(afterLine(expense, { categoryRemaining: -86000 }, 14000)).toBe(`Перерасход: 1${NB}000${NB}₽`);
  });

  it('доход: баланс счёта после зачисления; перевод: остаток на счёте-источнике', () => {
    expect(afterLine(income, { targetBalance: 4821500 }, 5000000)).toBe(`На счёте будет: 98${NB}215${NB}₽`);
    expect(afterLine(transfer, { sourceBalance: 4821500 }, 1000000)).toBe(`Останется на счёте: 38${NB}215${NB}₽`);
  });

  it('нет данных — строки нет', () => {
    expect(afterLine(expense, {}, 1000)).toBeNull();
    expect(afterLine(income, {}, 1000)).toBeNull();
    expect(afterLine(transfer, {}, 1000)).toBeNull();
  });
});

describe('buildTransaction', () => {
  const draft = (session: EntrySession, patch: Partial<EntryDraft> = {}): EntryDraft => ({
    session,
    amount: 124000,
    dayOffset: 0,
    note: '',
    ...patch,
  });

  it('расход: списание со счёта на категорию', () => {
    expect(buildTransaction(draft(expense), '2026-10-15')).toEqual({
      type: 'expense',
      amount: 124000,
      date: '2026-10-15',
      note: undefined,
      fromAccountId: 'main',
      categoryId: 'food',
    });
  });

  it('доход: зачисление на счёт с категорией дохода', () => {
    expect(buildTransaction(draft(income), '2026-10-15')).toMatchObject({
      type: 'income',
      toAccountId: 'main',
      categoryId: 'salary',
    });
  });

  it('перевод: между счетами, без категории', () => {
    const tx = buildTransaction(draft(transfer), '2026-10-15');
    expect(tx).toMatchObject({ type: 'transfer', fromAccountId: 'main', toAccountId: 'savings' });
    expect(tx).not.toHaveProperty('categoryId');
  });

  it('«Вчера» сдвигает дату, в том числе через границу месяца', () => {
    expect(buildTransaction(draft(expense, { dayOffset: -1 }), '2026-10-15').date).toBe('2026-10-14');
    expect(buildTransaction(draft(expense, { dayOffset: -1 }), '2026-11-01').date).toBe('2026-10-31');
  });

  it('комментарий обрезается по краям, пустой становится undefined', () => {
    expect(buildTransaction(draft(expense, { note: '  Пятёрочка ' }), '2026-10-15').note).toBe('Пятёрочка');
    expect(buildTransaction(draft(expense, { note: '   ' }), '2026-10-15').note).toBeUndefined();
  });
});
```

```ts
import { useEntryStore } from './entryStore';
import type { EntrySession } from './session';

const session: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};
const state = () => useEntryStore.getState();

beforeEach(() => state().close());

describe('entryStore', () => {
  it('open открывает шторку с чистым вводом', () => {
    state().open(session);
    expect(state()).toMatchObject({ session, expression: '', dayOffset: 0, note: '' });
  });

  it('повторный open сбрасывает прошлый ввод', () => {
    state().open(session);
    state().press('5');
    state().setDayOffset(-1);
    state().setNote('кофе');
    state().open(session);
    expect(state()).toMatchObject({ expression: '', dayOffset: 0, note: '' });
  });

  it('press набирает выражение через pressKey', () => {
    state().open(session);
    (['1', '0', '0', '0', '+', '2', '4', '0'] as const).forEach((key) => state().press(key));
    expect(state().expression).toBe('1000+240');
    state().press('back');
    expect(state().expression).toBe('1000+24');
    state().press('clear');
    expect(state().expression).toBe('');
  });

  it('setExpression подставляет сумму чипа', () => {
    state().open(session);
    state().setExpression('1240');
    expect(state().expression).toBe('1240');
  });

  it('пока шторка закрыта, ввод игнорируется', () => {
    state().press('5');
    state().setExpression('99');
    state().setDayOffset(-1);
    state().setNote('x');
    expect(state()).toMatchObject({ session: null, expression: '', dayOffset: 0, note: '' });
  });

  it('close закрывает и очищает ввод', () => {
    state().open(session);
    state().press('7');
    state().close();
    expect(state()).toMatchObject({ session: null, expression: '', note: '' });
  });
});
```

```ts
import { useUndoStore } from './undoStore';

const state = () => useUndoStore.getState();

beforeEach(() => state().dismiss());

describe('undoStore', () => {
  it('show запоминает запись, dismiss убирает', () => {
    state().show({ id: 'a', label: '−1 240 ₽ в Продукты' });
    expect(state().entry).toEqual({ id: 'a', label: '−1 240 ₽ в Продукты' });
    state().dismiss();
    expect(state().entry).toBeNull();
  });

  it('каждый показ увеличивает token (таймер перезапускается даже для той же записи)', () => {
    const before = state().token;
    state().show({ id: 'a', label: 'x' });
    state().show({ id: 'a', label: 'x' });
    expect(state().token).toBe(before + 2);
  });

  it('новая запись заменяет предыдущую', () => {
    state().show({ id: 'a', label: 'x' });
    state().show({ id: 'b', label: 'y' });
    expect(state().entry?.id).toBe('b');
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/features/amount-entry`
Expected: FAIL — `Cannot find module './session'`, `'./entryStore'`, `'./undoStore'`.

- [ ] **Step 3: Реализация**

`src/features/amount-entry/model/session.ts`:

```ts
import type { NewTransaction } from '@/entities/transaction';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { addDays, type DateKey } from '@/shared/lib/period';

/** Счёт или категория в контексте шторки. */
export interface Party {
  id: string;
  name: string;
}

/** Что записывает шторка: расход (счёт → категория), доход (категория дохода → счёт) или перевод (счёт → счёт). */
export type EntrySession =
  | { type: 'expense'; account: Party; category: Party }
  | { type: 'income'; category: Party; account: Party }
  | { type: 'transfer'; from: Party; to: Party };

/** День операции: сегодня или вчера (быстрый выбор в шторке). */
export type DayOffset = 0 | -1;

/** Введённое в шторке, готовое к записи. */
export interface EntryDraft {
  session: EntrySession;
  amount: Kopecks;
  dayOffset: DayOffset;
  note: string;
}

/** Цифры для строки «Останется»: берутся со страницы из обзора бюджета и балансов счетов. */
export interface EntryInfo {
  /** Остаток категории расхода до записи. */
  categoryRemaining?: Kopecks;
  /** Баланс счёта-источника (расход, перевод). */
  sourceBalance?: Kopecks;
  /** Баланс счёта-получателя (доход). */
  targetBalance?: Kopecks;
}

const rub = (value: Kopecks) => formatMoney(value, { kopecks: 'never' });

/** «Основная → Продукты» — строка контекста над суммой. */
export function contextLabel(session: EntrySession): string {
  switch (session.type) {
    case 'expense':
      return `${session.account.name} → ${session.category.name}`;
    case 'income':
      return `${session.category.name} → ${session.account.name}`;
    case 'transfer':
      return `${session.from.name} → ${session.to.name}`;
  }
}

/** Подпись главной кнопки: «Записать −1 240 ₽», у дохода «+», у перевода «Перевести». */
export function actionLabel(session: EntrySession, amount: Kopecks | null): string {
  if (amount === null) return session.type === 'transfer' ? 'Перевести' : 'Записать';
  switch (session.type) {
    case 'expense':
      return `Записать ${formatMoney(-amount)}`;
    case 'income':
      return `Записать ${formatMoney(amount, { sign: 'always' })}`;
    case 'transfer':
      return `Перевести ${formatMoney(amount)}`;
  }
}

/**
 * Строка под суммой, обновляется на каждое нажатие. Названия категорий не склоняем («Останется в “Продуктах”» из макета
 * без склонения не получить), поэтому формулировки нейтральные; категория уже названа в строке контекста.
 */
export function afterLine(session: EntrySession, info: EntryInfo, amount: Kopecks | null): string | null {
  const entered = amount ?? 0;
  if (session.type === 'expense') {
    if (info.categoryRemaining === undefined) return null;
    const after = info.categoryRemaining - entered;
    return after >= 0 ? `Останется: ${rub(after)}` : `Перерасход: ${rub(-after)}`;
  }
  if (session.type === 'income') {
    return info.targetBalance === undefined ? null : `На счёте будет: ${rub(info.targetBalance + entered)}`;
  }
  return info.sourceBalance === undefined ? null : `Останется на счёте: ${rub(info.sourceBalance - entered)}`;
}

/** Операция для записи в базу. today — сегодняшний день по часам устройства в момент записи. */
export function buildTransaction(draft: EntryDraft, today: DateKey): NewTransaction {
  const date = addDays(today, draft.dayOffset);
  const note = draft.note.trim() || undefined;
  const { session, amount } = draft;
  switch (session.type) {
    case 'expense':
      return {
        type: 'expense',
        amount,
        date,
        note,
        fromAccountId: session.account.id,
        categoryId: session.category.id,
      };
    case 'income':
      return { type: 'income', amount, date, note, toAccountId: session.account.id, categoryId: session.category.id };
    case 'transfer':
      return { type: 'transfer', amount, date, note, fromAccountId: session.from.id, toAccountId: session.to.id };
  }
}
```

`src/features/amount-entry/model/entryStore.ts`:

```ts
import { create } from 'zustand';

import { type AmountKey, pressKey } from '@/shared/lib/amount-input';

import type { DayOffset, EntrySession } from './session';

interface EntryState {
  /** Открытая шторка: что записываем. null — шторка закрыта. */
  session: EntrySession | null;
  /** Набранное выражение («1000+240»). */
  expression: string;
  dayOffset: DayOffset;
  note: string;
  open: (session: EntrySession) => void;
  close: () => void;
  press: (key: AmountKey) => void;
  setExpression: (expression: string) => void;
  setDayOffset: (dayOffset: DayOffset) => void;
  setNote: (note: string) => void;
}

const closed = { session: null, expression: '', dayOffset: 0, note: '' } as const;

export const useEntryStore = create<EntryState>((set) => ({
  ...closed,
  open: (session) => set({ session, expression: '', dayOffset: 0, note: '' }),
  close: () => set(closed),
  press: (key) => set((state) => (state.session ? { expression: pressKey(state.expression, key) } : state)),
  setExpression: (expression) => set((state) => (state.session ? { expression } : state)),
  setDayOffset: (dayOffset) => set((state) => (state.session ? { dayOffset } : state)),
  setNote: (note) => set((state) => (state.session ? { note } : state)),
}));
```

`src/features/amount-entry/model/undoStore.ts`:

```ts
import { create } from 'zustand';

/** Сколько секунд после записи доступна отмена (DESIGN.md: snackbar «Записано · Отменить», 5 секунд). */
export const UNDO_MS = 5000;

export interface UndoEntry {
  /** id записанной операции. */
  id: string;
  /** Для озвучивания: «−1 240 ₽ в Продукты». */
  label: string;
}

interface UndoState {
  entry: UndoEntry | null;
  /** Растёт при каждом показе: новая запись перезапускает таймер, даже если текст тот же. */
  token: number;
  show: (entry: UndoEntry) => void;
  dismiss: () => void;
}

export const useUndoStore = create<UndoState>((set) => ({
  entry: null,
  token: 0,
  show: (entry) => set((state) => ({ entry, token: state.token + 1 })),
  dismiss: () => set({ entry: null }),
}));
```

`src/features/amount-entry/model/useKeyboardInset.ts` (юнит-теста нет: слушатели нативной клавиатуры, проверяется на телефоне):

```ts
import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Высота системной клавиатуры (0, пока она скрыта): шторке нужен нижний отступ, чтобы поле комментария не перекрывалось. */
export function useKeyboardInset(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/features/amount-entry`
Expected: PASS — `session` 12, `entryStore` 6, `undoStore` 3 теста.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/features/amount-entry
git commit -m "feat: модель шторки ввода суммы — сессия, хранилища ввода и отмены, подписи, сборка операции"
```

---

### Task 4: UI шторки: клавиатура, шторка, snackbar

**Files:**
- Create: `src/features/amount-entry/ui/Keypad.tsx`, `Keypad.test.tsx`, `AmountSheet.tsx`, `AmountSheet.test.tsx`, `UndoSnackbar.tsx`, `UndoSnackbar.test.tsx`, `testUtils.tsx`
- Create: `src/features/amount-entry/index.ts`

**Interfaces (Consumes):** модель задач 1 и 3; `AppIcon`, `AppText`, `useTokens`, `layout`.

**Interfaces (Produces):**

```ts
// @/features/amount-entry
export function AmountSheet(props: { info: EntryInfo; recent: readonly Kopecks[]; preview?: (amount: Kopecks | null) => ReactNode; onRecord: (draft: EntryDraft) => void }): ReactElement | null;
export function UndoSnackbar(props: { onUndo: (id: string) => void }): ReactElement | null;
export const useEntryStore, useUndoStore;
export { actionLabel, buildTransaction, contextLabel, type DayOffset, type EntryDraft, type EntryInfo, type EntrySession, type Party };
```

- [ ] **Step 1: Тесты** — `testUtils.tsx` (хелперы тестов), `Keypad.test.tsx`, `AmountSheet.test.tsx`, `UndoSnackbar.test.tsx`:

```tsx
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

/** Рендер в SafeAreaProvider с фиксированными отступами (в Jest системных нет). */
export function render(element: ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 28, left: 0, right: 0, bottom: 0 },
        }}
      >
        {element}
      </SafeAreaProvider>,
    );
  });
  return tree;
}

/** Тексты всех Text в дереве, склеенные по узлам. */
export function texts(tree: ReactTestRenderer): string[] {
  return tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''));
}

/** Нажимаемый узел по accessibilityLabel (композит Pressable с onPress). */
export function pressable(tree: ReactTestRenderer, label: string): ReactTestInstance {
  const found = tree.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );
  if (found.length === 0) throw new Error(`Нет кнопки «${label}»`);
  return found[0]!;
}

export function tap(tree: ReactTestRenderer, label: string): void {
  act(() => {
    pressable(tree, label).props.onPress();
  });
}
```

```tsx
import type { AmountKey } from '@/shared/lib/amount-input';

import { Keypad } from './Keypad';
import { pressable, render, tap } from './testUtils';

describe('Keypad', () => {
  it('шестнадцать клавиш: цифры, запятая, четыре действия, стереть', () => {
    const tree = render(<Keypad onPress={jest.fn()} />);
    for (const label of [
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      'Запятая',
      'Плюс',
      'Минус',
      'Умножить',
      'Разделить',
      'Стереть',
    ]) {
      expect(() => pressable(tree, label)).not.toThrow();
    }
  });

  it('нажатие отдаёт клавишу: цифра, запятая, действие', () => {
    const onPress = jest.fn<void, [AmountKey]>();
    const tree = render(<Keypad onPress={onPress} />);
    tap(tree, '7');
    tap(tree, 'Запятая');
    tap(tree, 'Плюс');
    tap(tree, 'Стереть');
    expect(onPress.mock.calls.map(([key]) => key)).toEqual(['7', ',', '+', 'back']);
  });

  it('долгое нажатие на «Стереть» очищает ввод', () => {
    const onPress = jest.fn<void, [AmountKey]>();
    const tree = render(<Keypad onPress={onPress} />);
    pressable(tree, 'Стереть').props.onLongPress();
    expect(onPress).toHaveBeenCalledWith('clear');
  });

  it('у остальных клавиш долгого нажатия нет', () => {
    const tree = render(<Keypad onPress={jest.fn()} />);
    expect(pressable(tree, '5').props.onLongPress).toBeUndefined();
  });
});
```

```tsx
import { Text, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { useEntryStore } from '../model/entryStore';
import type { EntrySession } from '../model/session';
import { AmountSheet } from './AmountSheet';
import { pressable, render, tap, texts } from './testUtils';

const NB = ' ';
const MINUS = '−';

const expense: EntrySession = {
  type: 'expense',
  account: { id: 'main', name: 'Основная' },
  category: { id: 'food', name: 'Продукты' },
};
const income: EntrySession = {
  type: 'income',
  category: { id: 'salary', name: 'Зарплата' },
  account: { id: 'main', name: 'Основная' },
};

const open = (session: EntrySession) => act(() => useEntryStore.getState().open(session));
const type = (...keys: string[]) => keys.forEach((key) => act(() => useEntryStore.getState().press(key as never)));

afterEach(() => {
  act(() => useEntryStore.getState().close());
});

describe('AmountSheet', () => {
  it('закрытая шторка ничего не рисует', () => {
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });

  it('открытая: контекст, дни, пустая сумма, кнопка «Записать» недоступна', () => {
    open(expense);
    const tree = render(<AmountSheet info={{ categoryRemaining: 676000 }} recent={[]} onRecord={jest.fn()} />);
    const all = texts(tree);
    expect(all).toContain('Основная → Продукты');
    expect(all).toContain('Сегодня');
    expect(all).toContain('Вчера');
    expect(all).toContain(`0${NB}₽`);
    expect(all).toContain(`Останется: 6${NB}760${NB}₽`);
    const button = pressable(tree, 'Записать');
    expect(button.props.accessibilityState).toEqual({ disabled: true });
  });

  it('набор на клавиатуре: сумма, «Останется» и кнопка обновляются на каждое нажатие', () => {
    open(expense);
    const tree = render(<AmountSheet info={{ categoryRemaining: 676000 }} recent={[]} onRecord={jest.fn()} />);
    tap(tree, '1');
    tap(tree, '2');
    tap(tree, '4');
    tap(tree, '0');
    const all = texts(tree);
    expect(all).toContain(`1${NB}240${NB}₽`);
    expect(all).toContain(`Останется: 5${NB}520${NB}₽`);
    expect(all).toContain(`Записать ${MINUS}1${NB}240${NB}₽`);
  });

  it('выражение: строка «1 000 + 240» над итогом', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    ['1', '0', '0', '0', 'Плюс', '2', '4', '0'].forEach((label) => tap(tree, label));
    const all = texts(tree);
    expect(all).toContain(`1${NB}000 + 240`);
    expect(all).toContain(`1${NB}240${NB}₽`);
  });

  it('«Записать» отдаёт черновик: вид, сумму, день и комментарий', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    ['1', '2', '4', '0'].forEach((label) => tap(tree, label));
    tap(tree, 'Вчера');
    act(() => useEntryStore.getState().setNote('Пятёрочка'));
    tap(tree, `Записать ${MINUS}1${NB}240${NB}₽`);
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord).toHaveBeenCalledWith({ session: expense, amount: 124000, dayOffset: -1, note: 'Пятёрочка' });
  });

  it('деление на ноль: записать нельзя', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    ['5', 'Разделить', '0'].forEach((label) => tap(tree, label));
    expect(pressable(tree, 'Записать').props.accessibilityState).toEqual({ disabled: true });
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('чип недавней суммы подставляет её в ввод', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[50000, 124000]} onRecord={jest.fn()} />);
    tap(tree, `Подставить 1${NB}240${NB}₽`);
    expect(useEntryStore.getState().expression).toBe('1240');
    expect(texts(tree)).toContain(`1${NB}240${NB}₽`);
  });

  it('доход: кнопка со знаком «+» и баланс счёта после зачисления', () => {
    open(income);
    const tree = render(<AmountSheet info={{ targetBalance: 4821500 }} recent={[]} onRecord={jest.fn()} />);
    type('5', '0', '0', '0', '0');
    const all = texts(tree);
    expect(all).toContain(`Записать +50${NB}000${NB}₽`);
    expect(all).toContain(`На счёте будет: 98${NB}215${NB}₽`);
  });

  it('плитка-превью получает введённую сумму (null, пока ничего не набрано)', () => {
    open(expense);
    const preview = jest.fn(() => null);
    const tree = render(<AmountSheet info={{}} recent={[]} preview={preview} onRecord={jest.fn()} />);
    expect(preview).toHaveBeenLastCalledWith(null);
    tap(tree, '7');
    expect(preview).toHaveBeenLastCalledWith(700);
  });

  it('нажатие на фон закрывает шторку без записи', () => {
    open(expense);
    const onRecord = jest.fn();
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={onRecord} />);
    tap(tree, 'Закрыть без записи');
    expect(useEntryStore.getState().session).toBeNull();
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('комментарий: по нажатию появляется поле ввода, текст попадает в хранилище', () => {
    open(expense);
    const tree = render(<AmountSheet info={{}} recent={[]} onRecord={jest.fn()} />);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    tap(tree, 'Добавить комментарий');
    const input = tree.root.findByType(TextInput);
    act(() => input.props.onChangeText('кофе'));
    expect(useEntryStore.getState().note).toBe('кофе');
  });
});
```

```tsx
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import { UNDO_MS, useUndoStore } from '../model/undoStore';
import { pressable, render, tap } from './testUtils';
import { UndoSnackbar } from './UndoSnackbar';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => useUndoStore.getState().dismiss());
  jest.useRealTimers();
});

describe('UndoSnackbar', () => {
  it('без записи ничего не рисует', () => {
    const tree = render(<UndoSnackbar onUndo={jest.fn()} />);
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });

  it('после записи показывает «Записано» и «Отменить»', () => {
    const tree = render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', label: '−1 240 ₽ в Продукты' }));
    const all = tree.root.findAllByType(Text).map((n) => String(n.props.children));
    expect(all).toEqual(['Записано', 'Отменить']);
    expect(() => pressable(tree, 'Отменить запись')).not.toThrow();
  });

  it('«Отменить» откатывает запись по id и закрывает панель', () => {
    const onUndo = jest.fn();
    const tree = render(<UndoSnackbar onUndo={onUndo} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', label: 'x' }));
    tap(tree, 'Отменить запись');
    expect(onUndo).toHaveBeenCalledWith('tx1');
    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('через 5 секунд панель исчезает сама, отмена уже недоступна', () => {
    render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'tx1', label: 'x' }));
    act(() => jest.advanceTimersByTime(UNDO_MS - 1));
    expect(useUndoStore.getState().entry).not.toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('новая запись перезапускает отсчёт', () => {
    render(<UndoSnackbar onUndo={jest.fn()} />);
    act(() => useUndoStore.getState().show({ id: 'a', label: 'x' }));
    act(() => jest.advanceTimersByTime(4000));
    act(() => useUndoStore.getState().show({ id: 'b', label: 'y' }));
    act(() => jest.advanceTimersByTime(4000));
    expect(useUndoStore.getState().entry?.id).toBe('b');
    act(() => jest.advanceTimersByTime(1000));
    expect(useUndoStore.getState().entry).toBeNull();
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/features/amount-entry/ui`
Expected: FAIL — `Cannot find module './Keypad'`, `'./AmountSheet'`, `'./UndoSnackbar'`.

- [ ] **Step 3: Реализация**

`src/features/amount-entry/ui/Keypad.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';

import type { AmountKey } from '@/shared/lib/amount-input';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

const MINUS = '−';

const ROWS: readonly (readonly AmountKey[])[] = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', MINUS],
  [',', '0', 'back', '+'],
];

const OPERATORS: readonly AmountKey[] = ['÷', '×', MINUS, '+'];

const SPOKEN: Readonly<Partial<Record<AmountKey, string>>> = {
  '÷': 'Разделить',
  '×': 'Умножить',
  [MINUS]: 'Минус',
  '+': 'Плюс',
  ',': 'Запятая',
  back: 'Стереть',
};

/** Своя клавиатура шторки суммы: цифры, запятая, действия, стереть (долгое нажатие — очистить). Ключи 54 dp, радиус 16. */
export function Keypad({ onPress }: { onPress: (key: AmountKey) => void }) {
  const t = useTokens();
  return (
    <View style={styles.grid}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => {
            const operator = OPERATORS.includes(key);
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={SPOKEN[key] ?? key}
                onPress={() => onPress(key)}
                onLongPress={key === 'back' ? () => onPress('clear') : undefined}
                delayLongPress={350}
                style={({ pressed }) => [
                  styles.key,
                  { backgroundColor: operator ? t.tonal : t.key },
                  pressed && styles.pressed,
                ]}
              >
                {key === 'back' ? (
                  <AppIcon name="delete" size={24} color={t.ink} />
                ) : (
                  <AppText variant="titleApp" color={operator ? t.onTonal : t.ink}>
                    {key}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  key: { flex: 1, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
```

`src/features/amount-entry/ui/AmountSheet.tsx`:

```tsx
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeAmount, expressionFromKopecks, isRecordable } from '@/shared/lib/amount-input';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { fontFamily } from '@/shared/theme/fonts';
import { useTokens } from '@/shared/theme/useTokens';
import { AppIcon } from '@/shared/ui/AppIcon';
import { AppText } from '@/shared/ui/AppText';

import { useEntryStore } from '../model/entryStore';
import { useKeyboardInset } from '../model/useKeyboardInset';
import {
  actionLabel,
  afterLine,
  contextLabel,
  type EntryDraft,
  type EntryInfo,
  type EntrySession,
} from '../model/session';
import { Keypad } from './Keypad';

export interface AmountSheetProps {
  /** Цифры для строки «Останется» (обзор бюджета и балансы счетов со страницы). */
  info: EntryInfo;
  /** Самые частые суммы по категории за 30 дней: чипы быстрого выбора. */
  recent: readonly Kopecks[];
  /** Плитка категории над шторкой («поднята»), по введённой сумме показывает приращение. */
  preview?: (amount: Kopecks | null) => ReactNode;
  /** Нажата кнопка «Записать»: страница пишет операцию в базу. */
  onRecord: (draft: EntryDraft) => void;
}

/**
 * Шторка ввода суммы (C · Быстрый ввод): контекст и день, выражение и крупная сумма, «Останется», недавние суммы,
 * комментарий, своя клавиатура, кнопка «Записать». Открывается и закрывается через useEntryStore.
 */
export function AmountSheet(props: AmountSheetProps) {
  const session = useEntryStore((state) => state.session);
  const close = useEntryStore((state) => state.close);
  // Modal рисуется поверх всего, включая нижнюю навигацию, и сам обрабатывает кнопку «Назад» (onRequestClose)
  return session ? (
    <Modal transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <SheetBody session={session} {...props} />
    </Modal>
  ) : null;
}

function SheetBody({ session, info, recent, preview, onRecord }: AmountSheetProps & { session: EntrySession }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const expression = useEntryStore((state) => state.expression);
  const dayOffset = useEntryStore((state) => state.dayOffset);
  const note = useEntryStore((state) => state.note);
  const { press, setExpression, setDayOffset, setNote, close } = useEntryStore.getState();
  const [noteOpen, setNoteOpen] = useState(note.length > 0);
  const [noteFocused, setNoteFocused] = useState(false);

  const view = describeAmount(expression);
  const amount = view.value !== null && view.value > 0 ? view.value : null;
  const recordable = isRecordable(view);
  const after = afterLine(session, info, amount);

  return (
    <View style={styles.root} accessibilityViewIsModal>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Закрыть без записи"
        onPress={close}
        style={styles.scrim}
      />
      {preview && !noteFocused && (
        <View pointerEvents="none" style={styles.preview}>
          {preview(amount)}
        </View>
      )}
      <Animated.View
        entering={SlideInDown.duration(220).reduceMotion(ReduceMotion.System)}
        style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: 16 + Math.max(insets.bottom, keyboard) }]}
      >
        <View style={styles.contextRow}>
          <AppText variant="label" numberOfLines={1} style={styles.context}>
            {contextLabel(session)}
          </AppText>
          <DayChip label="Сегодня" selected={dayOffset === 0} onPress={() => setDayOffset(0)} />
          <DayChip label="Вчера" selected={dayOffset === -1} onPress={() => setDayOffset(-1)} />
        </View>

        <AppText variant="caption" color={t.inkSecondary} numberOfLines={1} style={styles.expression}>
          {view.expression ?? ' '}
        </AppText>
        <AppText
          variant="amountInput"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          accessibilityLabel={`Сумма ${view.display} рублей`}
        >
          {view.display}
          {' '}₽
        </AppText>
        <AppText variant="caption" color={t.inkSecondary} style={styles.after}>
          {after ?? ' '}
        </AppText>

        {recent.length > 0 && !noteFocused && (
          <View style={styles.chips}>
            {recent.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={`Подставить ${formatMoney(value, { kopecks: 'auto' })}`}
                onPress={() => setExpression(expressionFromKopecks(value))}
                style={[styles.chip, { backgroundColor: t.tonal }]}
              >
                <AppText variant="label" color={t.onTonal}>
                  {formatMoney(value, { kopecks: 'auto' })}
                </AppText>
              </Pressable>
            ))}
          </View>
        )}

        {noteOpen ? (
          <TextInput
            accessibilityLabel="Комментарий"
            placeholder="Комментарий"
            placeholderTextColor={t.inkSecondary}
            value={note}
            onChangeText={setNote}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            maxLength={200}
            returnKeyType="done"
            style={[styles.noteInput, { backgroundColor: t.key, color: t.ink, fontFamily: fontFamily[400] }]}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Добавить комментарий"
            onPress={() => setNoteOpen(true)}
            style={[styles.noteButton, { backgroundColor: t.key }]}
          >
            <AppIcon name="message-square" size={18} color={t.inkSecondary} />
            <AppText variant="label" color={t.inkSecondary}>
              Комментарий
            </AppText>
          </Pressable>
        )}

        {!noteFocused && <Keypad onPress={press} />}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel(session, amount)}
          accessibilityState={{ disabled: !recordable }}
          disabled={!recordable}
          onPress={() => {
            if (amount !== null) onRecord({ session, amount, dayOffset, note });
          }}
          style={[styles.action, { backgroundColor: recordable ? t.accent : t.divider }]}
        >
          <AppText variant="titleApp" color={recordable ? t.onAccent : t.inkSecondary}>
            {actionLabel(session, amount)}
          </AppText>
        </Pressable>
      </Animated.View>
    </View>
  );
}

function DayChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.dayChip, { backgroundColor: selected ? t.tonal : 'transparent' }]}
    >
      <AppText variant="label" color={selected ? t.onTonal : t.inkSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  preview: { paddingHorizontal: 12, paddingBottom: 8 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 },
  context: { flex: 1 },
  dayChip: { minHeight: 48, paddingHorizontal: 12, borderRadius: 24, justifyContent: 'center' },
  expression: { minHeight: 16 },
  after: { minHeight: 16 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, justifyContent: 'center' },
  noteButton: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteInput: { minHeight: 48, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  action: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
```

`src/features/amount-entry/ui/UndoSnackbar.tsx`:

```tsx
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { UNDO_MS, useUndoStore } from '../model/undoStore';

/**
 * Snackbar «Записано · Отменить» на 5 секунд (DESIGN.md). Лежит над нижней навигацией; onUndo получает id записи
 * и откатывает её (мягкое удаление), саму панель закрывает компонент.
 */
export function UndoSnackbar({ onUndo }: { onUndo: (id: string) => void }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const entry = useUndoStore((state) => state.entry);
  const token = useUndoStore((state) => state.token);

  useEffect(() => {
    if (!entry) return;
    const timer = setTimeout(() => useUndoStore.getState().dismiss(), UNDO_MS);
    return () => clearTimeout(timer);
  }, [entry, token]);

  if (!entry) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: layout.nav + insets.bottom + 12 }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bar, { backgroundColor: t.ink }]} accessible accessibilityLabel={`Записано: ${entry.label}`}>
        <AppText variant="label" color={t.ground} style={styles.text}>
          Записано
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Отменить запись"
          onPress={() => {
            void Haptics.selectionAsync();
            useUndoStore.getState().dismiss();
            onUndo(entry.id);
          }}
          style={styles.action}
        >
          <AppText variant="label" color={t.fill}>
            Отменить
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12 },
  bar: {
    minHeight: 56,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
  },
  text: { flex: 1 },
  action: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
});
```

`src/features/amount-entry/index.ts`:

```ts
export { AmountSheet, type AmountSheetProps } from './ui/AmountSheet';
export { UndoSnackbar } from './ui/UndoSnackbar';
export { useEntryStore } from './model/entryStore';
export { useUndoStore } from './model/undoStore';
export {
  actionLabel,
  buildTransaction,
  contextLabel,
  type DayOffset,
  type EntryDraft,
  type EntryInfo,
  type EntrySession,
  type Party,
} from './model/session';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/features/amount-entry`
Expected: PASS без предупреждений (`act`) — `Keypad` 4, `AmountSheet` 11, `UndoSnackbar` 5 тестов (плюс 21 тест модели).

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/features/amount-entry
git commit -m "feat: шторка ввода суммы — клавиатура, чипы, комментарий, кнопка записи и snackbar отмены"
```

---

### Task 5: Плитка нажимается и «поднимается» (превью)

**Files:**
- Modify: `src/features/coin-drag/model/useDropTarget.ts`, `src/widgets/budget-mosaic/ui/Tile.tsx`, `src/widgets/budget-mosaic/ui/Tile.test.tsx`, `src/widgets/budget-mosaic/ui/Mosaic.tsx`, `src/widgets/budget-mosaic/ui/Mosaic.test.tsx`, `src/widgets/budget-mosaic/index.ts`
- Create: `src/widgets/budget-mosaic/model/previewStrip.ts`, `previewStrip.test.ts`, `src/widgets/budget-mosaic/ui/TilePreview.tsx`, `TilePreview.test.tsx`

**Interfaces (Consumes):** `BudgetRow` из `@/entities/budget`.

**Interfaces (Produces):**

```ts
// useDropTarget(info, clipRef?, enabled = true): при enabled = false не регистрируется и всегда 'idle'
// Tile: новые необязательные пропсы onPress?: (row: BudgetRow) => void; raised?: boolean (плитка-превью)
// Mosaic: новый необязательный проп onTilePress?: (row: BudgetRow) => void
// @/widgets/budget-mosaic
export function TilePreview(props: { before: BudgetRow; after: BudgetRow; carryFrom: string }): ReactElement;
// model/previewStrip.ts
export function previewStrip(before: BudgetRow, after: BudgetRow): { was: number; added: number } | null;
```

- [ ] **Step 1: Тесты** — заменить целиком `Tile.test.tsx` и `Mosaic.test.tsx`, добавить `previewStrip.test.ts` и `TilePreview.test.tsx`:

```tsx
import { type ReactTestInstance } from 'react-test-renderer';
import { act, create } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { useDragStore } from '@/features/coin-drag';

import { Tile } from './Tile';

const NB = '\u00A0';

/** Корневой узел плитки: хост-вью (у Pressable есть ещё и композит с теми же пропсами). */
const rootNode = (tree: ReturnType<typeof create>) =>
  tree.root.findAll((node) => typeof node.type === 'string' && node.props.accessible === true)[0]!;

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

  it('название, подпись и перенос подгоняются по ширине, а не обрезаются', () => {
    const fitted = (tileRow: BudgetRow, rect: { x: number; y: number; width: number; height: number }) =>
      render(tileRow, rect)
        .tree.root.findAll((n) => typeof n.type === 'string' && n.props.adjustsFontSizeToFit === true)
        .map((n) => ({ text: String(n.props.children).replace(/,/g, ''), min: n.props.minimumFontScale }));
    const carryRow = row({
      name: 'Развлечения',
      carryIn: 70_000,
      available: 670_000,
      spent: 214_000,
      remaining: 456_000,
    });
    const stacked = fitted(carryRow, { x: 210, y: 285, width: 168, height: 130 });
    expect(stacked.filter((n) => n.min === 0.8).map((n) => n.text)).toEqual(
      expect.arrayContaining(['Развлечения', `2${NB}140 из 18${NB}000`]),
    );
    expect(stacked.some((n) => n.min === 0.8 && n.text.includes('с сентября'))).toBe(true);
    const compact = fitted(row({ name: 'Подписки', state: 'near' }), { x: 210, y: 555, width: 168, height: 49 });
    expect(compact).toContainEqual({ text: 'Подписки', min: 0.8 });
  });

  it('у плитки есть подпись для TalkBack', () => {
    const { tree } = render(row({}));
    const node = rootNode(tree);
    expect(node.props.accessibilityLabel).toBe('Продукты, осталось 6 760 рублей из 18 000, потрачено 62 процента');
  });

  it('размер и положение берутся из раскладки', () => {
    const { tree } = render(row({}), { x: 12, y: 317, width: 194, height: 163 });
    const style = rootNode(tree).props.style;
    expect(JSON.stringify(style)).toContain('"left":12');
    expect(JSON.stringify(style)).toContain('"height":163');
  });

  describe('во время перетаскивания монеты', () => {
    const account = { kind: 'account', id: 'main', name: 'Основная', icon: 'credit-card', color: 'violet' } as const;
    const income = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' } as const;
    const target = { kind: 'category', id: 'c', name: 'Продукты' } as const;
    const root = rootNode;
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

    it('перерасход под монетой: фон меняется, заливки по-прежнему нет', () => {
      const over = row({ limit: 700_000, available: 700_000, spent: 786_000, remaining: -86_000, state: 'over' });
      act(() => useDragStore.getState().begin(account, [target]));
      act(() => useDragStore.getState().setHover('category:c'));
      const { tree } = render(over);
      const rootStyle = flat(tree);
      expect(rootStyle.backgroundColor).toBeDefined();
      // единственный потомок с абсолютным позиционированием и процентной высотой — заливка; её быть не должно
      const fills = tree.root
        .findAllByType(View)
        .filter((node) => typeof StyleSheet.flatten(node.props.style)?.height === 'string');
      expect(fills).toHaveLength(0);
      expect(tree.root.findAllByProps({ pointerEvents: 'none' }).length).toBeGreaterThan(0);
    });

    it('без жеста вид обычный', () => {
      const { tree } = render(row({}));
      expect(flat(tree).opacity).toBeUndefined();
    });
  });

  describe('нажатие и превью', () => {
    const renderTile = (props: Partial<React.ComponentProps<typeof Tile>> = {}) => {
      let tree!: ReturnType<typeof create>;
      act(() => {
        tree = create(
          <Tile
            row={row({})}
            rect={{ x: 12, y: 4, width: 194, height: 309 }}
            carryFrom="сентября"
            fontScale={1}
            {...props}
          />,
        );
      });
      return tree;
    };

    /** Композит Pressable (внешний узел с подписью): у него onPress и disabled. */
    const pressNode = (tree: ReturnType<typeof create>) =>
      tree.root.findAll((node) => typeof node.type !== 'string' && node.props.accessibilityLabel !== undefined)[0]!;

    it('нажатие отдаёт строку бюджета; плитка становится кнопкой', () => {
      const onPress = jest.fn();
      const tree = renderTile({ onPress });
      expect(rootNode(tree).props.accessibilityRole).toBe('button');
      act(() => {
        pressNode(tree).props.onPress();
      });
      expect(onPress).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'c', name: 'Продукты' }));
    });

    it('без onPress плитка не кнопка и не реагирует', () => {
      const tree = renderTile();
      expect(rootNode(tree).props.accessibilityRole).toBeUndefined();
      expect(pressNode(tree).props.disabled).toBe(true);
    });

    it('превью («поднята»): рамка accent 2 dp и не тускнеет, когда настоящая плитка тускнеет', () => {
      act(() => useDragStore.getState().begin({ kind: 'income', id: 'salary', name: 'Зарплата', icon: 'x' }, []));
      const real = renderTile();
      const raised = renderTile({ raised: true });
      expect(StyleSheet.flatten(rootNode(real).props.style).opacity).toBe(0.55);
      expect(StyleSheet.flatten(rootNode(raised).props.style).opacity).toBeUndefined();
      const frame = raised.root.findAll(
        (node) => node.props.pointerEvents === 'none' && StyleSheet.flatten(node.props.style)?.borderWidth === 2,
      );
      expect(frame.length).toBeGreaterThan(0);
      act(() => {
        useDragStore.setState({ phase: 'idle', source: null, hoverKey: null, candidates: {}, dropped: null });
      });
    });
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
function render(rows: BudgetRow[], size = { width: 390, height: 608 }, onTilePress?: (row: BudgetRow) => void) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Mosaic rows={rows} carryFrom="сентября" onTilePress={onTilePress} />);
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

  it('нулевая область (0×0) не даёт плиток', () => {
    expect(render([row(1)], { width: 0, height: 0 }).root.findAllByType(Tile)).toHaveLength(0);
  });

  it('без категорий ничего не рисует и не падает', () => {
    expect(render([]).root.findAllByType(Tile)).toHaveLength(0);
  });

  it('нажатие на плитку передаётся наружу вместе со строкой бюджета', () => {
    const onTilePress = jest.fn();
    const rows = [row(1), row(2)];
    const tree = render(rows, undefined, onTilePress);
    const tile = tree.root.findAllByType(Tile)[0]!;
    act(() => tile.props.onPress(rows[0]));
    expect(onTilePress).toHaveBeenCalledWith(rows[0]);
  });
});
```

```ts
import type { BudgetRow } from '@/entities/budget';

import { previewStrip } from './previewStrip';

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

describe('previewStrip', () => {
  it('было 62%, прибавка 7%', () => {
    const before = row({});
    const after = row({ spent: 1_248_000 });
    const strip = previewStrip(before, after)!;
    expect(strip.was).toBeCloseTo(62.44, 1);
    expect(strip.added).toBeCloseTo(6.89, 1);
  });

  it('прибавка упирается в 100%: «было + прибавка» не больше 100', () => {
    const strip = previewStrip(row({}), row({ spent: 5_000_000 }))!;
    expect(strip.was + strip.added).toBeCloseTo(100, 5);
  });

  it('уже перерасход: было 100%, прибавки нет', () => {
    const before = row({ spent: 2_000_000, remaining: -200_000, state: 'over' });
    expect(previewStrip(before, row({ spent: 2_100_000 }))).toEqual({ was: 100, added: 0 });
  });

  it('без лимита или с нулевым доступным — полоски нет', () => {
    expect(previewStrip(row({ hasLimit: false }), row({ hasLimit: false }))).toBeNull();
    expect(previewStrip(row({ available: 0 }), row({ available: 0, spent: 5 }))).toBeNull();
  });

  it('пока ничего не введено, прибавка нулевая', () => {
    expect(previewStrip(row({}), row({}))!.added).toBe(0);
  });
});
```

```tsx
import { act, create } from 'react-test-renderer';
import { View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';

import { Tile } from './Tile';
import { TilePreview } from './TilePreview';

const row = (patch: Partial<BudgetRow> = {}): BudgetRow => ({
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

function render(before: BudgetRow, after: BudgetRow) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TilePreview before={before} after={after} carryFrom="сентября" />);
  });
  return tree;
}

const measure = (tree: ReturnType<typeof create>, width: number) =>
  act(() => {
    tree.root.findAllByType(View)[0]!.props.onLayout({ nativeEvent: { layout: { width, height: 128 } } });
  });

describe('TilePreview', () => {
  it('до измерения ширины плитки нет, после — «поднятая» плитка с введённой суммой', () => {
    const tree = render(row(), row({ spent: 1_248_000, remaining: 552_000 }));
    expect(tree.root.findAllByType(Tile)).toHaveLength(0);
    measure(tree, 366);
    const tile = tree.root.findByType(Tile);
    expect(tile.props.raised).toBe(true);
    expect(tile.props.row.remaining).toBe(552_000);
    expect(tile.props.rect).toEqual({ x: 0, y: 0, width: 366, height: 120 });
  });

  it('полоска «было / прибавка» есть у категории с лимитом и пропадает без лимита', () => {
    const withLimit = render(row(), row({ spent: 1_248_000 }));
    // плитка-превью + трек полоски: трек — вид высотой 8
    const strips = (tree: ReturnType<typeof create>) =>
      tree.root.findAll(
        (n) =>
          typeof n.type === 'string' && JSON.stringify(n.props.style ?? '').includes('"height":8,"borderRadius":4'),
      );
    expect(strips(withLimit).length).toBeGreaterThan(0);
    const noLimit = render(row({ hasLimit: false }), row({ hasLimit: false }));
    expect(strips(noLimit)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Запустить — должны упасть**

Run: `npx jest src/widgets/budget-mosaic`
Expected: FAIL — `Cannot find module './previewStrip'`, `'./TilePreview'`; `Tile` не принимает `onPress`/`raised`.

- [ ] **Step 3: Реализация**

`src/features/coin-drag/model/useDropTarget.ts` заменить целиком:

```ts
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import type { View } from 'react-native';

import { useDragStore } from './dragStore';
import { registerTarget } from './registry';
import type { DropTargetInfo } from './types';
import { targetVisual, type TargetVisual } from './visuals';

/**
 * Плитка-цель: регистрирует вид для броска и отдаёт его вид по состоянию жеста. `ref` — на корневой View плитки;
 * `clipRef` — вид-область (viewport прокрутки), обрезающий плитку: за его пределами плитка не принимает бросок.
 * `enabled = false` — плитка-двойник (превью в шторке): не регистрируется и всегда в обычном виде.
 */
export function useDropTarget(
  info: DropTargetInfo,
  clipRef?: RefObject<View | null>,
  enabled = true,
): { ref: RefObject<View | null>; visual: TargetVisual } {
  const ref = useRef<View>(null);
  const { kind, id, name } = info;
  const stable = useMemo<DropTargetInfo>(() => ({ kind, id, name }), [kind, id, name]);
  useEffect(() => (enabled ? registerTarget(stable, ref, clipRef) : undefined), [stable, clipRef, enabled]);
  const visual = useDragStore((state) => (enabled ? targetVisual(state, stable) : 'idle'));
  return { ref, visual };
}
```

`src/widgets/budget-mosaic/ui/Tile.tsx` заменить целиком:

```tsx
import type { RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
  clipRef,
  onPress,
  raised = false,
}: {
  row: BudgetRow;
  rect: TileRect;
  carryFrom: string;
  /** Масштаб системного шрифта: от него зависит, сколько строк поместится в плитку. */
  fontScale: number;
  /** Видимая область, в которой плитка принимает бросок (viewport прокрутки); без неё — вся плитка. */
  clipRef?: RefObject<View | null>;
  /** Нажатие на плитку (записать расход без перетаскивания). */
  onPress?: (row: BudgetRow) => void;
  /** Плитка-превью над шторкой суммы: рамка accent 2 dp, не принимает бросок монеты. */
  raised?: boolean;
}) {
  const t = useTokens();
  const { ref, visual } = useDropTarget({ kind: 'category', id: row.categoryId, name: row.name }, clipRef, !raised);
  const plan = planTileText({ width: rect.width, height: rect.height, fontScale, hasCarry: row.carryIn !== 0 });

  const base =
    row.state === 'over'
      ? { background: t.over.tile, fill: null, ink: t.over.text, secondary: t.over.text, carry: t.over.text }
      : row.state === 'near'
        ? { background: t.near.tile, fill: t.near.fill, ink: t.near.text, secondary: t.near.text, carry: t.near.text }
        : { background: t.tile, fill: t.fill, ink: t.ink, secondary: t.inkSecondary, carry: t.carry };
  // Плитка под монетой: фон из токена drop-target (заливка остаётся своей: у перерасхода её нет), поверх — рамка 3 dp
  const palette = visual === 'hover' ? { ...base, background: t.dropTarget.tile } : base;

  const fillPercent =
    palette.fill && row.hasLimit && row.available > 0 ? Math.min(100, (row.spent / row.available) * 100) : 0;
  const amount = rub(row.hasLimit ? row.remaining : row.spent);
  const caption = row.hasLimit ? `${plain(row.spent)} из ${plain(row.limit)}` : 'без лимита';

  return (
    <Pressable
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={tileLabel(row)}
      disabled={!onPress}
      onPress={onPress ? () => onPress(row) : undefined}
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
            <AppText
              variant="tileName"
              color={palette.ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={styles.shrink}
            >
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
            <AppText
              variant="tileName"
              color={palette.ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={styles.shrink}
            >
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
            <AppText
              variant="caption"
              color={palette.secondary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {caption}
            </AppText>
          )}
          {plan.showCarry && (
            <View style={styles.carryRow}>
              <AppIcon name="arrow-down-right" size={12} color={palette.carry} strokeWidth={2} />
              <AppText
                variant="caption"
                weight={600}
                color={palette.carry}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {formatMoney(row.carryIn, { sign: 'always', kopecks: 'never', currency: false })} с {carryFrom}
              </AppText>
            </View>
          )}
        </View>
      )}
      {visual === 'hover' && (
        <View pointerEvents="none" style={[styles.dropBorder, { borderColor: t.dropTarget.border }]} />
      )}
      {raised && <View pointerEvents="none" style={[styles.dropBorder, { borderColor: t.accent, borderWidth: 2 }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', borderRadius: radii.tile, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dimmed: { opacity: 0.55 },
  dropBorder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 3, borderRadius: radii.tile },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  shrinkBox: { flexShrink: 1, minWidth: 0 },
  carryRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowMode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
});
```

`src/widgets/budget-mosaic/ui/Mosaic.tsx` заменить целиком:

```tsx
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { layoutMosaic } from '@/shared/lib/mosaic';
import { layout } from '@/shared/theme/tokens';

import { tileWeight } from '../model/weights';
import { Tile } from './Tile';

/** Мозаика бюджета месяца: плитки по категориям; раскладку считает layoutMosaic, область измеряется onLayout. */
export function Mosaic({
  rows,
  carryFrom,
  onTilePress,
}: {
  rows: BudgetRow[];
  carryFrom: string;
  /** Нажатие на плитку категории. */
  onTilePress?: (row: BudgetRow) => void;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { fontScale } = useWindowDimensions();
  // видимая область мозаики: плитки, прокрученные за её край, не принимают бросок монеты
  const viewportRef = useRef<View>(null);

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
    return row ? (
      <Tile
        key={rect.id}
        row={row}
        rect={rect}
        carryFrom={carryFrom}
        fontScale={fontScale}
        clipRef={viewportRef}
        onPress={onTilePress}
      />
    ) : null;
  });

  return (
    <View
      ref={viewportRef}
      collapsable={false}
      style={styles.root}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width <= 0 || height <= 0) return;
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

`src/widgets/budget-mosaic/model/previewStrip.ts`:

```ts
import type { BudgetRow } from '@/entities/budget';

export interface PreviewStrip {
  /** Доля уже потраченного до записи, 0–100. */
  was: number;
  /** Доля, которую добавит вводимая сумма, 0–100 (вместе с was не больше 100). */
  added: number;
}

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** Полоска «было / прибавка» под плиткой-превью. null — у категории нет лимита (доли считать не от чего). */
export function previewStrip(before: BudgetRow, after: BudgetRow): PreviewStrip | null {
  if (!before.hasLimit || before.available <= 0) return null;
  const was = clamp((before.spent / before.available) * 100);
  const next = clamp((after.spent / before.available) * 100);
  return { was, added: Math.max(0, next - was) };
}
```

`src/widgets/budget-mosaic/ui/TilePreview.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { useTokens } from '@/shared/theme/useTokens';

import { previewStrip } from '../model/previewStrip';
import { Tile } from './Tile';

const HEIGHT = 120;

/**
 * Плитка категории над шторкой суммы («поднята»): показывает остаток после записи, под ней полоска 8 dp «было / прибавка»
 * (DESIGN.md). `before` — строка бюджета до записи, `after` — с вводимой суммой (entities/budget projectExpense).
 */
export function TilePreview({ before, after, carryFrom }: { before: BudgetRow; after: BudgetRow; carryFrom: string }) {
  const t = useTokens();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const strip = previewStrip(before, after);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.tileBox}>
        {width > 0 && (
          <Tile
            row={after}
            rect={{ x: 0, y: 0, width, height: HEIGHT }}
            carryFrom={carryFrom}
            fontScale={fontScale}
            raised
          />
        )}
      </View>
      {strip && (
        <View style={[styles.track, { backgroundColor: t.divider }]}>
          <View style={[styles.was, { width: `${strip.was}%`, backgroundColor: t.fill }]} />
          <View style={[styles.added, { width: `${strip.added}%`, backgroundColor: t.accent }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tileBox: { height: HEIGHT },
  track: { height: 8, borderRadius: 4, marginTop: 6, flexDirection: 'row', overflow: 'hidden' },
  was: { height: 8 },
  added: { height: 8 },
});
```

`src/widgets/budget-mosaic/index.ts`:

```ts
export { Mosaic } from './ui/Mosaic';
export { TilePreview } from './ui/TilePreview';
export { tileLabel } from './model/tileLabel';
```

- [ ] **Step 4: Запустить — должны пройти**

Run: `npx jest src/widgets src/features/coin-drag`
Expected: PASS без предупреждений — `Tile` 16, `Mosaic` 6, `previewStrip` 5, `TilePreview` 2 теста; остальные наборы без изменений.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint && npm test
git add src/features/coin-drag src/widgets/budget-mosaic
git commit -m "feat: плитка нажимается и поднимается превью над шторкой, полоска «было / прибавка»"
```

---

### Task 6: Страница склеивает поток; snackbar в корневом layout

**Files:**
- Create: `src/pages/budget/model/entrySession.ts`, `entrySession.test.ts`, `useEntryFlow.ts`
- Modify: `src/pages/budget/ui/BudgetPage.tsx`, `src/app/_layout.tsx`, `docs/DESIGN.md`, `docs/PLAN.md`
- Delete: `src/pages/budget/model/dropNotice.ts`, `dropNotice.test.ts`

**Interfaces (Consumes):** всё из задач 1–5; `db` из `@/shared/db/client`; `addTransaction`, `getRecentAmounts`, `getLastAccountForCategory`, `softDeleteTransaction`; `NEAR_THRESHOLD`.

**Interfaces (Produces):** `BudgetPage` из `@/pages/budget` (маршрут `src/app/(tabs)/index.tsx` не меняется).

- [ ] **Step 1: Тест** — `src/pages/budget/model/entrySession.test.ts`:

```ts
import type { BudgetOverview, BudgetRow } from '@/entities/budget';
import type { DropResult } from '@/features/coin-drag';

import { entryInfo, pickDefaultAccount, sessionForTile, sessionFromDrop } from './entrySession';

const account = (id: string, name: string) =>
  ({ kind: 'account', id, name, icon: 'credit-card', color: 'violet' }) as const;
const salary = { kind: 'income', id: 'salary', name: 'Зарплата', icon: 'arrow-down-to-line' } as const;

describe('sessionFromDrop', () => {
  it('счёт → категория: расход', () => {
    const drop: DropResult = {
      source: account('main', 'Основная'),
      target: { kind: 'category', id: 'food', name: 'Продукты' },
    };
    expect(sessionFromDrop(drop)).toEqual({
      type: 'expense',
      account: { id: 'main', name: 'Основная' },
      category: { id: 'food', name: 'Продукты' },
    });
  });

  it('доход → счёт: доход', () => {
    const drop: DropResult = { source: salary, target: { kind: 'account', id: 'main', name: 'Основная' } };
    expect(sessionFromDrop(drop)).toEqual({
      type: 'income',
      category: { id: 'salary', name: 'Зарплата' },
      account: { id: 'main', name: 'Основная' },
    });
  });

  it('счёт → счёт: перевод', () => {
    const drop: DropResult = {
      source: account('main', 'Основная'),
      target: { kind: 'account', id: 'savings', name: 'Накопления' },
    };
    expect(sessionFromDrop(drop)).toEqual({
      type: 'transfer',
      from: { id: 'main', name: 'Основная' },
      to: { id: 'savings', name: 'Накопления' },
    });
  });

  it('недопустимая пара (доход → категория) — null', () => {
    const drop: DropResult = { source: salary, target: { kind: 'category', id: 'food', name: 'Продукты' } };
    expect(sessionFromDrop(drop)).toBeNull();
  });
});

describe('sessionForTile', () => {
  it('тап по плитке: расход с выбранного счёта на категорию плитки', () => {
    expect(sessionForTile({ categoryId: 'food', name: 'Продукты' }, { id: 'main', name: 'Основная' })).toEqual({
      type: 'expense',
      account: { id: 'main', name: 'Основная' },
      category: { id: 'food', name: 'Продукты' },
    });
  });
});

describe('pickDefaultAccount', () => {
  const accounts = [
    { id: 'main', name: 'Основная' },
    { id: 'savings', name: 'Накопления' },
  ];

  it('последний счёт категории, если он ещё существует', () => {
    expect(pickDefaultAccount(accounts, 'savings')?.id).toBe('savings');
  });

  it('иначе первый по порядку: нет истории или счёт архивирован', () => {
    expect(pickDefaultAccount(accounts, null)?.id).toBe('main');
    expect(pickDefaultAccount(accounts, 'удалён')?.id).toBe('main');
  });

  it('нет ни одного счёта — null', () => {
    expect(pickDefaultAccount([], null)).toBeNull();
  });
});

describe('entryInfo', () => {
  const row = (categoryId: string, remaining: number) => ({ categoryId, remaining }) as BudgetRow;
  const overview = { rows: [row('food', 676000), row('cafe', -86000)] } as BudgetOverview;
  const accounts = [
    { id: 'main', name: 'Основная', balance: 4821500 },
    { id: 'savings', name: 'Накопления', balance: 1264000 },
  ];

  it('расход: остаток категории и баланс счёта-источника', () => {
    const session = {
      type: 'expense',
      account: { id: 'main', name: 'Основная' },
      category: { id: 'cafe', name: 'Кафе' },
    } as const;
    expect(entryInfo(session, overview, accounts)).toEqual({ categoryRemaining: -86000, sourceBalance: 4821500 });
  });

  it('доход: баланс счёта-получателя', () => {
    const session = {
      type: 'income',
      category: { id: 'salary', name: 'Зарплата' },
      account: { id: 'savings', name: 'Накопления' },
    } as const;
    expect(entryInfo(session, overview, accounts)).toEqual({ targetBalance: 1264000 });
  });

  it('перевод: оба баланса', () => {
    const session = {
      type: 'transfer',
      from: { id: 'main', name: 'Основная' },
      to: { id: 'savings', name: 'Накопления' },
    } as const;
    expect(entryInfo(session, overview, accounts)).toEqual({ sourceBalance: 4821500, targetBalance: 1264000 });
  });

  it('неизвестные категория или счёт — поля пустые, строка под суммой не покажется', () => {
    const session = { type: 'expense', account: { id: 'x', name: 'X' }, category: { id: 'y', name: 'Y' } } as const;
    expect(entryInfo(session, overview, accounts)).toEqual({ categoryRemaining: undefined, sourceBalance: undefined });
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/pages/budget/model/entrySession.test.ts`
Expected: FAIL — `Cannot find module './entrySession'`.

- [ ] **Step 3: Реализация**

`src/pages/budget/model/entrySession.ts`:

```ts
import type { BudgetOverview, BudgetRow } from '@/entities/budget';
import type { EntryInfo, EntrySession, Party } from '@/features/amount-entry';
import type { DropResult } from '@/features/coin-drag';
import type { Kopecks } from '@/shared/lib/money';

/** Счёт с текущим балансом — для строки «Останется на счёте». */
export interface EntryAccount extends Party {
  balance: Kopecks;
}

/** Бросок монеты на цель → что записывать. null — пара не допускается правилами (сюда в норме не попадаем). */
export function sessionFromDrop({ source, target }: DropResult): EntrySession | null {
  const from: Party = { id: source.id, name: source.name };
  const to: Party = { id: target.id, name: target.name };
  if (source.kind === 'account' && target.kind === 'category') return { type: 'expense', account: from, category: to };
  if (source.kind === 'income' && target.kind === 'account') return { type: 'income', category: from, account: to };
  if (source.kind === 'account' && target.kind === 'account') return { type: 'transfer', from, to };
  return null;
}

/** Тап по плитке категории: расход с выбранного счёта. */
export function sessionForTile(row: Pick<BudgetRow, 'categoryId' | 'name'>, account: Party): EntrySession {
  return { type: 'expense', account, category: { id: row.categoryId, name: row.name } };
}

/** Счёт по умолчанию для тапа по плитке: последний, которым пользовались для категории; иначе первый по порядку. */
export function pickDefaultAccount(accounts: readonly Party[], lastAccountId: string | null): Party | null {
  return accounts.find((account) => account.id === lastAccountId) ?? accounts[0] ?? null;
}

/** Цифры для строки под суммой: остаток категории и балансы счетов до записи. */
export function entryInfo(
  session: EntrySession,
  overview: BudgetOverview,
  accounts: readonly EntryAccount[],
): EntryInfo {
  const balance = (id: string) => accounts.find((account) => account.id === id)?.balance;
  switch (session.type) {
    case 'expense':
      return {
        categoryRemaining: overview.rows.find((row) => row.categoryId === session.category.id)?.remaining,
        sourceBalance: balance(session.account.id),
      };
    case 'income':
      return { targetBalance: balance(session.account.id) };
    case 'transfer':
      return { sourceBalance: balance(session.from.id), targetBalance: balance(session.to.id) };
  }
}
```

`src/pages/budget/model/useEntryFlow.ts` (юнит-теста нет: ходит в базу через `@/shared/db/client`; работа проверяется на телефоне):

```ts
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { BudgetRow } from '@/entities/budget';
import { addTransaction, getLastAccountForCategory, getRecentAmounts } from '@/entities/transaction';
import {
  buildTransaction,
  contextLabel,
  type EntryDraft,
  type EntryInfo,
  useEntryStore,
  useUndoStore,
} from '@/features/amount-entry';
import { useDragStore } from '@/features/coin-drag';
import { db } from '@/shared/db/client';
import { formatMoney, type Kopecks } from '@/shared/lib/money';
import { toDateKey } from '@/shared/lib/period';

import { entryInfo, pickDefaultAccount, sessionForTile, sessionFromDrop } from './entrySession';
import type { BudgetPageData } from './useBudgetPage';

const NO_AMOUNTS: Kopecks[] = [];

export interface EntryFlow {
  /** Нажатие на плитку: открыть шторку расхода со счётом по умолчанию. */
  openForTile: (row: BudgetRow) => void;
  info: EntryInfo;
  /** Самые частые суммы по категории за 30 дней. */
  recent: Kopecks[];
  /** Строка бюджета категории открытого расхода (для плитки-превью); undefined — доход, перевод или шторка закрыта. */
  previewRow: BudgetRow | undefined;
  record: (draft: EntryDraft) => Promise<void>;
}

/**
 * Весь поток ввода суммы на главном экране: бросок монеты или тап по плитке открывает шторку, шторка берёт цифры и
 * недавние суммы, «Записать» пишет операцию, snackbar предлагает отмену.
 */
export function useEntryFlow(data: BudgetPageData | null): EntryFlow {
  const session = useEntryStore((state) => state.session);
  const dropped = useDragStore((state) => state.dropped);
  const recording = useRef(false);
  const accounts = data?.accounts;
  const overview = data?.overview;

  // Бросок монеты на цель
  useEffect(() => {
    if (!dropped) return;
    useDragStore.getState().clearDrop();
    const next = sessionFromDrop(dropped);
    if (next) useEntryStore.getState().open(next);
  }, [dropped]);

  // Недавние суммы подгружаются при открытии шторки (расход и доход; у перевода категории нет). Результат помнит,
  // для какой категории он загружен: пока грузится другая, чипы не показываются.
  const categoryId = session?.type === 'expense' || session?.type === 'income' ? session.category.id : null;
  const [loaded, setLoaded] = useState<{ categoryId: string; amounts: Kopecks[] } | null>(null);
  useEffect(() => {
    if (!categoryId) return;
    let cancelled = false;
    getRecentAmounts(db, categoryId, toDateKey(new Date())).then(
      (amounts) => !cancelled && setLoaded({ categoryId, amounts }),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [categoryId]);
  const recent = loaded && loaded.categoryId === categoryId ? loaded.amounts : NO_AMOUNTS;

  const openForTile = useCallback(
    (row: BudgetRow) => {
      if (!accounts) return;
      void getLastAccountForCategory(db, row.categoryId)
        .catch(() => null)
        .then((lastAccountId) => {
          const account = pickDefaultAccount(accounts, lastAccountId);
          if (!account) return;
          useEntryStore.getState().open(sessionForTile(row, account));
        });
    },
    [accounts],
  );

  const record = useCallback(async (draft: EntryDraft) => {
    if (recording.current) return;
    recording.current = true;
    try {
      const id = await addTransaction(db, buildTransaction(draft, toDateKey(new Date())));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      useUndoStore.getState().show({ id, label: `${formatMoney(draft.amount)}, ${contextLabel(draft.session)}` });
      useEntryStore.getState().close();
    } catch {
      Alert.alert('Не удалось записать', 'Попробуйте ещё раз.');
    } finally {
      recording.current = false;
    }
  }, []);

  const info = session && overview && accounts ? entryInfo(session, overview, accounts) : {};
  const previewRow =
    session?.type === 'expense' ? overview?.rows.find((row) => row.categoryId === session.category.id) : undefined;

  return { openForTile, info, recent, previewRow, record };
}
```

`src/pages/budget/ui/BudgetPage.tsx` заменить целиком:

```tsx
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { projectExpense } from '@/entities/budget';
import { AmountSheet } from '@/features/amount-entry';
import { BudgetHeader } from '@/widgets/budget-header';
import { Mosaic, TilePreview } from '@/widgets/budget-mosaic';
import { CoinTray } from '@/widgets/coin-tray';
import { monthNameGenitive, periodTitle, shiftPeriod } from '@/shared/lib/period';
import { NEAR_THRESHOLD } from '@/shared/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';

import { budgetSummary } from '../model/budgetSummary';
import { useBudgetPage } from '../model/useBudgetPage';
import { useEntryFlow } from '../model/useEntryFlow';

/** Главный экран (макет C-main): шапка, мозаика категорий, лоток монет, шторка ввода суммы. Нижнюю навигацию рисует layout вкладок. */
export function BudgetPage() {
  const { data, error } = useBudgetPage();
  const flow = useEntryFlow(data);
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);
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
  const carryFrom = monthNameGenitive(shiftPeriod(overview.period, -1));
  const { previewRow } = flow;
  return (
    <Screen>
      <BudgetHeader
        title={periodTitle(overview.period, overview.startDay, today)}
        remaining={overview.totalRemaining}
        summary={summary}
        notificationCount={0}
      />
      <Mosaic rows={overview.rows} carryFrom={carryFrom} onTilePress={flow.openForTile} />
      <CoinTray income={data.income} accounts={data.accounts} />
      <AmountSheet
        info={flow.info}
        recent={flow.recent}
        onRecord={flow.record}
        preview={
          previewRow
            ? (amount) => (
                <TilePreview
                  before={previewRow}
                  after={amount === null ? previewRow : projectExpense(previewRow, amount, NEAR_THRESHOLD)}
                  carryFrom={carryFrom}
                />
              )
            : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ message: { padding: 20 } });
```

`src/app/_layout.tsx` заменить целиком:

```tsx
import '../../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { softDeleteTransaction } from '@/entities/transaction';
import { UndoSnackbar } from '@/features/amount-entry';
import { DragLayer } from '@/features/coin-drag';
import { db } from '@/shared/db/client';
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
          <UndoSnackbar onUndo={(id) => void softDeleteTransaction(db, id)} />
        </DatabaseGate>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
```

Удалить временное уведомление фазы 2b:

```bash
git rm src/pages/budget/model/dropNotice.ts src/pages/budget/model/dropNotice.test.ts
grep -rn "dropNotice\|describeDrop" src && echo "ОСТАЛИСЬ ССЫЛКИ" || echo "ссылок нет"
```

Expected: `ссылок нет`.

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/pages`
Expected: PASS — `entrySession` 12 тестов, `budgetSummary` без изменений.

- [ ] **Step 5: Документы** (git-отслеживаемые, но только локальные)

В `docs/DESIGN.md`, раздел «Перетаскивание», в конце абзаца «Реализация (фаза 2b…)» заменить последнее предложение «Бросок на цель пока показывает временное уведомление, шторку суммы добавит фаза 2c.» на «Бросок на цель открывает шторку ввода суммы (`src/features/amount-entry`).» и после этого абзаца добавить:

```md
Шторка ввода суммы (фаза 2c, `src/features/amount-entry`): `Modal` поверх навигации (не BottomSheet HeroUI: нужен полный контроль над клавиатурой и плиткой-превью), появление `SlideInDown` 220 мс. Модель ввода — `shared/lib/amount-input` (`pressKey`, калькулятор `calc.ts`). Строка под суммой без склонения названий: «Останется: X ₽», «Перерасход: X ₽», «На счёте будет: X ₽», «Останется на счёте: X ₽». Недавние суммы — частые за 30 дней по категории; теги и произвольная дата — фаза 3. Плитка нажимается: открывает расход со счётом по умолчанию (последним для категории).
```

В `docs/PLAN.md`, в абзаце «Фаза 2» после слов «2c — шторка суммы и запись операций» ничего не менять; в разделе 5.1 («Быстрый ввод суммы») к пункту «Остаток после» добавить в конец: « Формулировка без склонения названия категории: «Останется: 5 520 ₽».»

- [ ] **Step 6: Полная проверка**

```bash
npm run typecheck && npm run lint && npm test
npx expo export --platform android --clear --output-dir /tmp/coinkeeper-export-2c
rm -rf /tmp/coinkeeper-export-2c
```

Expected: типы и линтер чистые; все наборы проходят (в проекте-эталоне 477 тестов в 46 наборах); `android bundles (1)`.

- [ ] **Step 7: Коммит**

```bash
git add src/pages src/app/_layout.tsx docs
git commit -m "feat: поток ввода суммы на главном экране — шторка по броску и нажатию, запись и отмена"
```

---

## Приёмка на телефоне (после всех задач, делает контроллер)

Нужны dev-клиент из фазы 0, `npm run adb`, `npm start`, демо-данные («Ещё»). Чек-лист — в спеке, §3.
