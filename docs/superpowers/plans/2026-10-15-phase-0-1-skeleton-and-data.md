# Монеты: фазы 0–1 (каркас, данные и расчёты) — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dev-сборка ставится на Android-телефон. Приложение открывается с 4 вкладками в теме «Мозаика», при первом запуске создаёт SQLite-базу с сидом, а вкладка «Бюджет» показывает временную сводку остатков по категориям. Сводку считают настоящие функции денег, периода и переноса. Демо-данные воспроизводят цифры макета C («Осталось 22 390 ₽»).

**Architecture:** Expo SDK 57 + Expo Router (`src/app`). Структура — Feature-Sliced Design: слои `app → application → pages → widgets → features → entities → shared`, нижние слои не импортируют верхние, срезы одного слоя друг друга не импортируют, циклов нет; границы проверяет ESLint. Данные — SQLite через Drizzle; схема и подключение лежат в `shared/db`. Все запросы — функции, принимающие `db: Db` (общий тип для expo-sqlite и better-sqlite3), поэтому в Jest они проверяются на настоящей SQLite в памяти с теми же миграциями. Деньги, периоды, калькулятор и перенос — чистые функции в `src/shared/lib` с табличными тестами.

**Tech Stack:** Expo 57.0.x, React Native 0.86, React 19.2, TypeScript 6.0 (strict), Expo Router 57 (`expo-router/js-tabs`), HeroUI Native 1.0.10 + Uniwind 1.12 (Tailwind 4.3), expo-sqlite 57 + drizzle-orm 0.45.4 / drizzle-kit 0.31.11, Golos Text, lucide-react-native, Jest 29 + jest-expo 57, better-sqlite3 13 (только тесты), eslint-plugin-import (границы слоёв).

**Spec:** `docs/superpowers/specs/2026-10-15-phase-0-1-design.md`. Это сводка решений из `docs/PLAN.md` (разделы 0–4, 5.1–5.2, 7), `docs/DESIGN.md`, `docs/PRODUCT.md` и макета https://claude.ai/artifact/78w4GnYmarSo9TTppdfLkp (артборды C-main, C-carry).

**Ход выполнения:** задачи 1–12 выполнены и приняты ревью. После задачи 3 пользователь потребовал структуру по FSD — добавлена задача 4 (перенос в слои и проверка границ), остальные сдвинуты на одну. Финальное ревью ветки дало «готово с правками»; после него пользователь потребовал разложить `shared` по подпапкам — задача 13 делает это и закрывает замечания ревью.

**Проверено:** код задач 4–13 прогнан в копии проекта: 228 тестов, `tsc` без ошибок, `expo lint` без замечаний (включая правила границ слоёв), `npx expo export --platform android` собирает бандл. Задача 4 отдельно проверена поверх реального состояния репозитория после задачи 3 (51 тест). Если команда ведёт себя не так, как написано в шаге, сначала сверьте версии пакетов из `package.json`, а не переписывайте код наугад.

## Global Constraints

- Платформа только Android; dev build через `expo-dev-client`, не Expo Go.
- Пакеты ставить только `npx expo install <pkg>` (dev-зависимости — `npx expo install <pkg> --dev`). Drizzle зафиксирован: `drizzle-orm@0.45.4`, `drizzle-kit@0.31.11`.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, `types: ["jest", "node"]` (TS 6 не подключает `@types/*` сам).
- **FSD:** слои `app → application → pages → widgets → features → entities → shared`; импорт только вниз. Срезы одного слоя друг друга не импортируют (в том числе в тестах). Срез снаружи — только через `index.ts`. Циклов нет. `src/app` — только маршруты (тонкие реэкспорты страниц).
- Деньги — только целые копейки (`Kopecks = number`, `Number.isSafeInteger`). Округление и деление — только в `src/shared/lib/money.ts`.
- Формат сумм — `Intl.NumberFormat('ru-RU')`, разделитель групп — U+00A0, минус — U+2212, валюта — `U+00A0₽`.
- Все id — UUID (`newId()` из `src/shared/lib/id.ts`); у всех таблиц `created_at`, `updated_at` (мс epoch).
- Баланс счёта и остаток категории не хранятся, а считаются. Операции с `deleted_at` не учитываются нигде.
- Дата операции — локальный день `'YYYY-MM-DD'` (TEXT), период — `'YYYY-MM'`; `monthStartDay` 1–28.
- Цвета — только из `src/shared/theme/tokens.ts` (через `useTokens()`) или переменных `global.css`; обе темы — по системе.
- Шрифт Golos Text 400–700 через `fontFamily` (не `fontWeight`), цифры табличные (`fontVariant: ['tabular-nums']`).
- Цели нажатия ≥ 48 dp; нижняя навигация 80 dp + системный отступ, индикатор 64×32.
- Тексты интерфейса — на русском. Не-маршрутный код — вне `src/app/`.
- Коммиты — Conventional Commits с описанием на русском, без строк `Co-Authored-By`.
- **Модули `shared`:** модуль — папка `<сегмент>/<модуль>/` с `index.ts`; снаружи `@/shared/<сегмент>/<модуль>`, внутри `shared` — `../<модуль>`; импорт вглубь запрещён (задача 13).
- **Внешние ключи SQLite включаются только после миграций** (`DatabaseGate`, `createTestDb`), иначе пересборка таблицы каскадно удалит данные.
- Перед каждым коммитом: `npm test`, `npm run typecheck`, `npm run lint` — без ошибок (в задачах 1–3 `npm test` ещё не применим).

## Review Focus

1. **Границы слоёв.** Нижний слой не импортирует верхний ни по алиасу, ни относительным путём; срезы одного слоя не знают друг о друге; снаружи срез виден только через `index.ts`; циклов нет. Тесты — задача 4 (`src/architecture.test.ts`), дальше следит `npm run lint`.
2. **Начало месяца не с 1-го.** Трата 5 октября при `monthStartDay = 10` относится к сентябрьскому периоду и в сводке, и в переносе. Период в SQL (`strftime`) обязан совпадать с `periodOf()` в JS. Тесты — задача 6 (`periodOf`) и задача 11 («начало месяца 10-го…», «перенос при начале месяца 10-го…»).
3. **Повторный запуск и повторное демо.** Сид не дублирует счета и категории и не воскрешает удалённое пользователем. Повторная загрузка демо даёт ту же картину. Тесты — задача 9 (`seedDefaults` дважды, после удаления) и задача 11 («повторная загрузка демо…»).
4. **Удалённые операции.** `deleted_at` исключает операцию и из балансов, и из трат. Тесты — задача 10 (балансы) и задача 11 («удалённая трата не входит в spent»).
5. **Мусор в калькуляторе.** Висящий или двойной оператор, лишняя запятая, деление на ноль, переполнение — понятная ошибка вместо падения или `NaN`. Тесты — задача 7 (`'100−'`, `'100++'`, `'1,2,3'`, `'5÷0'`, `'999999999999×999999999999'`).
6. **Битые настройки в базе.** Кривой JSON, `monthStartDay = 29`, чужие ключи вроде `toString` не роняют приложение, а заменяются значениями по умолчанию. Тест — задача 10 («битый JSON и чужие ключи…»).

---

## File Structure

Итоговая структура после задачи 13. Задачи 5–12 показывают код в раскладке, в которой он собирался (плоские `shared/lib` и `shared/db`), задача 13 раскладывает `shared` по модулям.

```
app.json, package.json, tsconfig.json              # задача 1
eslint.config.js (границы FSD — 4, модули shared — 13), .prettierrc, .prettierignore
global.css, metro.config.js                        # тема Uniwind/HeroUI (2); metro + .sql (9)
jest.config.js, jest.setup.ts                      # 2
babel.config.js, drizzle.config.ts, drizzle/       # 9
scripts/adb-connect.sh                             # подключение телефона по adb (npm run adb)
src/expo-types.d.ts, src/uniwind-types.d.ts        # типы Expo для чистого tsc (1); генерирует Metro (2)
src/architecture.test.ts                           # тесты правил границ слоёв и модулей (4, 13)

src/app/                                           # слой app — только маршруты
  _layout.tsx                                      # шрифты, провайдеры (2); DatabaseGate (12)
  (tabs)/_layout.tsx, index.tsx history.tsx reports.tsx more.tsx   # Tabs + реэкспорт страниц (3, 4)

src/application/                                   # запуск приложения (12)
  DatabaseGate.tsx  index.ts                       # миграции → внешние ключи → сид → сплэш

src/pages/{budget,history,reports,more}/           # экраны (4); budget и more наполняются в 12
  index.ts  ui/<Имя>Page.tsx

src/widgets/
  bottom-nav/      index.ts  ui/BottomNav.tsx BottomNav.test.ts       # (3 → 4)
  budget-summary/  index.ts  model/useBudgetOverview.ts  ui/BudgetSummary.tsx   # (12), заменится мозаикой

src/entities/                                      # срезы не импортируют друг друга
  settings/     index.ts  model/settings.ts (+test)                  # (10)
  transaction/  index.ts  model/transactions.ts (+test)              # (10)
  account/      index.ts  model/balances.ts (+test, +demo.test)      # (10, 11)
  budget/       index.ts  model/overview.ts period-sql.ts (+tests)   # (11, 13)

src/shared/                                        # сегмент / модуль-папка / index.ts + файлы + тесты рядом
  lib/    calc/ carry/ id/ money/ period/                            # (5–8, 9)
  theme/  fonts/ tokens/ useTokens/                                  # (2)
  ui/     AppText/ PlaceholderScreen/ Screen/                        # (2, 3)
  db/     schema/ types/ client/ seed/ (seed.ts demo.ts) testing/ (test-db.ts test-fixtures.ts) useDataVersion/   # (9–12, 13)
```

Границы: `shared/lib` ничего не знает о базе и React; `shared/db` знает схему и Drizzle, но не предметные срезы; `entities/*` — запросы поверх `Db`, каждый срез независим (настройки в сводку приходят параметром); `widgets/budget-summary` склеивает `settings` и `budget`; `application` запускает базу и сид. Тесты запросов используют `createTestDb()` (better-sqlite3), приложение — `db` из `@/shared/db/client` (expo-sqlite).

---

### Task 1: Каркас: базовый коммит, app.json, TypeScript, ESLint + Prettier, 4 вкладки-заглушки

**Статус: выполнена** (коммит `fe689cf`). Код ниже — ровно то, что закоммичено; позже его переносит задача 4.

Сейчас в корне уже лежат перенесённые из шаблона `create-expo-app` (SDK 57) `package.json`, `package-lock.json`, `app.json`, `tsconfig.json`, `assets/`, `.vscode/`, `.gitignore`, `AGENTS.md` и документы, но нет `src/` и ни одного коммита. Часть зависимостей (HeroUI Native и его peer-зависимости, expo-sqlite, expo-crypto, jest-expo) уже установлена.

**Files:**
- Modify: `app.json`, `tsconfig.json`, `package.json` (через `npx expo install`)
- Create: `eslint.config.js`, `.prettierrc`, `.prettierignore`, `src/expo-types.d.ts`
- Create: `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/index.tsx`, `src/app/(tabs)/history.tsx`, `src/app/(tabs)/reports.tsx`, `src/app/(tabs)/more.tsx`

**Interfaces:**
- Produces: маршруты `/(tabs)/index`, `/(tabs)/history`, `/(tabs)/reports`, `/(tabs)/more` (имена файлов — ключи `NAV_ITEMS` в задаче 3); скрипты `npm run lint | typecheck | test | format | db:generate` (уже есть в `package.json`).

- [ ] **Step 1: Базовый коммит и ветка**

```bash
git add -A
git commit -m "chore: шаблон Expo SDK 57 и проектные документы"
git switch -c feat/phase-0-1
```

- [ ] **Step 2: Перенести тестовые пакеты в devDependencies и поставить линтер**

```bash
npx expo install jest jest-expo @types/jest @types/node --dev
npx expo install eslint eslint-config-expo prettier eslint-config-prettier eslint-plugin-prettier --dev
```

Expected: в `package.json` пакеты `jest`, `jest-expo`, `@types/jest` переехали из `dependencies` в `devDependencies`; добавились `eslint` (9.x), `eslint-config-expo` (~57.0), `prettier`, `eslint-config-prettier`, `eslint-plugin-prettier`, `@types/node`.

- [ ] **Step 3: `app.json`** — заменить целиком (имя «Монеты», только Android, пакет `dev.monety.app`, сплэш цветом `ground` обеих тем; блоки `ios` и `web` убраны):

```json
{
  "expo": {
    "name": "Монеты",
    "slug": "monety",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/images/icon.png",
    "scheme": "monety",
    "userInterfaceStyle": "automatic",
    "platforms": ["android"],
    "android": {
      "package": "dev.monety.app",
      "adaptiveIcon": {
        "backgroundColor": "#E6F4FE",
        "foregroundImage": "./assets/images/android-icon-foreground.png",
        "backgroundImage": "./assets/images/android-icon-background.png",
        "monochromeImage": "./assets/images/android-icon-monochrome.png"
      },
      "predictiveBackGestureEnabled": false
    },
    "plugins": [
      "expo-router",
      [
        "expo-splash-screen",
        {
          "backgroundColor": "#F4F3F8",
          "image": "./assets/images/splash-icon.png",
          "imageWidth": 76,
          "dark": {
            "backgroundColor": "#12101C"
          }
        }
      ]
    ],
    "experiments": {
      "typedRoutes": true,
      "reactCompiler": true
    }
  }
}
```

- [ ] **Step 4: `tsconfig.json`** — заменить целиком:

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": [
        "./src/*"
      ],
      "@/assets/*": [
        "./assets/*"
      ]
    },
    "noUncheckedIndexedAccess": true,
    "types": [
      "jest",
      "node"
    ]
  },
  "include": [
    "**/*.ts",
    "**/*.tsx",
    ".expo/types/**/*.ts",
    "expo-env.d.ts"
  ]
}
```

И создать `src/expo-types.d.ts` (без него чистый `tsc` не знает про `import '*.css'`):

```ts
// expo-env.d.ts создаётся только при `expo start` и не коммитится; здесь — то же для чистого `tsc`.
/// <reference types="expo/types" />
```

- [ ] **Step 5: ESLint и Prettier**

`eslint.config.js`:

```js
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ['dist/*', 'drizzle/*', 'src/uniwind-types.d.ts'],
  },
]);
```

`.prettierrc`:

```json
{
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 120
}
```

`.prettierignore` (документы и сгенерированное не форматируем):

```
dist/
drizzle/
assets/
package-lock.json
src/uniwind-types.d.ts
*.md
```

- [ ] **Step 6: Маршруты-заглушки**

`src/app/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

`src/app/(tabs)/_layout.tsx` (`Tabs` из `expo-router` в SDK 57 устарел — импорт из `expo-router/js-tabs`):

```tsx
import { Tabs } from 'expo-router/js-tabs';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Бюджет' }} />
      <Tabs.Screen name="history" options={{ title: 'Операции' }} />
      <Tabs.Screen name="reports" options={{ title: 'Отчёты' }} />
      <Tabs.Screen name="more" options={{ title: 'Ещё' }} />
    </Tabs>
  );
}
```

`src/app/(tabs)/index.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';

export default function BudgetScreen() {
  return (
    <View style={styles.root}>
      <Text>Бюджет</Text>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
```

`src/app/(tabs)/history.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';

export default function HistoryScreen() {
  return (
    <View style={styles.root}>
      <Text>Операции</Text>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
```

`src/app/(tabs)/reports.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';

export default function ReportsScreen() {
  return (
    <View style={styles.root}>
      <Text>Отчёты</Text>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
```

`src/app/(tabs)/more.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';

export default function MoreScreen() {
  return (
    <View style={styles.root}>
      <Text>Ещё</Text>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
```

- [ ] **Step 7: Проверить конфиг, типы, линтер и сборку JS**

```bash
npx expo config --type public | head -3
npm run typecheck
npm run lint
npx expo export --platform android --output-dir dist
```

Expected: `expo config` печатает `name: 'Монеты'`; `typecheck` и `lint` — без вывода ошибок; `expo export` заканчивается строками `› android bundles (1):` и `Exported: …/dist`. Папка `dist/` в `.gitignore`.

- [ ] **Step 8: Коммит**

```bash
git add -A
git commit -m "chore: каркас Expo Router с 4 вкладками, TypeScript strict, ESLint и Prettier"
```

---

### Task 2: Тема: токены, Uniwind + HeroUI Native, Golos Text, Jest

**Статус: выполнена** (коммит `dadffd6`). Код ниже — ровно то, что закоммичено; позже его переносит задача 4.

**Files:**
- Create: `src/shared/theme/tokens.ts`, `src/shared/theme/tokens.test.ts`, `src/shared/theme/fonts.ts`, `src/shared/theme/useTokens.ts`, `src/shared/ui/AppText.tsx`
- Create: `global.css`, `metro.config.js`, `jest.config.js`, `jest.setup.ts`
- Modify: `src/app/_layout.tsx`

**Interfaces:**
- Produces (`src/shared/theme/tokens.ts`): `interface ThemeTokens`, `tokens.light | tokens.dark: ThemeTokens`, `coinColors.light | dark` (ключи `violet | teal | amber`), `type CoinColor`, `radii`, `layout` (`gap, minTile, sidePad, minColumnShare, header, tray, nav, navIndicator {width,height}, touch`), `NEAR_THRESHOLD = 0.9`.
- Produces (`fonts.ts`): `fontAssets` (для `useFonts`), `fontFamily[400|500|600|700]`, `type FontWeight`, `typeScale` (роли `titleApp, amountInput, tileAmount, tileName, label, section, caption, body` → `{ size, weight }`), `type TypeRole`.
- Produces (`useTokens.ts`): `useTokens(): ThemeTokens`, `useCoinColors()`.
- Produces (`AppText.tsx`): `AppText` — пропсы `TextProps & { variant?: TypeRole; weight?: FontWeight; color?: string }`. Проп называется `variant`, потому что `role` занят accessibility-пропом `Text`.
- Produces (CSS): классы Uniwind `bg-ground`, `text-ink`, `bg-tile`… из `--color-*`; HeroUI получает наши `--background, --foreground, --surface, --accent, --accent-foreground, --muted, --default, --border, --separator, --field-*, --font-*`.

- [ ] **Step 1: Поставить пакеты темы**

```bash
npx expo install uniwind tailwindcss tailwind-merge tailwind-variants @expo-google-fonts/golos-text
```

Expected: в `dependencies` появились `uniwind` (1.12.x), `tailwindcss` (4.x), `tailwind-merge`, `tailwind-variants`, `@expo-google-fonts/golos-text`.

- [ ] **Step 2: Jest**

`jest.config.js` (пресет именно `jest-expo`: с `jest-expo/android` без `babel.config.js` Jest падает на flow-синтаксисе RN; алиас `@/` jest-expo берёт из `tsconfig.json` сам; маппинг lucide понадобится в задаче 3):

```js
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/src/app/'],
  moduleNameMapper: {
    // по условию react-native Jest берёт .mjs-сборку, которую трансформер jest-expo не обрабатывает
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
};
```

`jest.setup.ts` (`expo-crypto` — нативный модуль; понадобится с задачи 9):

```ts
// expo-crypto — нативный модуль; в Node берём randomUUID из node:crypto.
jest.mock('expo-crypto', () => ({
  randomUUID: () => require('node:crypto').randomUUID(),
}));
```

- [ ] **Step 3: Написать падающий тест синхронизации токенов** — `src/shared/theme/tokens.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { type ThemeTokens, tokens } from './tokens';

const css = readFileSync(path.join(__dirname, '../../../global.css'), 'utf8');

/** Переменные одного блока «@variant <name> { … }». */
function variables(variant: 'light' | 'dark'): Record<string, string> {
  const block = new RegExp(`@variant ${variant} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()]));
}

/** Токен → CSS-переменная. surface/accent/onAccent живут в переменных HeroUI. */
const CSS_VARIABLE: Record<string, (t: ThemeTokens) => string> = {
  '--color-ground': (t) => t.ground,
  '--background': (t) => t.ground,
  '--surface': (t) => t.surface,
  '--color-nav': (t) => t.nav,
  '--color-tile': (t) => t.tile,
  '--color-fill': (t) => t.fill,
  '--color-key': (t) => t.key,
  '--color-divider': (t) => t.divider,
  '--color-ink': (t) => t.ink,
  '--foreground': (t) => t.ink,
  '--color-ink-secondary': (t) => t.inkSecondary,
  '--accent': (t) => t.accent,
  '--accent-foreground': (t) => t.onAccent,
  '--color-tonal': (t) => t.tonal,
  '--color-on-tonal': (t) => t.onTonal,
  '--color-carry': (t) => t.carry,
  '--color-near-tile': (t) => t.near.tile,
  '--color-near-fill': (t) => t.near.fill,
  '--color-near-text': (t) => t.near.text,
  '--color-over-tile': (t) => t.over.tile,
  '--color-over-text': (t) => t.over.text,
};

describe.each(['light', 'dark'] as const)('global.css ↔ tokens.ts (%s)', (variant) => {
  const vars = variables(variant);
  it.each(Object.entries(CSS_VARIABLE))('%s', (name, pick) => {
    // Prettier приводит hex в CSS к нижнему регистру
    expect(vars[name]?.toLowerCase()).toBe(pick(tokens[variant]).toLowerCase());
  });
});
```

- [ ] **Step 4: Запустить — должен упасть**

Run: `npx jest src/shared/theme`
Expected: FAIL — `Cannot find module './tokens'`.

- [ ] **Step 5: Токены** — `src/shared/theme/tokens.ts` (значения из `docs/DESIGN.md`, «Токены в коде» и «Цвет»):

```ts
// Токены DESIGN.md («Токены в коде», «Цвет»). Те же значения продублированы в global.css —
// синхронность проверяет tokens.test.ts.

export interface ThemeTokens {
  ground: string;
  surface: string;
  nav: string;
  tile: string;
  fill: string;
  key: string;
  divider: string;
  ink: string;
  inkSecondary: string;
  accent: string;
  onAccent: string;
  tonal: string;
  onTonal: string;
  carry: string;
  near: { tile: string; fill: string; text: string };
  over: { tile: string; text: string };
}

export const tokens = {
  light: {
    ground: '#F4F3F8',
    surface: '#FFFFFF',
    nav: '#FFFFFF',
    tile: '#E7E4F4',
    fill: '#C9C1EE',
    key: '#F4F3F8',
    divider: '#ECE9F6',
    ink: '#1B1730',
    inkSecondary: '#4A4470',
    accent: '#5B3FD6',
    onAccent: '#FFFFFF',
    tonal: '#E3DFF6',
    onTonal: '#3B2A9E',
    carry: '#3B2A9E',
    near: { tile: '#F6E7C6', fill: '#EBCB87', text: '#3A2600' },
    over: { tile: '#F3B6B3', text: '#6E0D14' },
  },
  dark: {
    ground: '#12101C',
    surface: '#1E1B30',
    nav: '#1A1728',
    tile: '#1E1B30',
    fill: '#3A3366',
    key: '#2A2546',
    divider: '#2A2546',
    ink: '#EFEDFA',
    inkSecondary: '#B2ABD6',
    accent: '#A99BFF',
    onAccent: '#12101C',
    tonal: '#2F2A55',
    onTonal: '#CFC7FF',
    carry: '#CFC7FF',
    near: { tile: '#3A2C12', fill: '#6E5220', text: '#F7D58D' },
    over: { tile: '#5A2025', text: '#FFC9C6' },
  },
} as const satisfies Record<'light' | 'dark', ThemeTokens>;

/** Цвета монет счетов (DESIGN.md, «Цвет»). Ключ хранится в accounts.color. */
export const coinColors = {
  light: { violet: '#2A1F66', teal: '#0F766E', amber: '#7A4B12' },
  dark: { violet: '#5A4BC4', teal: '#2BB5A8', amber: '#D9922F' },
} as const;
export type CoinColor = keyof (typeof coinColors)['light'];

export const radii = { tile: 20, block: 24, key: 16, button: 28, sheet: 28 } as const;
export const layout = {
  gap: 4,
  minTile: 48,
  sidePad: 12,
  minColumnShare: 0.4,
  header: 56,
  tray: 72,
  nav: 80,
  navIndicator: { width: 64, height: 32 },
  touch: 48,
} as const;

/** Доля потраченного от доступного, с которой плитка становится «почти». */
export const NEAR_THRESHOLD = 0.9;
```

- [ ] **Step 6: `global.css`** — те же значения для Uniwind и HeroUI. Свои роли — `--color-*`. `surface`/`accent` переопределяем через переменные HeroUI, потому что у HeroUI уже есть `--color-surface`/`--color-accent`. Prettier приведёт hex к нижнему регистру, тест это учитывает.

```css
@import 'tailwindcss';
@import 'uniwind';
@import 'heroui-native/styles';

@source './node_modules/heroui-native/lib';

/*
 * Токены DESIGN.md. Свои роли — --color-* (классы bg-ground, text-ink…).
 * surface и accent берём у HeroUI (--surface, --accent → bg-surface, bg-accent), чтобы не дублировать их --color-*.
 * Значения совпадают с src/shared/theme/tokens.ts — проверяет tokens.test.ts.
 */
@layer theme {
  :root {
    @variant light {
      --color-ground: #f4f3f8;
      --color-nav: #ffffff;
      --color-tile: #e7e4f4;
      --color-fill: #c9c1ee;
      --color-key: #f4f3f8;
      --color-divider: #ece9f6;
      --color-ink: #1b1730;
      --color-ink-secondary: #4a4470;
      --color-tonal: #e3dff6;
      --color-on-tonal: #3b2a9e;
      --color-carry: #3b2a9e;
      --color-near-tile: #f6e7c6;
      --color-near-fill: #ebcb87;
      --color-near-text: #3a2600;
      --color-over-tile: #f3b6b3;
      --color-over-text: #6e0d14;

      --background: #f4f3f8;
      --foreground: #1b1730;
      --surface: #ffffff;
      --overlay: #ffffff;
      --accent: #5b3fd6;
      --accent-foreground: #ffffff;
      --muted: #4a4470;
      --default: #e3dff6;
      --default-foreground: #3b2a9e;
      --border: #ece9f6;
      --separator: #ece9f6;
      --field-background: #f4f3f8;
      --field-foreground: #1b1730;

      --font-normal: 'GolosText_400Regular';
      --font-medium: 'GolosText_500Medium';
      --font-semibold: 'GolosText_600SemiBold';
      --font-bold: 'GolosText_700Bold';
    }

    @variant dark {
      --color-ground: #12101c;
      --color-nav: #1a1728;
      --color-tile: #1e1b30;
      --color-fill: #3a3366;
      --color-key: #2a2546;
      --color-divider: #2a2546;
      --color-ink: #efedfa;
      --color-ink-secondary: #b2abd6;
      --color-tonal: #2f2a55;
      --color-on-tonal: #cfc7ff;
      --color-carry: #cfc7ff;
      --color-near-tile: #3a2c12;
      --color-near-fill: #6e5220;
      --color-near-text: #f7d58d;
      --color-over-tile: #5a2025;
      --color-over-text: #ffc9c6;

      --background: #12101c;
      --foreground: #efedfa;
      --surface: #1e1b30;
      --overlay: #1e1b30;
      --accent: #a99bff;
      --accent-foreground: #12101c;
      --muted: #b2abd6;
      --default: #2f2a55;
      --default-foreground: #cfc7ff;
      --border: #2a2546;
      --separator: #2a2546;
      --field-background: #2a2546;
      --field-foreground: #efedfa;

      --font-normal: 'GolosText_400Regular';
      --font-medium: 'GolosText_500Medium';
      --font-semibold: 'GolosText_600SemiBold';
      --font-bold: 'GolosText_700Bold';
    }
  }
}
```

- [ ] **Step 7: Запустить тест — должен пройти**

Run: `npx jest src/shared/theme`
Expected: PASS — 42 теста (21 переменная × 2 темы).

- [ ] **Step 8: Metro с Uniwind** — `metro.config.js`:

```js
const { getDefaultConfig } = require('expo/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// withUniwindConfig — обязательно внешняя обёртка
module.exports = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: './global.css',
  dtsFile: './src/uniwind-types.d.ts',
});
```

- [ ] **Step 9: Шрифты, токены темы, AppText**

`src/shared/theme/fonts.ts` (импорт по подпутям, чтобы в бандл не попали веса 800/900):

```ts
import { GolosText_400Regular } from '@expo-google-fonts/golos-text/400Regular';
import { GolosText_500Medium } from '@expo-google-fonts/golos-text/500Medium';
import { GolosText_600SemiBold } from '@expo-google-fonts/golos-text/600SemiBold';
import { GolosText_700Bold } from '@expo-google-fonts/golos-text/700Bold';

/** Карта для useFonts из expo-font. Подпути пакета — чтобы не тянуть в бандл веса 800 и 900. */
export const fontAssets = { GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold, GolosText_700Bold };

/** На Android вес задаётся семейством, а не fontWeight. */
export const fontFamily = {
  400: 'GolosText_400Regular',
  500: 'GolosText_500Medium',
  600: 'GolosText_600SemiBold',
  700: 'GolosText_700Bold',
} as const;
export type FontWeight = keyof typeof fontFamily;

/** Типографика DESIGN.md, размеры в sp. body — для списков и обычного текста. */
export const typeScale = {
  titleApp: { size: 22, weight: 600 },
  amountInput: { size: 44, weight: 700 },
  tileAmount: { size: 20, weight: 700 },
  tileName: { size: 14, weight: 600 },
  label: { size: 14, weight: 600 },
  section: { size: 13, weight: 600 },
  caption: { size: 12, weight: 400 },
  body: { size: 16, weight: 400 },
} as const satisfies Record<string, { size: number; weight: FontWeight }>;
export type TypeRole = keyof typeof typeScale;
```

`src/shared/theme/useTokens.ts`:

```ts
import { useColorScheme } from 'react-native';

import { coinColors, type ThemeTokens, tokens } from './tokens';

/** Токены текущей системной темы — для style, SVG и Reanimated, где классы недоступны. */
export function useTokens(): ThemeTokens {
  return useColorScheme() === 'dark' ? tokens.dark : tokens.light;
}

export function useCoinColors(): (typeof coinColors)['light'] | (typeof coinColors)['dark'] {
  return useColorScheme() === 'dark' ? coinColors.dark : coinColors.light;
}
```

`src/shared/ui/AppText.tsx`:

```tsx
import { Text, type TextProps, type TextStyle } from 'react-native';

import { type FontWeight, fontFamily, type TypeRole, typeScale } from '@/shared/theme/fonts';
import { useTokens } from '@/shared/theme/useTokens';

export type AppTextProps = TextProps & {
  /** Роль из типографики DESIGN.md. Не `role`: это имя занято accessibility-пропом Text. */
  variant?: TypeRole;
  /** Переопределить вес роли. */
  weight?: FontWeight;
  color?: string;
};

/** Text с Golos Text, табличными цифрами и цветом ink по умолчанию. */
export function AppText({ variant = 'body', weight, color, style, ...rest }: AppTextProps) {
  const t = useTokens();
  const scale = typeScale[variant];
  const base: TextStyle = {
    fontFamily: fontFamily[weight ?? scale.weight],
    fontSize: scale.size,
    lineHeight: Math.round(scale.size * 1.3),
    color: color ?? t.ink,
    fontVariant: ['tabular-nums'],
  };
  return <Text {...rest} style={[base, style]} />;
}
```

- [ ] **Step 10: Корневой layout с провайдерами и шрифтами** — заменить `src/app/_layout.tsx`:

```tsx
import '../../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { fontAssets } from '@/shared/theme/fonts';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }} />
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
```

- [ ] **Step 11: Проверки**

```bash
npm test
npm run typecheck
npm run lint
npx expo export --platform android --output-dir dist
```

Expected: `Tests: 42 passed`; typecheck и lint без ошибок; `› android bundles (1):`. Metro создаёт `src/uniwind-types.d.ts` — его коммитим.

- [ ] **Step 12: Коммит**

```bash
git add -A
git commit -m "feat: тема «Мозаика» — токены, Uniwind и HeroUI Native, шрифт Golos Text, Jest"
```

---

### Task 3: Нижняя навигация, экраны-заглушки, dev build на телефоне

**Статус: выполнена** (коммит `c78d1e3`). Код ниже — ровно то, что закоммичено; позже его переносит задача 4.

**Files:**
- Create: `src/shared/ui/Screen.tsx`, `src/shared/ui/PlaceholderScreen.tsx`, `src/shared/ui/BottomNav.tsx`, `src/shared/ui/BottomNav.test.ts`
- Modify: `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/index.tsx`, `src/app/(tabs)/history.tsx`, `src/app/(tabs)/reports.tsx`, `src/app/(tabs)/more.tsx`

**Interfaces:**
- Consumes: `useTokens()`, `layout`, `radii` (задача 2), `AppText` с `variant`.
- Produces: `NAV_ITEMS: Record<routeName, { label: string; Icon: LucideIcon }>`, `BottomNav(props: BottomTabBarProps)`, `Screen({ children })`, `PlaceholderScreen({ title, hint, children? })`.

- [ ] **Step 1: Поставить иконки**

```bash
npx expo install lucide-react-native
```

- [ ] **Step 2: Написать падающий тест** — `src/shared/ui/BottomNav.test.ts`. Он ловит вкладку без пункта навигации: такую вкладку было бы не открыть.

```ts
import { readdirSync } from 'node:fs';
import path from 'node:path';

import { NAV_ITEMS } from './BottomNav';

it('у каждого экрана вкладок есть пункт нижней навигации, и наоборот', () => {
  const routes = readdirSync(path.join(__dirname, '../../app/(tabs)'))
    .filter((file) => file.endsWith('.tsx') && !file.startsWith('_'))
    .map((file) => file.replace(/\.tsx$/, ''))
    .sort();
  expect(Object.keys(NAV_ITEMS).sort()).toEqual(routes);
});

it('подписи как в макете', () => {
  expect(Object.values(NAV_ITEMS).map((i) => i.label)).toEqual(['Бюджет', 'Операции', 'Отчёты', 'Ещё']);
});
```

- [ ] **Step 3: Запустить — должен упасть**

Run: `npx jest src/shared/ui`
Expected: FAIL — `Cannot find module './BottomNav'`.

- [ ] **Step 4: Нижняя навигация** — `src/shared/ui/BottomNav.tsx` (иконки и цвета по макету C-main: активная иконка `accent` на пилюле `tonal`, подпись 600; неактивные `inkSecondary`, 500):

```tsx
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { ChartNoAxesColumn, Ellipsis, LayoutPanelLeft, List, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';

import { AppText } from './AppText';

/** Иконки и подписи — как в макете C-main. Ключ — имя файла маршрута в src/app/(tabs). */
export const NAV_ITEMS: Readonly<Record<string, { label: string; Icon: LucideIcon }>> = {
  index: { label: 'Бюджет', Icon: LayoutPanelLeft },
  history: { label: 'Операции', Icon: List },
  reports: { label: 'Отчёты', Icon: ChartNoAxesColumn },
  more: { label: 'Ещё', Icon: Ellipsis },
};

/** Нижняя навигация Material 3: 80 dp, активный пункт — пилюля 64×32 цвета tonal. */
export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: t.nav, height: layout.nav + insets.bottom, paddingBottom: insets.bottom }]}
    >
      {state.routes.map((route, index) => {
        const item = NAV_ITEMS[route.name];
        if (!item) return null;
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={item.label}
            onPress={onPress}
            style={styles.item}
          >
            <View style={[styles.indicator, focused && { backgroundColor: t.tonal }]}>
              <item.Icon size={24} strokeWidth={1.8} color={focused ? t.accent : t.inkSecondary} />
            </View>
            <AppText variant="caption" weight={focused ? 600 : 500} color={focused ? t.ink : t.inkSecondary}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around' },
  item: { flex: 1, minHeight: layout.touch, alignItems: 'center', paddingTop: 12, gap: 4 },
  indicator: {
    width: layout.navIndicator.width,
    height: layout.navIndicator.height,
    borderRadius: layout.navIndicator.height / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
```

- [ ] **Step 5: Запустить тест — должен пройти**

Run: `npx jest src/shared/ui`
Expected: PASS — 2 теста.

- [ ] **Step 6: Каркас экранов**

`src/shared/ui/Screen.tsx`:

```tsx
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTokens } from '@/shared/theme/useTokens';

/** Фон ground и отступ под статус-бар. Нижний отступ даёт BottomNav. */
export function Screen({ children }: { children?: ReactNode }) {
  const t = useTokens();
  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: t.ground }]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
```

`src/shared/ui/PlaceholderScreen.tsx`:

```tsx
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '@/shared/theme/useTokens';

import { AppText } from './AppText';
import { Screen } from './Screen';

/** Экран-заглушка вкладки: заголовок, пояснение и необязательное содержимое. */
export function PlaceholderScreen({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  const t = useTokens();
  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="titleApp">{title}</AppText>
      </View>
      <View style={styles.body}>
        <AppText color={t.inkSecondary}>{hint}</AppText>
        {children}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { height: 56, justifyContent: 'center', paddingHorizontal: 20 },
  body: { paddingHorizontal: 20, gap: 16 },
});
```

- [ ] **Step 7: Вкладки с BottomNav и заглушки**

`src/app/(tabs)/_layout.tsx`:

```tsx
import { Tabs } from 'expo-router/js-tabs';

import { useTokens } from '@/shared/theme/useTokens';
import { BottomNav } from '@/shared/ui/BottomNav';

export default function TabsLayout() {
  const t = useTokens();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.ground } }}
      tabBar={(props) => <BottomNav {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Бюджет' }} />
      <Tabs.Screen name="history" options={{ title: 'Операции' }} />
      <Tabs.Screen name="reports" options={{ title: 'Отчёты' }} />
      <Tabs.Screen name="more" options={{ title: 'Ещё' }} />
    </Tabs>
  );
}
```

`src/app/(tabs)/index.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export default function BudgetScreen() {
  return <PlaceholderScreen title="Бюджет" hint="Сводка по категориям появится, когда подключим базу." />;
}
```

`src/app/(tabs)/history.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export default function HistoryScreen() {
  return <PlaceholderScreen title="Операции" hint="История операций появится в фазе 3." />;
}
```

`src/app/(tabs)/reports.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export default function ReportsScreen() {
  return <PlaceholderScreen title="Отчёты" hint="Отчёты появятся в фазе 5." />;
}
```

`src/app/(tabs)/more.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export default function MoreScreen() {
  return <PlaceholderScreen title="Ещё" hint="Счета, категории и настройки появятся в следующих фазах." />;
}
```

- [ ] **Step 8: Проверки**

```bash
npm test
npm run typecheck
npm run lint
```

Expected: `Tests: 44 passed`; typecheck и lint без ошибок.

- [ ] **Step 9: Проверить окружение для нативной сборки**

```bash
node -v            # LTS, 20+
java -version      # 17
echo $ANDROID_HOME # путь к Android SDK
adb devices        # телефон в списке со статусом device
```

Если `adb` не найден — поставить Android Studio или Command-line Tools (Platform-Tools, Build-Tools) и прописать `ANDROID_HOME`. Если телефон в статусе `unauthorized` — подтвердить отладку на экране телефона.

- [ ] **Step 10: Первая dev-сборка на телефон**

```bash
npx expo run:android
```

Expected: Gradle собирает и ставит приложение «Монеты» на подключённый Samsung (первая сборка — 5–15 минут), Metro открывает его. Все нативные модули фаз 0–1 (Reanimated, Gesture Handler, SVG, SQLite, Crypto) уже в `package.json`, так что до фазы 7 пересобирать нативную часть не нужно — дальше хватает `npm start` и перезагрузки JS.

- [ ] **Step 11: Ручная проверка на устройстве**

Открываются 4 вкладки, переключение работает. Активная вкладка — фиолетовая пилюля 64×32. Шрифт — Golos Text. Переключить системную тему (Настройки → Дисплей → Тёмный режим): фон, навигация и текст меняются без перезапуска. Навигация не залезает под системную полосу жестов.

- [ ] **Step 12: Коммит**

```bash
git add -A
git commit -m "feat: нижняя навигация Material 3 и экраны-заглушки вкладок"
```

---

### Task 4: Структура Feature-Sliced Design и проверка границ слоёв

Пользователь потребовал строить структуру по FSD: нижележащие слои не импортируют вышележащие, циклических зависимостей нет. Эта задача переносит уже сделанное (задачи 1–3) в слои и включает проверку границ в `npm run lint`, а следующие задачи сразу пишутся по этой схеме.

**Слои** (импорт разрешён только вниз по списку):

| Слой | Папка | Что внутри |
|---|---|---|
| app | `src/app` | маршруты Expo Router, тонкие реэкспорты страниц; провайдеры корня |
| application | `src/application` | запуск приложения: миграции, сид (это FSD-слой «app», переименованный: `src/app` занят роутером) |
| pages | `src/pages/<срез>` | экраны целиком |
| widgets | `src/widgets/<срез>` | самостоятельные блоки интерфейса |
| features | `src/features/<срез>` | пользовательские действия (появятся в фазе 2) |
| entities | `src/entities/<срез>` | бизнес-сущности и их запросы |
| shared | `src/shared` | ничего не знает о предметной области: `lib`, `theme`, `ui`, `db` |

Срез — папка со сегментами (`ui/`, `model/`) и публичным API `index.ts`. Правила, которые проверяет ESLint (`import/no-restricted-paths`, `import/no-cycle`, `no-restricted-imports`):
1. слой не импортирует вышележащие слои (в том числе относительным путём `../..`);
2. срез не импортирует соседний срез своего слоя (`pages/a` → `pages/b`, `entities/a` → `entities/b`);
3. срез другого слоя импортируется только через `index.ts` (`@/pages/budget`, но не `@/pages/budget/ui/BudgetPage` и не `../pages/budget/ui/BudgetPage`);
4. циклов нет.

**Files:**
- Move: `src/shared/ui/BottomNav.tsx` → `src/widgets/bottom-nav/ui/BottomNav.tsx`; `src/shared/ui/BottomNav.test.ts` → `src/widgets/bottom-nav/ui/BottomNav.test.ts`
- Create: `src/widgets/bottom-nav/index.ts`; `src/pages/{budget,history,reports,more}/index.ts` и `src/pages/*/ui/*Page.tsx`; `src/architecture.test.ts`
- Modify: `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/{index,history,reports,more}.tsx`, `eslint.config.js`, `AGENTS.md`

**Interfaces:**
- Consumes: `NAV_ITEMS`, `BottomNav`, `AppText`, `PlaceholderScreen`, `useTokens` (задачи 2–3).
- Produces: `@/widgets/bottom-nav` → `BottomNav`; `@/pages/budget` → `BudgetPage`, `@/pages/history` → `HistoryPage`, `@/pages/reports` → `ReportsPage`, `@/pages/more` → `MorePage`. Маршруты `src/app/(tabs)/*.tsx` — реэкспорт страницы как `default`. Задача 12 заменит содержимое `BudgetPage` и `MorePage`.

- [ ] **Step 1: Перенести нижнюю навигацию в слой widgets**

```bash
mkdir -p src/widgets/bottom-nav/ui
git mv src/shared/ui/BottomNav.tsx src/widgets/bottom-nav/ui/BottomNav.tsx
git mv src/shared/ui/BottomNav.test.ts src/widgets/bottom-nav/ui/BottomNav.test.ts
```

В `src/widgets/bottom-nav/ui/BottomNav.tsx` вместо `import { AppText } from './AppText';` (теперь виджет лежит выше `shared`) — импорт по алиасу, рядом с остальными `@/shared/...`:

```tsx
import { layout } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
```

В `src/widgets/bottom-nav/ui/BottomNav.test.ts` путь к маршрутам стал на уровень глубже: `path.join(__dirname, '../../../app/(tabs)')`.

Публичный API — `src/widgets/bottom-nav/index.ts`:

```ts
export { BottomNav } from './ui/BottomNav';
```

- [ ] **Step 2: Страницы и тонкие маршруты**

`src/pages/budget/index.ts`:

```ts
export { BudgetPage } from './ui/BudgetPage';
```

`src/pages/budget/ui/BudgetPage.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function BudgetPage() {
  return <PlaceholderScreen title="Бюджет" hint="Сводка по категориям появится, когда подключим базу." />;
}
```

`src/pages/history/index.ts`:

```ts
export { HistoryPage } from './ui/HistoryPage';
```

`src/pages/history/ui/HistoryPage.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function HistoryPage() {
  return <PlaceholderScreen title="Операции" hint="История операций появится в фазе 3." />;
}
```

`src/pages/reports/index.ts`:

```ts
export { ReportsPage } from './ui/ReportsPage';
```

`src/pages/reports/ui/ReportsPage.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function ReportsPage() {
  return <PlaceholderScreen title="Отчёты" hint="Отчёты появятся в фазе 5." />;
}
```

`src/pages/more/index.ts`:

```ts
export { MorePage } from './ui/MorePage';
```

`src/pages/more/ui/MorePage.tsx`:

```tsx
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function MorePage() {
  return <PlaceholderScreen title="Ещё" hint="Счета, категории и настройки появятся в следующих фазах." />;
}
```

Маршруты — заменить целиком:

`src/app/(tabs)/index.tsx`:

```tsx
export { BudgetPage as default } from '@/pages/budget';
```

`src/app/(tabs)/history.tsx`:

```tsx
export { HistoryPage as default } from '@/pages/history';
```

`src/app/(tabs)/reports.tsx`:

```tsx
export { ReportsPage as default } from '@/pages/reports';
```

`src/app/(tabs)/more.tsx`:

```tsx
export { MorePage as default } from '@/pages/more';
```

`src/app/(tabs)/_layout.tsx` — единственное изменение: `import { BottomNav } from '@/widgets/bottom-nav';` вместо `@/shared/ui/BottomNav`.

- [ ] **Step 3: Убедиться, что после переноса всё по-прежнему работает**

```bash
npm test
npm run typecheck
npm run lint
```

Expected: `Tests: 44 passed` (2 набора: токены и навигация); typecheck и lint без ошибок. Тест навигации теперь живёт в виджете и сверяет `NAV_ITEMS` с файлами маршрутов.

- [ ] **Step 4: Написать падающий тест границ слоёв** — `src/architecture.test.ts`. Он запускает ESLint отдельным процессом (конфиг ESLint грузится через dynamic import, который Jest без флагов не поддерживает) и подставляет код через stdin вместо существующего файла (для несуществующего `import/no-cycle` падает):

```ts
/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

/**
 * Границы FSD проверяет ESLint (eslint.config.js). Этот тест гарантирует, что правила действительно срабатывают:
 * иначе поломанный конфиг тихо пропустил бы любые нарушения. ESLint запускается отдельным процессом, потому что
 * его конфиг грузится через dynamic import, который Jest без флагов не поддерживает. Проверяемый код подставляется
 * через stdin вместо содержимого реального файла: для несуществующего файла import/no-cycle падает.
 */
const root = path.join(__dirname, '..');
const eslintBin = path.join(root, 'node_modules/eslint/bin/eslint.js');

jest.setTimeout(60_000);

async function rules(file: string, code: string): Promise<string[]> {
  const run = spawnSync(
    process.execPath,
    [eslintBin, '--stdin', '--stdin-filename', path.join(root, file), '--format', 'json'],
    { cwd: root, input: code, encoding: 'utf8', timeout: 50_000 },
  );
  if (run.error || !run.stdout) throw new Error(`ESLint не отработал: ${run.error?.message ?? run.stderr}`);
  const [result] = JSON.parse(run.stdout) as { messages: { ruleId: string | null }[] }[];
  if (!result) throw new Error('ESLint не вернул результат: файл попал под ignores?');
  return result.messages.map((m) => m.ruleId ?? 'parse-error');
}

describe('границы слоёв FSD', () => {
  it('нижний слой не импортирует верхний (shared → pages)', async () => {
    expect(await rules('src/shared/ui/Screen.tsx', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('виджет не импортирует страницу (widgets → pages)', async () => {
    expect(await rules('src/widgets/bottom-nav/index.ts', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('срез не импортирует соседний срез своего слоя (pages/history → pages/budget)', async () => {
    expect(await rules('src/pages/history/index.ts', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('обход через относительный путь тоже ловится', async () => {
    expect(await rules('src/shared/ui/Screen.tsx', "import '../../pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('внутрь среза другого слоя — только через index.ts', async () => {
    expect(await rules('src/app/(tabs)/index.tsx', "import '@/pages/budget/ui/BudgetPage';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('внутрь среза относительным путём тоже нельзя', async () => {
    expect(await rules('src/app/(tabs)/index.tsx', "import '../../pages/budget/ui/BudgetPage';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('допустимые импорты проходят: app → pages, pages → widgets, widgets → shared', async () => {
    expect(
      await rules('src/app/(tabs)/index.tsx', "export { BudgetPage as default } from '@/pages/budget';\n"),
    ).toEqual([]);
    expect(await rules('src/pages/history/index.ts', "export { BottomNav } from '@/widgets/bottom-nav';\n")).toEqual(
      [],
    );
    expect(await rules('src/widgets/bottom-nav/index.ts', "export { layout } from '@/shared/theme/tokens';\n")).toEqual(
      [],
    );
  });
});
```

- [ ] **Step 5: Запустить — должен упасть**

Run: `npx jest src/architecture`
Expected: FAIL — 6 из 7 тестов (в конфиге ещё нет правил, нарушения не находятся: `expected [] to contain 'import/no-restricted-paths'`); тест допустимых импортов проходит.

- [ ] **Step 6: Правила в ESLint** — заменить `eslint.config.js` целиком. Срезы слоёв считаются по содержимому папок `src/<слой>`, поэтому новые срезы подхватываются сами:

```js
const fs = require('node:fs');
const path = require('node:path');

const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

/**
 * Feature-Sliced Design. Слои сверху вниз: слой импортирует только нижележащие.
 *   app         — маршруты Expo Router (src/app); тонкие реэкспорты страниц
 *   application — запуск приложения: провайдеры, миграции (это FSD-слой «app»; src/app занят роутером)
 *   pages → widgets → features → entities → shared
 * Срезы одного слоя (pages/*, widgets/*, features/*, entities/*) друг друга не импортируют.
 * Срез открывает наружу только index.ts. Циклы запрещены.
 */
const LAYERS = ['app', 'application', 'pages', 'widgets', 'features', 'entities', 'shared'];
const SLICED_LAYERS = ['pages', 'widgets', 'features', 'entities'];

const slicesOf = (layer) => {
  const dir = path.join(__dirname, 'src', layer);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
};

const zones = [];
LAYERS.forEach((layer, index) => {
  for (const upper of LAYERS.slice(0, index)) {
    zones.push({
      target: `./src/${layer}`,
      from: `./src/${upper}`,
      message: `FSD: слой «${layer}» не может импортировать вышележащий слой «${upper}».`,
    });
  }
});
for (const layer of SLICED_LAYERS) {
  for (const slice of slicesOf(layer)) {
    zones.push({
      target: `./src/${layer}/${slice}`,
      from: `./src/${layer}`,
      except: [`./${slice}`],
      message: `FSD: срез «${layer}/${slice}» не может импортировать другие срезы слоя «${layer}».`,
    });
  }
}

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'import/no-restricted-paths': ['error', { zones }],
      'import/no-cycle': ['error', { maxDepth: Infinity }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: SLICED_LAYERS.flatMap((layer) => [`@/${layer}/*/*`, `**/${layer}/*/*`]),
              message: 'FSD: импортируйте срез через его публичный API (index.ts), а не вглубь.',
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ['dist/*', 'drizzle/*', 'src/uniwind-types.d.ts'],
  },
]);
```

- [ ] **Step 7: Запустить — должен пройти**

Run: `npx jest src/architecture`
Expected: PASS — 7 тестов (около 9 секунд: на каждый случай запускается ESLint).

- [ ] **Step 8: Описать правила для будущих сессий** — добавить в конец `AGENTS.md`:

```md

## Architecture (Feature-Sliced Design)

Слои сверху вниз: `app` (`src/app`, маршруты Expo Router) → `application` (`src/application`, запуск приложения) → `pages` → `widgets` → `features` → `entities` → `shared`. Слой импортирует только нижележащие. Срезы одного слоя друг друга не импортируют, срез снаружи открывает только `index.ts`, циклов нет. Нарушения ловит `npm run lint` (`eslint.config.js`, тест `src/architecture.test.ts`).

- Маршруты в `src/app` — тонкие реэкспорты страниц из `src/pages`.
- Всё, что общее для нескольких срезов одного слоя (схема БД, тестовые хелперы), живёт ниже — в `shared`; склеивает срезы вышестоящий слой (виджет, страница, `application`).
- В срезе: `ui/` (компоненты), `model/` (хуки, запросы, логика), `index.ts` (публичный API).
```

- [ ] **Step 9: Финальные проверки и коммит**

```bash
npm test
npm run typecheck
npm run lint
npx expo export --clear --platform android --output-dir dist
```

Expected: `Tests: 51 passed` (44 + 7); typecheck и lint без ошибок; `› android bundles (1):`.

```bash
git add -A
git commit -m "refactor: структура по FSD — widgets, pages и проверка границ слоёв в ESLint"
```

---

### Task 5: `money.ts` — копейки, округление, разбор и формат

**Files:**
- Create: `src/shared/lib/money.ts`, `src/shared/lib/money.test.ts`

**Interfaces (Produces):**

```ts
export type Kopecks = number;
export function assertKopecks(v: number): asserts v is Kopecks;      // целое безопасное, иначе RangeError
export function roundToKopecks(value: number): Kopecks;              // половина — от нуля; NaN/∞ → RangeError; без −0
export function rublesToKopecks(rub: number): Kopecks;
export function parseMoney(text: string): Kopecks | null;            // "1 240,5" → 124050; > 2 знаков → null
export function divideKopecks(total: Kopecks, parts: number): Kopecks; // к нулю; parts — целое > 0
export interface FormatMoneyOptions { sign?: 'auto' | 'always' | 'never'; kopecks?: 'auto' | 'always' | 'never'; currency?: boolean }
export function formatMoney(v: Kopecks, opts?: FormatMoneyOptions): string;
export function formatPercent(part: Kopecks, whole: Kopecks): number; // целые проценты; whole ≤ 0 → 100 или 0
```

- [ ] **Step 1: Написать падающий тест** — `src/shared/lib/money.test.ts`:

```ts
import {
  assertKopecks,
  divideKopecks,
  formatMoney,
  formatPercent,
  parseMoney,
  roundToKopecks,
  rublesToKopecks,
} from './money';

/** Пишем ожидания обычными пробелами, сравниваем с неразрывными. */
const nb = (s: string) => s.replace(/ /g, '\u00A0');

describe('formatMoney', () => {
  it.each([
    [2239000, undefined, '22 390 ₽'],
    [-86000, undefined, '−860 ₽'],
    [124050, undefined, '1 240,50 ₽'],
    [124050, { kopecks: 'never' as const }, '1 241 ₽'],
    [124000, { sign: 'always' as const }, '+1 240 ₽'],
    [-124000, { sign: 'never' as const }, '1 240 ₽'],
    [124000, { kopecks: 'always' as const }, '1 240,00 ₽'],
    [124000, { currency: false }, '1 240'],
    [0, undefined, '0 ₽'],
    [0, { sign: 'always' as const }, '0 ₽'],
    [-40, { kopecks: 'never' as const }, '0 ₽'],
    [5, undefined, '0,05 ₽'],
    [123456789012, undefined, '1 234 567 890,12 ₽'],
  ])('formatMoney(%p, %p) → %p', (value, opts, expected) => {
    expect(formatMoney(value, opts)).toBe(nb(expected));
  });

  it('минус — типографский U+2212, а не дефис', () => {
    expect(formatMoney(-100).codePointAt(0)).toBe(0x2212);
  });

  it('бросает на дробных копейках', () => {
    expect(() => formatMoney(12.5)).toThrow(RangeError);
  });
});

describe('parseMoney', () => {
  it.each([
    ['1 240,5', 124050],
    ['1\u00A0240,50', 124050],
    ['1240.5', 124050],
    ['12,', 1200],
    ['0', 0],
    ['−500', -50000],
    ['-0', 0],
  ])('parseMoney(%p) → %p', (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '1,234', '1,2,3', ',5', '1-2'])('parseMoney(%p) → null', (text) => {
    expect(parseMoney(text)).toBeNull();
  });
});

describe('roundToKopecks', () => {
  it.each([
    [0.5, 1],
    [-0.5, -1],
    [1.4999, 1],
    [-0.4, 0],
    [100.49999999999999, 101], // 1.005 * 100 в float
  ])('roundToKopecks(%p) → %p', (value, expected) => {
    expect(roundToKopecks(value)).toBe(expected);
  });

  it('не возвращает −0', () => {
    expect(Object.is(roundToKopecks(-0.4), 0)).toBe(true);
  });

  it('бросает на NaN и Infinity', () => {
    expect(() => roundToKopecks(NaN)).toThrow(RangeError);
    expect(() => roundToKopecks(Infinity)).toThrow(RangeError);
  });
});

describe('rublesToKopecks', () => {
  it('гасит ошибку float', () => {
    expect(rublesToKopecks(0.1 + 0.2)).toBe(30);
    expect(rublesToKopecks(1.005)).toBe(101);
  });
});

describe('divideKopecks', () => {
  it.each([
    [2239000, 17, 131705],
    [-1000, 3, -333],
    [0, 5, 0],
  ])('divideKopecks(%p, %p) → %p', (total, parts, expected) => {
    expect(divideKopecks(total, parts)).toBe(expected);
  });

  it('бросает на нуле и дробном числе частей', () => {
    expect(() => divideKopecks(100, 0)).toThrow(RangeError);
    expect(() => divideKopecks(100, 1.5)).toThrow(RangeError);
  });
});

describe('assertKopecks', () => {
  it('пропускает целое, бросает на дробном и небезопасном', () => {
    expect(() => assertKopecks(100)).not.toThrow();
    expect(() => assertKopecks(0.5)).toThrow(RangeError);
    expect(() => assertKopecks(2 ** 53)).toThrow(RangeError);
  });
});

describe('formatPercent', () => {
  it.each([
    [1124000, 1800000, 62],
    [229000, 250000, 92],
    [0, 0, 0],
    [500, 0, 100],
    [-100, 1000, 0],
  ])('formatPercent(%p, %p) → %p', (part, whole, expected) => {
    expect(formatPercent(part, whole)).toBe(expected);
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/shared/lib/money.test.ts`
Expected: FAIL — `Cannot find module './money'`.

- [ ] **Step 3: Реализация** — `src/shared/lib/money.ts`:

```ts
/** Сумма в копейках. Всегда целое безопасное число. */
export type Kopecks = number;

const NBSP = '\u00A0';
const MINUS = '\u2212';
const ANY_SPACE = /\s/g; // в JS \s включает U+00A0 и U+202F

const rubleFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

export function assertKopecks(v: number): asserts v is Kopecks {
  if (!Number.isSafeInteger(v)) {
    throw new RangeError(`Сумма должна быть целым числом копеек: ${v}`);
  }
}

/** Округление до целых копеек, половина — от нуля. Шум float гасится до 15 значащих цифр. */
export function roundToKopecks(value: number): Kopecks {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Сумма не является конечным числом: ${value}`);
  }
  const abs = Math.round(Number(Math.abs(value).toPrecision(15)));
  return value < 0 && abs !== 0 ? -abs : abs;
}

export function rublesToKopecks(rub: number): Kopecks {
  return roundToKopecks(rub * 100);
}

/** "1 240,5" → 124050. Не больше двух знаков после запятой. Пустая или кривая строка → null. */
export function parseMoney(text: string): Kopecks | null {
  const normalized = text.replace(ANY_SPACE, '').replace(MINUS, '-').replace(',', '.');
  const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(normalized);
  if (!match) return null;
  const [, minus, whole = '', fraction = ''] = match;
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(value)) return null;
  return minus && value !== 0 ? -value : value;
}

/** Деление на равные части, остаток отбрасывается (округление к нулю). */
export function divideKopecks(total: Kopecks, parts: number): Kopecks {
  assertKopecks(total);
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError(`Число частей должно быть целым и больше нуля: ${parts}`);
  }
  return Math.trunc(total / parts) || 0;
}

export interface FormatMoneyOptions {
  /** auto — минус только у отрицательных; always — ещё и плюс у положительных; never — без знака */
  sign?: 'auto' | 'always' | 'never';
  /** auto — копейки, только если они есть; always — всегда ",00"; never — округлить до рублей */
  kopecks?: 'auto' | 'always' | 'never';
  /** Добавлять " ₽" (по умолчанию да) */
  currency?: boolean;
}

export function formatMoney(v: Kopecks, opts: FormatMoneyOptions = {}): string {
  assertKopecks(v);
  const { sign = 'auto', kopecks = 'auto', currency = true } = opts;
  let abs = Math.abs(v);
  if (kopecks === 'never') abs = Math.round(abs / 100) * 100;
  const showKopecks = kopecks === 'always' || (kopecks === 'auto' && abs % 100 !== 0);

  let body = rubleFormat.format(Math.floor(abs / 100)).replace(ANY_SPACE, NBSP);
  if (showKopecks) body += ',' + String(abs % 100).padStart(2, '0');

  let prefix = '';
  if (abs !== 0 && sign !== 'never') {
    if (v < 0) prefix = MINUS;
    else if (sign === 'always') prefix = '+';
  }
  return prefix + body + (currency ? `${NBSP}₽` : '');
}

/** Целый процент part от whole. whole ≤ 0: 100, если что-то потрачено, иначе 0. */
export function formatPercent(part: Kopecks, whole: Kopecks): number {
  if (part <= 0) return 0;
  if (whole <= 0) return 100;
  return Math.round((part / whole) * 100);
}
```

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/shared/lib/money.test.ts`
Expected: PASS — 47 тестов.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/money.ts src/shared/lib/money.test.ts
git commit -m "feat: денежные функции в копейках — округление, разбор и формат ru-RU"
```

---

### Task 6: `period.ts` — периоды с настраиваемым началом месяца

**Files:**
- Create: `src/shared/lib/period.ts`, `src/shared/lib/period.test.ts`

**Interfaces (Produces):**

```ts
export type DateKey = string;   // 'YYYY-MM-DD', локальная дата
export type PeriodKey = string; // 'YYYY-MM', начинается в monthStartDay этого месяца
export function isDateKey(value: string): boolean;
export function toDateKey(d: Date): DateKey;                         // локальная, не UTC
export function addDays(date: DateKey, days: number): DateKey;
export function shiftPeriod(p: PeriodKey, delta: number): PeriodKey;
export function periodOf(date: DateKey, startDay: number): PeriodKey; // startDay вне 1–28 или кривая дата → RangeError
export function periodRange(p: PeriodKey, startDay: number): { start: DateKey; endExclusive: DateKey };
export function comparePeriods(a: PeriodKey, b: PeriodKey): number;
export function periodsBetween(from: PeriodKey, to: PeriodKey): PeriodKey[]; // включительно; [] если from > to
export function daysLeftInPeriod(today: DateKey, startDay: number): number;  // включая сегодня
export function monthNameNominative(p: PeriodKey): string;           // 'Октябрь'
export function monthNameGenitive(p: PeriodKey): string;             // 'сентября' → «+700 с сентября»
export function periodTitle(p: PeriodKey, startDay: number, today: DateKey): string; // 'Октябрь' | 'Декабрь 2025' | '10 окт – 9 ноя'
```

- [ ] **Step 1: Написать падающий тест** — `src/shared/lib/period.test.ts`:

```ts
import {
  addDays,
  comparePeriods,
  daysLeftInPeriod,
  isDateKey,
  monthNameGenitive,
  monthNameNominative,
  periodOf,
  periodRange,
  periodsBetween,
  periodTitle,
  shiftPeriod,
  toDateKey,
} from './period';

describe('periodOf', () => {
  it.each([
    ['2026-10-15', 1, '2026-10'],
    ['2026-10-01', 1, '2026-10'],
    ['2026-10-05', 10, '2026-09'],
    ['2026-10-10', 10, '2026-10'],
    ['2026-01-05', 10, '2025-12'],
    ['2026-03-01', 28, '2026-02'],
    ['2026-02-27', 28, '2026-01'],
  ])('periodOf(%p, %p) → %p', (date, startDay, expected) => {
    expect(periodOf(date, startDay)).toBe(expected);
  });

  it.each([0, 29, 1.5])('startDay %p → RangeError', (startDay) => {
    expect(() => periodOf('2026-10-15', startDay)).toThrow(RangeError);
  });

  it.each(['2026-13-01', '2026-02-30', '2026-1-5', ''])('дата %p → RangeError', (date) => {
    expect(() => periodOf(date, 1)).toThrow(RangeError);
  });
});

describe('periodRange', () => {
  it('декабрь переходит в январь следующего года', () => {
    expect(periodRange('2026-12', 1)).toEqual({ start: '2026-12-01', endExclusive: '2027-01-01' });
  });
  it('старт 28-го', () => {
    expect(periodRange('2026-01', 28)).toEqual({ start: '2026-01-28', endExclusive: '2026-02-28' });
  });
});

describe('shiftPeriod', () => {
  it.each([
    ['2026-01', -1, '2025-12'],
    ['2026-11', 14, '2028-01'],
    ['2026-12', 1, '2027-01'],
    ['2026-10', 0, '2026-10'],
    ['2026-03', -27, '2023-12'],
  ])('shiftPeriod(%p, %p) → %p', (p, delta, expected) => {
    expect(shiftPeriod(p, delta)).toBe(expected);
  });

  it('бросает на кривом периоде', () => {
    expect(() => shiftPeriod('2026-13', 1)).toThrow(RangeError);
  });
});

describe('comparePeriods и periodsBetween', () => {
  it('сравнивает по порядку', () => {
    expect(comparePeriods('2026-09', '2026-10')).toBe(-1);
    expect(comparePeriods('2027-01', '2026-12')).toBe(1);
    expect(comparePeriods('2026-10', '2026-10')).toBe(0);
  });
  it('перечисляет через новый год включительно', () => {
    expect(periodsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('пустой список, если from позже to', () => {
    expect(periodsBetween('2026-10', '2026-09')).toEqual([]);
  });
});

describe('daysLeftInPeriod', () => {
  it.each([
    ['2026-10-15', 1, 17],
    ['2026-10-31', 1, 1],
    ['2026-10-01', 1, 31],
    ['2026-10-05', 10, 5],
    ['2026-12-31', 1, 1],
  ])('daysLeftInPeriod(%p, %p) → %p', (today, startDay, expected) => {
    expect(daysLeftInPeriod(today, startDay)).toBe(expected);
  });
});

describe('addDays, isDateKey, toDateKey', () => {
  it('addDays через границы месяца и года', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('isDateKey', () => {
    expect(isDateKey('2026-10-15')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('15.10.2026')).toBe(false);
  });
  it('toDateKey берёт локальную дату', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('названия', () => {
  it('месяцы', () => {
    expect(monthNameNominative('2026-10')).toBe('Октябрь');
    expect(monthNameGenitive('2026-09')).toBe('сентября');
  });
  it.each([
    ['2026-10', 1, '2026-10-15', 'Октябрь'],
    ['2025-12', 1, '2026-01-10', 'Декабрь 2025'],
    ['2026-10', 10, '2026-10-15', '10 окт – 9 ноя'],
    ['2026-12', 25, '2026-12-30', '25 дек – 24 янв'],
  ])('periodTitle(%p, %p, %p) → %p', (p, startDay, today, expected) => {
    expect(periodTitle(p, startDay, today)).toBe(expected);
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/shared/lib/period.test.ts`
Expected: FAIL — `Cannot find module './period'`.

- [ ] **Step 3: Реализация** — `src/shared/lib/period.ts`:

```ts
/** Локальный календарный день 'YYYY-MM-DD'. */
export type DateKey = string;
/** Период 'YYYY-MM' — начинается в monthStartDay этого месяца и длится до monthStartDay следующего. */
export type PeriodKey = string;

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const pad2 = (n: number) => String(n).padStart(2, '0');

function parseDate(date: DateKey): { y: number; m: number; d: number } {
  const match = DATE_RE.exec(date);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
      return { y, m, d };
    }
  }
  throw new RangeError(`Некорректная дата: ${date}`);
}

function parsePeriod(p: PeriodKey): { y: number; m: number } {
  const match = PERIOD_RE.exec(p);
  if (!match) throw new RangeError(`Некорректный период: ${p}`);
  return { y: Number(match[1]), m: Number(match[2]) };
}

function assertStartDay(startDay: number): void {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 28) {
    throw new RangeError(`Начало месяца должно быть от 1 до 28: ${startDay}`);
  }
}

function toUtcMs(date: DateKey): number {
  const { y, m, d } = parseDate(date);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): DateKey {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function isDateKey(value: string): boolean {
  try {
    parseDate(value);
    return true;
  } catch {
    return false;
  }
}

/** Локальная (не UTC) дата устройства. */
export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(date: DateKey, days: number): DateKey {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

export function shiftPeriod(p: PeriodKey, delta: number): PeriodKey {
  const { y, m } = parsePeriod(p);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad2((index % 12) + 1)}`;
}

export function periodOf(date: DateKey, startDay: number): PeriodKey {
  assertStartDay(startDay);
  const { y, m, d } = parseDate(date);
  const sameMonth = `${y}-${pad2(m)}`;
  return d >= startDay ? sameMonth : shiftPeriod(sameMonth, -1);
}

export function periodRange(p: PeriodKey, startDay: number): { start: DateKey; endExclusive: DateKey } {
  assertStartDay(startDay);
  parsePeriod(p);
  return { start: `${p}-${pad2(startDay)}`, endExclusive: `${shiftPeriod(p, 1)}-${pad2(startDay)}` };
}

export function comparePeriods(a: PeriodKey, b: PeriodKey): number {
  parsePeriod(a);
  parsePeriod(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Все периоды от from до to включительно; [] если from позже to. */
export function periodsBetween(from: PeriodKey, to: PeriodKey): PeriodKey[] {
  const result: PeriodKey[] = [];
  for (let p = from; comparePeriods(p, to) <= 0; p = shiftPeriod(p, 1)) result.push(p);
  return result;
}

/** Сколько дней осталось в периоде, включая сегодняшний. */
export function daysLeftInPeriod(today: DateKey, startDay: number): number {
  const { endExclusive } = periodRange(periodOf(today, startDay), startDay);
  return Math.round((toUtcMs(endExclusive) - toUtcMs(today)) / DAY_MS);
}

export function monthNameNominative(p: PeriodKey): string {
  return MONTHS_NOMINATIVE[parsePeriod(p).m - 1]!;
}

export function monthNameGenitive(p: PeriodKey): string {
  return MONTHS_GENITIVE[parsePeriod(p).m - 1]!;
}

/** «Октябрь» при старте с 1-го (год — только если он не текущий), иначе «10 окт – 9 ноя». */
export function periodTitle(p: PeriodKey, startDay: number, today: DateKey): string {
  const { start, endExclusive } = periodRange(p, startDay);
  if (startDay === 1) {
    const { y } = parsePeriod(p);
    return y === parseDate(today).y ? monthNameNominative(p) : `${monthNameNominative(p)} ${y}`;
  }
  const first = parseDate(start);
  const last = parseDate(addDays(endExclusive, -1));
  return `${first.d} ${MONTHS_SHORT[first.m - 1]} – ${last.d} ${MONTHS_SHORT[last.m - 1]}`;
}
```

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/shared/lib/period.test.ts`
Expected: PASS — 38 тестов.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/period.ts src/shared/lib/period.test.ts
git commit -m "feat: периоды бюджета с настраиваемым началом месяца"
```

---

### Task 7: `calc.ts` — безопасный калькулятор строки суммы

**Files:**
- Create: `src/shared/lib/calc.ts`, `src/shared/lib/calc.test.ts`

**Interfaces:**
- Consumes: `Kopecks`, `roundToKopecks` (задача 5).
- Produces:

```ts
export type CalcError = 'empty' | 'syntax' | 'divide_by_zero' | 'too_large';
export type CalcResult = { ok: true; value: Kopecks } | { ok: false; error: CalcError };
export function evaluateExpression(expr: string): CalcResult; // + − × ÷ и ASCII + - * /, запятая/точка, пробелы игнорируются
export function isExpression(expr: string): boolean;          // есть операция между двумя числами
```

Без `eval`, двумя стеками (shunting-yard без скобок). Числа сразу переводятся в копейки. Для × и ÷ правый операнд — множитель в рублях: `a × b = a·b/100`, `a ÷ b = a·100/b`. Округление делается один раз, в конце. Висящий оператор в конце игнорируется (живое превью). Ведущий `−` — унарный минус, другие унарные операторы — `syntax`.

- [ ] **Step 1: Написать падающий тест** — `src/shared/lib/calc.test.ts`:

```ts
import { evaluateExpression, isExpression } from './calc';

describe('evaluateExpression — значения', () => {
  it.each([
    ['1 000 + 240', 124000],
    ['2+3×4', 1400],
    ['10÷4', 250],
    ['1,5×2', 300],
    ['0,1+0,2', 30],
    ['100−', 10000],
    ['−5+10', 500],
    ['10÷3×3', 1000],
    ['10 − 2 − 3', 500],
    ['100/8', 1250],
    ['7*3', 2100],
    ['1240', 124000],
    ['12,', 1200],
    ['5−10', -500],
    ['10÷3', 333],
  ])('%p → %p коп.', (expr, expected) => {
    expect(evaluateExpression(expr)).toEqual({ ok: true, value: expected });
  });
});

describe('evaluateExpression — ошибки', () => {
  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['−', 'empty'],
    ['5÷0', 'divide_by_zero'],
    ['5÷0×2', 'divide_by_zero'],
    ['1,2,3', 'syntax'],
    ['×5', 'syntax'],
    ['+5', 'syntax'],
    ['1++2', 'syntax'],
    ['1,234', 'syntax'],
    ['abc', 'syntax'],
    ['100++', 'syntax'],
    ['999999999999×999999999999', 'too_large'],
  ])('%p → %p', (expr, error) => {
    expect(evaluateExpression(expr)).toEqual({ ok: false, error });
  });
});

describe('isExpression', () => {
  it.each([
    ['1 000 + 240', true],
    ['1240', false],
    ['100−', false],
    ['−5', false],
    ['−5+1', true],
    ['', false],
    ['1,2,3', false],
  ])('%p → %p', (expr, expected) => {
    expect(isExpression(expr)).toBe(expected);
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/shared/lib/calc.test.ts`
Expected: FAIL — `Cannot find module './calc'`.

- [ ] **Step 3: Реализация** — `src/shared/lib/calc.ts`:

```ts
import { type Kopecks, roundToKopecks } from './money';

export type CalcError = 'empty' | 'syntax' | 'divide_by_zero' | 'too_large';
export type CalcResult = { ok: true; value: Kopecks } | { ok: false; error: CalcError };

type Op = '+' | '-' | '*' | '/';
type Token = { kind: 'num'; value: Kopecks } | { kind: 'op'; op: Op };

const OPS: Readonly<Record<string, Op>> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '×': '*',
  '*': '*',
  '÷': '/',
  '/': '/',
};
const PRECEDENCE: Readonly<Record<Op, number>> = { '+': 1, '-': 1, '*': 2, '/': 2 };
const NUMBER_RE = /^(\d+)(?:[.,](\d*))?/;

const fail = (error: CalcError): CalcResult => ({ ok: false, error });

/** null — синтаксическая ошибка. Числа сразу переводятся в копейки. */
function tokenize(expr: string): Token[] | null {
  const s = expr.replace(/\s/g, '');
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const op = OPS[s[i]!];
    if (op) {
      tokens.push({ kind: 'op', op });
      i += 1;
      continue;
    }
    const match = NUMBER_RE.exec(s.slice(i));
    if (!match) return null;
    const [text, whole = '', fraction = ''] = match;
    if (fraction.length > 2) return null;
    i += text.length;
    if (s[i] === ',' || s[i] === '.') return null; // «1,2,3»
    tokens.push({ kind: 'num', value: Number(whole) * 100 + Number(fraction.padEnd(2, '0')) });
  }
  return tokens;
}

/**
 * Значения живут в копейках. Для × и ÷ правый операнд — множитель в рублях:
 * a × b = a·b/100, a ÷ b = a·100/b. Округление — один раз, в самом конце.
 */
function apply(values: number[], op: Op): CalcError | null {
  const b = values.pop()!;
  const a = values.pop()!;
  if (op === '/' && b === 0) return 'divide_by_zero';
  const result = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? (a * b) / 100 : (a * 100) / b;
  values.push(result);
  return null;
}

/** Калькулятор строки ввода суммы: + − × ÷, запятая, без eval. Висящий оператор в конце игнорируется. */
export function evaluateExpression(expr: string): CalcResult {
  const tokens = tokenize(expr);
  if (tokens === null) return fail('syntax');

  let negate = false;
  if (tokens[0]?.kind === 'op') {
    if (tokens[0].op !== '-') return fail('syntax');
    negate = true;
    tokens.shift();
  }
  if (tokens.at(-1)?.kind === 'op') tokens.pop();
  if (tokens.length === 0) return fail('empty');
  if (tokens.length % 2 === 0) return fail('syntax'); // «100++»: после висящего «+» остался ещё один

  const values: number[] = [];
  const ops: Op[] = [];
  for (const [index, token] of tokens.entries()) {
    const expectNumber = index % 2 === 0;
    if (expectNumber !== (token.kind === 'num')) return fail('syntax');
    if (token.kind === 'num') {
      values.push(index === 0 && negate ? -token.value : token.value);
      continue;
    }
    while (ops.length > 0 && PRECEDENCE[ops.at(-1)!] >= PRECEDENCE[token.op]) {
      const error = apply(values, ops.pop()!);
      if (error) return fail(error);
    }
    ops.push(token.op);
  }
  while (ops.length > 0) {
    const error = apply(values, ops.pop()!);
    if (error) return fail(error);
  }

  const raw = values[0]!;
  if (!Number.isFinite(raw) || Math.abs(raw) > Number.MAX_SAFE_INTEGER) return fail('too_large');
  return { ok: true, value: roundToKopecks(raw) };
}

/** Есть ли в строке хотя бы одна операция между двумя числами (тогда показываем строку выражения). */
export function isExpression(expr: string): boolean {
  const tokens = tokenize(expr);
  if (!tokens) return false;
  return tokens.some((t, i) => t.kind === 'op' && tokens[i - 1]?.kind === 'num' && tokens[i + 1]?.kind === 'num');
}
```

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/shared/lib/calc.test.ts`
Expected: PASS — 35 тестов. Если падает `'100++' → 'syntax'` с `too_large` — пропущена проверка чётного числа токенов после снятия висящего оператора.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/calc.ts src/shared/lib/calc.test.ts
git commit -m "feat: калькулятор суммы без eval — приоритеты, запятая, ошибки ввода"
```

---

### Task 8: `carry.ts` — перенос остатка категории

**Files:**
- Create: `src/shared/lib/carry.ts`, `src/shared/lib/carry.test.ts`

**Interfaces:**
- Consumes: `Kopecks` (задача 5); `PeriodKey`, `comparePeriods`, `periodsBetween` (задача 6).
- Produces:

```ts
export type CarryMode = 'none' | 'surplus' | 'surplus_debt';
export interface CategoryCarryInput {
  monthlyLimit: Kopecks | null;
  carryMode: CarryMode;
  carryStart: PeriodKey | null;
  overrides: Readonly<Record<PeriodKey, Kopecks>>;
  spent: Readonly<Record<PeriodKey, Kopecks>>;
}
export interface CategoryMonth { period: PeriodKey; limit: Kopecks; carryIn: Kopecks; available: Kopecks; spent: Kopecks; closing: Kopecks }
export function computeCategoryMonths(input: CategoryCarryInput, until: PeriodKey): CategoryMonth[]; // последний элемент — until
```

Алгоритм — PLAN 5.2. Начало цепочки: при `none` — `until`; иначе `carryStart ?? первый период с ненулевыми тратами ?? until`, но не позже `until`. Первый месяц цепочки — `carryIn = 0`.

- [ ] **Step 1: Написать падающий тест** — `src/shared/lib/carry.test.ts` (первый кейс — пример «Здоровье» из макета C-carry):

```ts
import { type CategoryCarryInput, computeCategoryMonths } from './carry';

const base: CategoryCarryInput = {
  monthlyLimit: 500000,
  carryMode: 'surplus',
  carryStart: null,
  overrides: {},
  spent: {},
};

/** Сокращение для сравнения: [period, limit, carryIn, available, spent, closing]. */
const rows = (input: CategoryCarryInput, until: string) =>
  computeCategoryMonths(input, until).map((m) => [m.period, m.limit, m.carryIn, m.available, m.spent, m.closing]);

describe('computeCategoryMonths', () => {
  it('пример «Здоровье» из макета', () => {
    const input = {
      ...base,
      carryStart: '2026-08',
      spent: { '2026-08': 440000, '2026-09': 380000, '2026-10': 80000 },
    };
    expect(rows(input, '2026-10')).toEqual([
      ['2026-08', 500000, 0, 500000, 440000, 60000],
      ['2026-09', 500000, 60000, 560000, 380000, 180000],
      ['2026-10', 500000, 180000, 680000, 80000, 600000],
    ]);
  });

  it('surplus: перерасход не переносится', () => {
    const input = {
      ...base,
      monthlyLimit: 100000,
      carryStart: '2026-08',
      spent: { '2026-08': 130000, '2026-09': 50000 },
    };
    expect(rows(input, '2026-09')).toEqual([
      ['2026-08', 100000, 0, 100000, 130000, -30000],
      ['2026-09', 100000, 0, 100000, 50000, 50000],
    ]);
  });

  it('surplus_debt: перерасход уменьшает следующий месяц', () => {
    const input = {
      ...base,
      monthlyLimit: 100000,
      carryMode: 'surplus_debt' as const,
      carryStart: '2026-08',
      spent: { '2026-08': 130000, '2026-09': 50000 },
    };
    expect(rows(input, '2026-09')).toEqual([
      ['2026-08', 100000, 0, 100000, 130000, -30000],
      ['2026-09', 100000, -30000, 70000, 50000, 20000],
    ]);
  });

  it('смена лимита в середине через overrides', () => {
    const input = {
      ...base,
      monthlyLimit: 100000,
      carryStart: '2026-08',
      overrides: { '2026-09': 150000 },
      spent: { '2026-08': 80000, '2026-09': 100000, '2026-10': 90000 },
    };
    expect(rows(input, '2026-10')).toEqual([
      ['2026-08', 100000, 0, 100000, 80000, 20000],
      ['2026-09', 150000, 20000, 170000, 100000, 70000],
      ['2026-10', 100000, 70000, 170000, 90000, 80000],
    ]);
  });

  it('carryStart посреди истории: траты до него не влияют', () => {
    const input = { ...base, carryStart: '2026-09', spent: { '2026-07': 900000, '2026-08': 10000, '2026-09': 400000 } };
    expect(rows(input, '2026-10')).toEqual([
      ['2026-09', 500000, 0, 500000, 400000, 100000],
      ['2026-10', 500000, 100000, 600000, 0, 600000],
    ]);
  });

  it('без carryStart цепочка начинается с первого периода с тратами', () => {
    const input = { ...base, spent: { '2026-09': 450000, '2026-07': 0 } };
    expect(rows(input, '2026-10').map((r) => r[0])).toEqual(['2026-09', '2026-10']);
  });

  it('carryStart позже until — один месяц без переноса', () => {
    const input = { ...base, carryStart: '2026-12', spent: { '2026-10': 100000 } };
    expect(rows(input, '2026-10')).toEqual([['2026-10', 500000, 0, 500000, 100000, 400000]]);
  });

  it('none — один элемент, carryIn 0, прошлые траты игнорируются', () => {
    const input = {
      ...base,
      carryMode: 'none' as const,
      carryStart: '2026-01',
      spent: { '2026-09': 100000, '2026-10': 200000 },
    };
    expect(rows(input, '2026-10')).toEqual([['2026-10', 500000, 0, 500000, 200000, 300000]]);
  });

  it('цепочка через новый год', () => {
    const input = {
      ...base,
      monthlyLimit: 100000,
      carryStart: '2026-11',
      spent: { '2026-11': 60000, '2026-12': 120000, '2027-01': 10000, '2027-02': 0 },
    };
    expect(rows(input, '2027-02')).toEqual([
      ['2026-11', 100000, 0, 100000, 60000, 40000],
      ['2026-12', 100000, 40000, 140000, 120000, 20000],
      ['2027-01', 100000, 20000, 120000, 10000, 110000],
      ['2027-02', 100000, 110000, 210000, 0, 210000],
    ]);
  });

  it('monthlyLimit null → лимит 0', () => {
    const input = { ...base, monthlyLimit: null, carryMode: 'none' as const, spent: { '2026-10': 5000 } };
    expect(rows(input, '2026-10')).toEqual([['2026-10', 0, 0, 0, 5000, -5000]]);
  });

  it('траты после until не учитываются', () => {
    const input = { ...base, carryStart: '2026-10', spent: { '2026-10': 100000, '2026-11': 999999 } };
    expect(rows(input, '2026-10')).toEqual([['2026-10', 500000, 0, 500000, 100000, 400000]]);
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/shared/lib/carry.test.ts`
Expected: FAIL — `Cannot find module './carry'`.

- [ ] **Step 3: Реализация** — `src/shared/lib/carry.ts`:

```ts
import type { Kopecks } from './money';
import { comparePeriods, type PeriodKey, periodsBetween } from './period';

export type CarryMode = 'none' | 'surplus' | 'surplus_debt';

export interface CategoryCarryInput {
  monthlyLimit: Kopecks | null;
  carryMode: CarryMode;
  /** С какого периода считать перенос; null — с первого периода, где есть траты. */
  carryStart: PeriodKey | null;
  /** limit_overrides: лимит на конкретный период вместо monthlyLimit. */
  overrides: Readonly<Record<PeriodKey, Kopecks>>;
  /** Потрачено по периодам. */
  spent: Readonly<Record<PeriodKey, Kopecks>>;
}

export interface CategoryMonth {
  period: PeriodKey;
  limit: Kopecks;
  carryIn: Kopecks;
  available: Kopecks;
  spent: Kopecks;
  closing: Kopecks;
}

function chainStart(input: CategoryCarryInput, until: PeriodKey): PeriodKey {
  if (input.carryMode === 'none') return until;
  const earliestSpent = Object.keys(input.spent)
    .filter((p) => (input.spent[p] ?? 0) !== 0)
    .sort(comparePeriods)[0];
  const start = input.carryStart ?? earliestSpent ?? until;
  return comparePeriods(start, until) > 0 ? until : start;
}

/**
 * Цепочка месяцев категории от начала переноса до until (последний элемент — until). PLAN §5.2:
 * available = limit + carryIn; closing = available − spent;
 * carryIn: none → 0, surplus → max(0, closing предыдущего), surplus_debt → closing предыдущего.
 */
export function computeCategoryMonths(input: CategoryCarryInput, until: PeriodKey): CategoryMonth[] {
  const months: CategoryMonth[] = [];
  let previousClosing: Kopecks | null = null;
  for (const period of periodsBetween(chainStart(input, until), until)) {
    const limit = input.overrides[period] ?? input.monthlyLimit ?? 0;
    const spent = input.spent[period] ?? 0;
    let carryIn = 0;
    if (previousClosing !== null) {
      if (input.carryMode === 'surplus') carryIn = Math.max(0, previousClosing);
      if (input.carryMode === 'surplus_debt') carryIn = previousClosing;
    }
    const available = limit + carryIn;
    const closing = available - spent;
    months.push({ period, limit, carryIn, available, spent, closing });
    previousClosing = closing;
  }
  return months;
}
```

- [ ] **Step 4: Запустить — должен пройти**

Run: `npx jest src/shared/lib/carry.test.ts`
Expected: PASS — 11 тестов.

- [ ] **Step 5: Проверки и коммит**

```bash
npm run typecheck && npm run lint
git add src/shared/lib/carry.ts src/shared/lib/carry.test.ts
git commit -m "feat: расчёт переноса остатка категории по месяцам"
```

---

### Task 9: База: схема Drizzle, миграции, клиенты, сид по умолчанию

**Files:**
- Create: `src/shared/db/schema.ts`, `src/shared/db/types.ts`, `src/shared/db/test-db.ts`, `src/shared/db/client.ts`, `src/shared/db/seed.ts`, `src/shared/db/seed.test.ts`, `src/shared/lib/id.ts` — схема и база лежат в слое `shared`: таблицы связаны внешними ключами, их используют сразу несколько срезов `entities`.
- Create: `drizzle.config.ts`, `babel.config.js`; generate: `drizzle/0000_init.sql`, `drizzle/meta/*`, `drizzle/migrations.js`
- Modify: `metro.config.js`

**Interfaces:**
- Produces (`schema.ts`): таблицы `accounts, categories, transactions, tags, transactionTags, limitOverrides, settings` (колонки — PLAN §3; snake_case в SQL, camelCase в TS).
- Produces (`types.ts`): `type Db = BaseSQLiteDatabase<'sync', unknown, typeof schema>`, `Account`, `Category`, `Transaction` (`$inferSelect`).
- Produces (`test-db.ts`, только Jest): `createTestDb(): Db` — better-sqlite3 `:memory:`, `foreign_keys = ON`, миграции из корневой папки `drizzle/`.
- Produces (`client.ts`, только приложение): `expoDb: SQLiteDatabase`, `expoDrizzle` (для `useMigrations`), `db: Db`.
- Produces (`seed.ts`): `SEED_FLAG_KEY = 'seededAt'`, `DEFAULT_ACCOUNTS`, `DEFAULT_CATEGORIES`, `seedDefaults(db: Db): Promise<boolean>` (true — если сидировал сейчас).
- Produces (`id.ts`): `newId(): string`.

- [ ] **Step 1: Поставить пакеты базы**

```bash
npx expo install drizzle-orm@0.45.4
npx expo install drizzle-kit@0.31.11 better-sqlite3 @types/better-sqlite3 babel-plugin-inline-import babel-preset-expo --dev
```

Expected: `drizzle-orm` ровно `0.45.4` в `dependencies`; остальное — в `devDependencies`. `babel-preset-expo` нужен явно: в SDK 57 он лежит внутри `expo/node_modules`, и без него `babel.config.js` не загрузится.

- [ ] **Step 2: Схема** — `src/shared/db/schema.ts`:

```ts
// Схема SQLite (PLAN §3) для фаз 1–4. recurring, rules и pending_ops добавятся миграциями в фазах 6–8.
// Файл читает drizzle-kit в Node: никаких алиасов '@/…' и импортов из приложения.
import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: integer('created_at')
    .notNull()
    .$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at')
    .notNull()
    .$defaultFn(() => Date.now())
    .$onUpdateFn(() => Date.now()),
};

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ['cash', 'card', 'savings', 'debt', 'goal'] }).notNull(),
  currency: text('currency').notNull().default('RUB'),
  initialBalance: integer('initial_balance').notNull().default(0),
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  includeInTotal: integer('include_in_total', { mode: 'boolean' }).notNull().default(true),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  cardLast4: text('card_last4'),
  goalTarget: integer('goal_target'),
  goalDeadline: text('goal_deadline'),
  ...timestamps,
});

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  monthlyLimit: integer('monthly_limit'),
  carryMode: text('carry_mode', { enum: ['none', 'surplus', 'surplus_debt'] })
    .notNull()
    .default('none'),
  carryStart: text('carry_start'),
  ...timestamps,
});

export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    type: text('type', { enum: ['income', 'expense', 'transfer'] }).notNull(),
    amount: integer('amount').notNull(),
    toAmount: integer('to_amount'),
    fromAccountId: text('from_account_id').references(() => accounts.id),
    toAccountId: text('to_account_id').references(() => accounts.id),
    categoryId: text('category_id').references(() => categories.id),
    date: text('date').notNull(),
    note: text('note'),
    recurringId: text('recurring_id'),
    importHash: text('import_hash'),
    pendingId: text('pending_id'),
    deletedAt: integer('deleted_at'),
    ...timestamps,
  },
  (t) => [
    index('transactions_date_idx').on(t.date),
    index('transactions_category_date_idx').on(t.categoryId, t.date),
    index('transactions_import_hash_idx').on(t.importHash),
    check('transactions_amount_positive', sql`${t.amount} > 0`),
    check('transactions_to_amount_positive', sql`${t.toAmount} IS NULL OR ${t.toAmount} > 0`),
  ],
);

export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  ...timestamps,
});

export const transactionTags = sqliteTable(
  'transaction_tags',
  {
    transactionId: text('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.transactionId, t.tagId] })],
);

export const limitOverrides = sqliteTable(
  'limit_overrides',
  {
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    period: text('period').notNull(),
    amount: integer('amount').notNull(),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.period] })],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  /** JSON.stringify значения */
  value: text('value').notNull(),
  ...timestamps,
});
```

- [ ] **Step 3: Сгенерировать миграцию**

`drizzle.config.ts`:

```ts
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: './src/shared/db/schema.ts',
  out: './drizzle',
});
```

```bash
npm run db:generate -- --name init
```

Expected: `7 tables`, `[✓] Your SQL migration file ➜ drizzle/0000_init.sql`; созданы `drizzle/0000_init.sql`, `drizzle/meta/_journal.json`, `drizzle/meta/0000_snapshot.json`, `drizzle/migrations.js`. В SQL у `transactions` есть `CONSTRAINT "transactions_amount_positive" CHECK(...)`.

- [ ] **Step 4: Общий тип и тестовая база**

`src/shared/db/types.ts`:

```ts
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema';

/** Общий тип для expo-sqlite (приложение) и better-sqlite3 (тесты): оба драйвера синхронные. */
export type Db = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

export type Account = typeof schema.accounts.$inferSelect;
export type Category = typeof schema.categories.$inferSelect;
export type Transaction = typeof schema.transactions.$inferSelect;
```

`src/shared/db/test-db.ts`:

```ts
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';

import * as schema from './schema';
import type { Db } from './types';

/** Чистая база в памяти с теми же миграциями, что в приложении. Только для Jest. */
export function createTestDb(): Db {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../../drizzle') });
  return db;
}
```

`src/shared/lib/id.ts`:

```ts
import { randomUUID } from 'expo-crypto';

/** UUID v4 для первичных ключей. */
export function newId(): string {
  return randomUUID();
}
```

- [ ] **Step 5: Написать падающий тест сида** — `src/shared/db/seed.test.ts`:

```ts
import { eq } from 'drizzle-orm';

import { accounts, categories } from './schema';
import { seedDefaults } from './seed';
import { createTestDb } from './test-db';

describe('seedDefaults', () => {
  it('на пустой базе создаёт 3 счёта и 10 категорий', async () => {
    const db = createTestDb();
    expect(await seedDefaults(db)).toBe(true);
    expect(await db.$count(accounts)).toBe(3);
    expect(await db.$count(categories)).toBe(10);
    expect(await db.$count(categories, eq(categories.kind, 'expense'))).toBe(8);
  });

  it('лимиты в копейках, перенос выключен', async () => {
    const db = createTestDb();
    await seedDefaults(db);
    const food = await db.select().from(categories).where(eq(categories.name, 'Продукты')).get();
    expect(food).toMatchObject({ monthlyLimit: 1_800_000, carryMode: 'none', carryStart: null, archived: false });
  });

  it('повторный вызов ничего не дублирует', async () => {
    const db = createTestDb();
    await seedDefaults(db);
    expect(await seedDefaults(db)).toBe(false);
    expect(await db.$count(accounts)).toBe(3);
    expect(await db.$count(categories)).toBe(10);
  });

  it('не пересоздаёт удалённое пользователем', async () => {
    const db = createTestDb();
    await seedDefaults(db);
    await db.delete(categories).where(eq(categories.name, 'Подписки'));
    expect(await seedDefaults(db)).toBe(false);
    expect(await db.$count(categories)).toBe(9);
  });
});
```

- [ ] **Step 6: Запустить — должен упасть**

Run: `npx jest src/db`
Expected: FAIL — `Cannot find module './seed'`.

- [ ] **Step 7: Сид** — `src/shared/db/seed.ts` (лимиты — в копейках; иконки — имена lucide):

```ts
import { eq } from 'drizzle-orm';

import { newId } from '@/shared/lib/id';

import { accounts, categories, settings } from './schema';
import type { Db } from './types';

/** Ключ в settings: сид уже выполнялся. Не входит в AppSettings. */
export const SEED_FLAG_KEY = 'seededAt';

type NewAccount = typeof accounts.$inferInsert;
type NewCategory = typeof categories.$inferInsert;

export const DEFAULT_ACCOUNTS: Omit<NewAccount, 'id'>[] = [
  { name: 'Основная', type: 'card', icon: 'credit-card', color: 'violet', sortOrder: 0 },
  { name: 'Накопления', type: 'savings', icon: 'piggy-bank', color: 'teal', sortOrder: 1 },
  { name: 'Наличные', type: 'cash', icon: 'banknote', color: 'amber', sortOrder: 2 },
];

export const DEFAULT_CATEGORIES: Omit<NewCategory, 'id'>[] = [
  { name: 'Зарплата', kind: 'income', icon: 'arrow-down-to-line', color: 'violet', sortOrder: 0 },
  { name: 'Подработка', kind: 'income', icon: 'laptop', color: 'violet', sortOrder: 1 },
  {
    name: 'Продукты',
    kind: 'expense',
    icon: 'shopping-basket',
    color: 'violet',
    sortOrder: 0,
    monthlyLimit: 1_800_000,
  },
  { name: 'Дом и ЖКХ', kind: 'expense', icon: 'house', color: 'violet', sortOrder: 1, monthlyLimit: 950_000 },
  { name: 'Кафе', kind: 'expense', icon: 'coffee', color: 'violet', sortOrder: 2, monthlyLimit: 700_000 },
  { name: 'Одежда', kind: 'expense', icon: 'shirt', color: 'violet', sortOrder: 3, monthlyLimit: 800_000 },
  { name: 'Транспорт', kind: 'expense', icon: 'bus', color: 'violet', sortOrder: 4, monthlyLimit: 600_000 },
  { name: 'Развлечения', kind: 'expense', icon: 'tv', color: 'violet', sortOrder: 5, monthlyLimit: 600_000 },
  { name: 'Здоровье', kind: 'expense', icon: 'heart', color: 'violet', sortOrder: 6, monthlyLimit: 500_000 },
  { name: 'Подписки', kind: 'expense', icon: 'refresh-cw', color: 'violet', sortOrder: 7, monthlyLimit: 250_000 },
];

/** Счета и категории по умолчанию. Выполняется один раз за жизнь базы; true — если сидировал сейчас. */
export async function seedDefaults(db: Db): Promise<boolean> {
  return db.transaction((tx) => {
    const done = tx.select().from(settings).where(eq(settings.key, SEED_FLAG_KEY)).get();
    if (done) return false;
    tx.insert(accounts)
      .values(DEFAULT_ACCOUNTS.map((a) => ({ ...a, id: newId() })))
      .run();
    tx.insert(categories)
      .values(DEFAULT_CATEGORIES.map((c) => ({ ...c, id: newId() })))
      .run();
    tx.insert(settings)
      .values({ key: SEED_FLAG_KEY, value: JSON.stringify(Date.now()) })
      .run();
    return true;
  });
}
```

- [ ] **Step 8: Запустить — должен пройти**

Run: `npx jest src/db`
Expected: PASS — 4 теста (первый прогон дольше: better-sqlite3 и Drizzle проходят через Babel).

- [ ] **Step 9: Клиент приложения и сборка миграций в бандл**

`src/shared/db/client.ts`:

```ts
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';
import type { Db } from './types';

/** Файл базы приложения. enableChangeListener нужен для useDataVersion. */
export const expoDb = openDatabaseSync('monety.db', { enableChangeListener: true });
expoDb.execSync('PRAGMA foreign_keys = ON;');

/** Типизированный expo-клиент — нужен useMigrations. */
export const expoDrizzle = drizzle(expoDb, { schema });

/** Клиент для запросов: тот же тип Db, что у тестовой базы. */
export const db: Db = expoDrizzle;
```

`babel.config.js`:

```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Миграции Drizzle (drizzle/migrations.js) импортируют .sql как строку
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
```

`metro.config.js` — заменить целиком (добавлена строка `sourceExts.push('sql')`):

```js
const { getDefaultConfig } = require('expo/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);
// Миграции Drizzle импортируются как .sql (см. babel.config.js)
config.resolver.sourceExts.push('sql');

// withUniwindConfig — обязательно внешняя обёртка
module.exports = withUniwindConfig(wrapWithReanimatedMetroConfig(config), {
  cssEntryFile: './global.css',
  dtsFile: './src/uniwind-types.d.ts',
});
```

- [ ] **Step 10: Проверки**

```bash
npm test
npm run typecheck
npm run lint
npx expo export --platform android --output-dir dist
```

Expected: `Tests: 186 passed` (44 + 7 + 47 + 38 + 35 + 11 + 4); typecheck и lint без ошибок; бандл собирается. После правки `babel.config.js` или миграций Metro надо перезапускать с очисткой кэша: `npx expo start -c`.

- [ ] **Step 11: Коммит**

```bash
git add -A
git commit -m "feat: схема SQLite на Drizzle, миграции и сид счетов и категорий"
```

---

### Task 10: Запросы: настройки, операции, балансы счетов

**Files:**
- Create: `src/entities/settings/model/settings.ts`, `src/entities/settings/model/settings.test.ts`, `src/entities/settings/index.ts`
- Create: `src/entities/transaction/model/transactions.ts`, `src/entities/transaction/model/transactions.test.ts`, `src/entities/transaction/index.ts`
- Create: `src/entities/account/model/balances.ts`, `src/entities/account/model/balances.test.ts`, `src/entities/account/index.ts`
- Create: `src/shared/db/test-fixtures.ts` — хелперы только для тестов, лежат в `shared`, чтобы срезы `entities` не импортировали друг друга.

Срезы `entities/*` не импортируют друг друга (FSD). Поэтому тесты `account` кладут операции прямо в таблицу через `insertTestTransaction`, а не через `addTransaction` из среза `transaction`. Снаружи срез открывает только `index.ts`.

**Interfaces:**
- Consumes: `Db`, `createTestDb`, `seedDefaults`, таблицы схемы (задача 9); `newId` (задача 9); `Kopecks` (задача 5); `DateKey`, `isDateKey` (задача 6); `NEAR_THRESHOLD` (задача 2).
- Produces:

```ts
// entities/settings (index.ts)
export interface AppSettings { baseCurrency: 'RUB'; monthStartDay: number; nearThreshold: number }
export const DEFAULT_SETTINGS: AppSettings; // { 'RUB', 1, 0.9 }
export async function getSettings(db: Db): Promise<AppSettings>;
export async function setSetting<K extends keyof AppSettings>(db: Db, key: K, value: AppSettings[K]): Promise<void>; // RangeError на недопустимом
// entities/transaction (index.ts)
export type NewTransaction =
  | { type: 'expense'; amount: Kopecks; fromAccountId: string; categoryId: string; date: DateKey; note?: string }
  | { type: 'income'; amount: Kopecks; toAccountId: string; categoryId: string; date: DateKey; note?: string }
  | { type: 'transfer'; amount: Kopecks; toAmount?: Kopecks; fromAccountId: string; toAccountId: string; date: DateKey; note?: string };
export async function addTransaction(db: Db, tx: NewTransaction): Promise<string>; // id; RangeError на сумме ≤ 0 / нецелой, кривой дате, from === to
export async function softDeleteTransaction(db: Db, id: string): Promise<void>;
// entities/account (index.ts)
export async function getAccountBalances(db: Db): Promise<Record<string, Kopecks>>;
// shared/db/test-fixtures.ts (только тесты)
export async function seededIds(db: Db): Promise<{ account: Record<string, string>; category: Record<string, string> }>;
export function insertTestTransaction(db: Db, tx: Omit<typeof transactions.$inferInsert, 'id'>): string; // прямая вставка, возвращает id
```

- [ ] **Step 1: Хелперы для тестов** — `src/shared/db/test-fixtures.ts`:

```ts
import { newId } from '@/shared/lib/id';

import { accounts, categories, transactions } from './schema';
import { seedDefaults } from './seed';
import type { Db } from './types';

/** id счетов и категорий сида по имени — для тестов запросов. */
export async function seededIds(
  db: Db,
): Promise<{ account: Record<string, string>; category: Record<string, string> }> {
  await seedDefaults(db);
  const account = Object.fromEntries((await db.select().from(accounts)).map((a) => [a.name, a.id]));
  const category = Object.fromEntries((await db.select().from(categories)).map((c) => [c.name, c.id]));
  return { account, category };
}

/** Запись операции напрямую в таблицу, минуя сущность transaction: тестам других срезов нельзя её импортировать. */
export function insertTestTransaction(db: Db, tx: Omit<typeof transactions.$inferInsert, 'id'>): string {
  const id = newId();
  db.insert(transactions)
    .values({ ...tx, id })
    .run();
  return id;
}
```

- [ ] **Step 2: Написать падающие тесты**

`src/entities/settings/model/settings.test.ts`:

```ts
import { settings } from '@/shared/db/schema';
import { createTestDb } from '@/shared/db/test-db';

import { DEFAULT_SETTINGS, getSettings, setSetting } from './settings';

describe('settings', () => {
  it('пустая база → значения по умолчанию', async () => {
    expect(await getSettings(createTestDb())).toEqual(DEFAULT_SETTINGS);
  });

  it('setSetting сохраняет и перезаписывает', async () => {
    const db = createTestDb();
    await setSetting(db, 'monthStartDay', 10);
    await setSetting(db, 'monthStartDay', 25);
    expect((await getSettings(db)).monthStartDay).toBe(25);
    expect(await db.$count(settings)).toBe(1);
  });

  it('setSetting бросает на недопустимом значении', async () => {
    const db = createTestDb();
    await expect(setSetting(db, 'monthStartDay', 29)).rejects.toThrow(RangeError);
    await expect(setSetting(db, 'nearThreshold', 0)).rejects.toThrow(RangeError);
  });

  it('битый JSON и чужие ключи не ломают чтение', async () => {
    const db = createTestDb();
    await db.insert(settings).values([
      { key: 'monthStartDay', value: '{oops' },
      { key: 'nearThreshold', value: '5' },
      { key: 'toString', value: '"x"' },
    ]);
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });
});
```

`src/entities/transaction/model/transactions.test.ts`:

```ts
import { eq } from 'drizzle-orm';

import { transactions } from '@/shared/db/schema';
import { createTestDb } from '@/shared/db/test-db';
import { seededIds } from '@/shared/db/test-fixtures';

import { addTransaction, softDeleteTransaction } from './transactions';

describe('addTransaction', () => {
  it('записывает расход и возвращает id', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    const id = await addTransaction(db, {
      type: 'expense',
      amount: 124000,
      fromAccountId: account['Основная']!,
      categoryId: category['Продукты']!,
      date: '2026-10-15',
      note: '  Пятёрочка ',
    });
    const row = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(row).toMatchObject({
      type: 'expense',
      amount: 124000,
      toAccountId: null,
      note: 'Пятёрочка',
      deletedAt: null,
    });
  });

  it.each([0, -100, 12.5, Number.NaN])('бросает на сумме %p', async (amount) => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    await expect(
      addTransaction(db, {
        type: 'expense',
        amount,
        fromAccountId: account['Основная']!,
        categoryId: category['Кафе']!,
        date: '2026-10-15',
      }),
    ).rejects.toThrow(RangeError);
  });

  it('бросает на переводе на тот же счёт и на кривой дате', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    const main = account['Основная']!;
    await expect(
      addTransaction(db, { type: 'transfer', amount: 100, fromAccountId: main, toAccountId: main, date: '2026-10-15' }),
    ).rejects.toThrow(RangeError);
    await expect(
      addTransaction(db, {
        type: 'income',
        amount: 100,
        toAccountId: main,
        categoryId: category['Зарплата']!,
        date: '2026-02-30',
      }),
    ).rejects.toThrow(RangeError);
  });

  it('несуществующий счёт отклоняет внешний ключ', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await expect(
      addTransaction(db, {
        type: 'expense',
        amount: 100,
        fromAccountId: 'нет-такого',
        categoryId: category['Кафе']!,
        date: '2026-10-15',
      }),
    ).rejects.toThrow();
  });

  it('softDeleteTransaction ставит deletedAt', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    const id = await addTransaction(db, {
      type: 'expense',
      amount: 100,
      fromAccountId: account['Наличные']!,
      categoryId: category['Кафе']!,
      date: '2026-10-15',
    });
    await softDeleteTransaction(db, id);
    const row = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(row?.deletedAt).toEqual(expect.any(Number));
  });
});
```

`src/entities/account/model/balances.test.ts`:

```ts
import { eq } from 'drizzle-orm';

import { accounts } from '@/shared/db/schema';
import { createTestDb } from '@/shared/db/test-db';
import { insertTestTransaction, seededIds } from '@/shared/db/test-fixtures';

import { getAccountBalances } from './balances';

describe('getAccountBalances', () => {
  it('без операций — начальные остатки (по умолчанию 0)', async () => {
    const db = createTestDb();
    const { account } = await seededIds(db);
    await db.update(accounts).set({ initialBalance: 50000 }).where(eq(accounts.id, account['Наличные']!));
    expect(await getAccountBalances(db)).toEqual({
      [account['Основная']!]: 0,
      [account['Накопления']!]: 0,
      [account['Наличные']!]: 50000,
    });
  });

  it('доход, расход, перевод с toAmount, удалённая операция', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    const main = account['Основная']!;
    const savings = account['Накопления']!;
    const date = '2026-10-15';
    insertTestTransaction(db, {
      type: 'income',
      amount: 10_000_000,
      toAccountId: main,
      categoryId: category['Зарплата']!,
      date,
    });
    insertTestTransaction(db, {
      type: 'expense',
      amount: 124000,
      fromAccountId: main,
      categoryId: category['Продукты']!,
      date,
    });
    insertTestTransaction(db, {
      type: 'transfer',
      amount: 1_000_000,
      toAmount: 990_000,
      fromAccountId: main,
      toAccountId: savings,
      date,
    });
    insertTestTransaction(db, {
      type: 'expense',
      amount: 500000,
      fromAccountId: main,
      categoryId: category['Кафе']!,
      date,
      deletedAt: Date.now(),
    });

    const balances = await getAccountBalances(db);
    expect(balances[main]).toBe(10_000_000 - 124000 - 1_000_000);
    expect(balances[savings]).toBe(990_000);
  });
});
```

- [ ] **Step 3: Запустить — должны упасть**

Run: `npx jest src/entities`
Expected: FAIL — три набора с `Cannot find module './settings'`, `'./transactions'`, `'./balances'`.

- [ ] **Step 4: Настройки** — `src/entities/settings/model/settings.ts`:

```ts
import { settings } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { NEAR_THRESHOLD } from '@/shared/theme/tokens';

export interface AppSettings {
  baseCurrency: 'RUB';
  /** День начала периода, 1–28. */
  monthStartDay: number;
  /** Доля потраченного, с которой категория «почти» исчерпана, (0; 1]. */
  nearThreshold: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  baseCurrency: 'RUB',
  monthStartDay: 1,
  nearThreshold: NEAR_THRESHOLD,
};

const isValid: { [K in keyof AppSettings]: (v: unknown) => v is AppSettings[K] } = {
  baseCurrency: (v): v is 'RUB' => v === 'RUB',
  monthStartDay: (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 28,
  nearThreshold: (v): v is number => typeof v === 'number' && v > 0 && v <= 1,
};

function isSettingKey(key: string): key is keyof AppSettings {
  return Object.hasOwn(isValid, key);
}

/** Настройки из таблицы settings; битое или неизвестное значение заменяется значением по умолчанию. */
export async function getSettings(db: Db): Promise<AppSettings> {
  const rows = await db.select().from(settings);
  const result: AppSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (!isSettingKey(row.key)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.value);
    } catch {
      continue;
    }
    if (isValid[row.key](parsed)) Object.assign(result, { [row.key]: parsed });
  }
  return result;
}

export async function setSetting<K extends keyof AppSettings>(db: Db, key: K, value: AppSettings[K]): Promise<void> {
  if (!isValid[key](value)) {
    throw new RangeError(`Недопустимое значение настройки ${key}: ${String(value)}`);
  }
  const json = JSON.stringify(value);
  await db
    .insert(settings)
    .values({ key, value: json })
    .onConflictDoUpdate({ target: settings.key, set: { value: json, updatedAt: Date.now() } });
}
```

- [ ] **Step 5: Операции** — `src/entities/transaction/model/transactions.ts`:

```ts
import { eq } from 'drizzle-orm';

import { transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { newId } from '@/shared/lib/id';
import type { Kopecks } from '@/shared/lib/money';
import { type DateKey, isDateKey } from '@/shared/lib/period';

export type NewTransaction =
  | { type: 'expense'; amount: Kopecks; fromAccountId: string; categoryId: string; date: DateKey; note?: string }
  | { type: 'income'; amount: Kopecks; toAccountId: string; categoryId: string; date: DateKey; note?: string }
  | {
      type: 'transfer';
      amount: Kopecks;
      /** Сколько зачислено на счёт-получатель, если отличается от списанного. */
      toAmount?: Kopecks;
      fromAccountId: string;
      toAccountId: string;
      date: DateKey;
      note?: string;
    };

function assertPositiveKopecks(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${field}: нужна положительная сумма в целых копейках, получено ${value}`);
  }
}

/** Записывает операцию и возвращает её id. Бросает RangeError на некорректной сумме, дате или переводе на тот же счёт. */
export async function addTransaction(db: Db, tx: NewTransaction): Promise<string> {
  assertPositiveKopecks(tx.amount, 'amount');
  if (!isDateKey(tx.date)) throw new RangeError(`Некорректная дата операции: ${tx.date}`);
  const id = newId();
  const base = { id, type: tx.type, amount: tx.amount, date: tx.date, note: tx.note?.trim() || null };

  if (tx.type === 'expense') {
    await db.insert(transactions).values({ ...base, fromAccountId: tx.fromAccountId, categoryId: tx.categoryId });
  } else if (tx.type === 'income') {
    await db.insert(transactions).values({ ...base, toAccountId: tx.toAccountId, categoryId: tx.categoryId });
  } else {
    if (tx.fromAccountId === tx.toAccountId) throw new RangeError('Перевод на тот же счёт');
    if (tx.toAmount !== undefined) assertPositiveKopecks(tx.toAmount, 'toAmount');
    await db.insert(transactions).values({
      ...base,
      fromAccountId: tx.fromAccountId,
      toAccountId: tx.toAccountId,
      toAmount: tx.toAmount ?? null,
    });
  }
  return id;
}

/** Мягкое удаление: операция остаётся в базе, но не учитывается ни в балансах, ни в тратах. */
export async function softDeleteTransaction(db: Db, id: string): Promise<void> {
  await db.update(transactions).set({ deletedAt: Date.now() }).where(eq(transactions.id, id));
}
```

- [ ] **Step 6: Балансы** — `src/entities/account/model/balances.ts`:

```ts
import { and, isNotNull, isNull, sql } from 'drizzle-orm';

import { accounts, transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import type { Kopecks } from '@/shared/lib/money';

/** Баланс каждого счёта: initialBalance + входящие − исходящие, без удалённых операций. */
export async function getAccountBalances(db: Db): Promise<Record<string, Kopecks>> {
  const rows = await db.select({ id: accounts.id, initial: accounts.initialBalance }).from(accounts);
  const incoming = await db
    .select({
      accountId: transactions.toAccountId,
      total: sql<number>`sum(coalesce(${transactions.toAmount}, ${transactions.amount}))`,
    })
    .from(transactions)
    .where(and(isNull(transactions.deletedAt), isNotNull(transactions.toAccountId)))
    .groupBy(transactions.toAccountId);
  const outgoing = await db
    .select({ accountId: transactions.fromAccountId, total: sql<number>`sum(${transactions.amount})` })
    .from(transactions)
    .where(and(isNull(transactions.deletedAt), isNotNull(transactions.fromAccountId)))
    .groupBy(transactions.fromAccountId);

  const balances: Record<string, Kopecks> = {};
  for (const row of rows) balances[row.id] = row.initial;
  for (const row of incoming) if (row.accountId) balances[row.accountId] = (balances[row.accountId] ?? 0) + row.total;
  for (const row of outgoing) if (row.accountId) balances[row.accountId] = (balances[row.accountId] ?? 0) - row.total;
  return balances;
}
```

- [ ] **Step 7: Публичный API срезов** — по одному `index.ts` на срез:

`src/entities/settings/index.ts`:

```ts
export { type AppSettings, DEFAULT_SETTINGS, getSettings, setSetting } from './model/settings';
```

`src/entities/transaction/index.ts`:

```ts
export { addTransaction, type NewTransaction, softDeleteTransaction } from './model/transactions';
```

`src/entities/account/index.ts`:

```ts
export { getAccountBalances } from './model/balances';
```

- [ ] **Step 8: Запустить — должны пройти**

Run: `npx jest src/entities`
Expected: PASS — 14 тестов (settings 4, transactions 8, balances 2).

- [ ] **Step 9: Проверки и коммит** (`npm test` — всего 200 тестов, `npm run lint` проверяет и границы слоёв)

```bash
npm test && npm run typecheck && npm run lint
git add -A
git commit -m "feat: настройки, запись и удаление операций, балансы счетов"
```

---

### Task 11: Сводка бюджета периода и демо-данные макета

**Files:**
- Create: `src/entities/budget/model/overview.ts`, `src/entities/budget/model/overview.test.ts`, `src/entities/budget/index.ts`
- Create: `src/shared/db/demo.ts`, `src/entities/account/model/balances.demo.test.ts`

Срез `budget` не импортирует `settings` и `transaction` (соседние срезы слоя): настройки приходят параметром `BudgetSettings` — структурно это подмножество `AppSettings`. Тесты кладут операции через `insertTestTransaction`.

**Interfaces:**
- Consumes: `computeCategoryMonths` (задача 8); `divideKopecks` (задача 5); `periodOf`, `periodRange`, `daysLeftInPeriod`, `addDays`, `shiftPeriod` (задача 6); `AppSettings`, `getSettings`, `addTransaction`, `softDeleteTransaction`, `getAccountBalances`, `seededIds` (задача 10); `seedDefaults`, `DEFAULT_CATEGORIES` (задача 9).
- Produces:

```ts
// entities/budget/model/overview.ts (реэкспортируется из index.ts)
export interface BudgetSettings { monthStartDay: number; nearThreshold: number } // структурно подмножество AppSettings
export type TileState = 'normal' | 'near' | 'over';
export interface BudgetRow { categoryId: string; name: string; icon: string; hasLimit: boolean; limit: Kopecks; carryIn: Kopecks; available: Kopecks; spent: Kopecks; remaining: Kopecks; state: TileState }
export interface BudgetOverview { period: PeriodKey; startDay: number; daysLeft: number; rows: BudgetRow[]; totalAvailable: Kopecks; totalCarry: Kopecks; totalSpent: Kopecks; totalRemaining: Kopecks; perDay: Kopecks }
export function tileState(available: Kopecks, spent: Kopecks, nearThreshold: number): TileState;
export async function getBudgetOverview(db: Db, today: DateKey, settings: BudgetSettings): Promise<BudgetOverview>;
// shared/db/demo.ts (только разработка)
export async function seedDemo(db: Db, today: DateKey): Promise<void>;
```

Итоги (`total*`, `perDay`) — только по категориям с лимитом; `perDay = max(0, divideKopecks(totalRemaining, daysLeft))`. Период траты в SQL — `strftime('%Y-%m', date, '-(startDay−1) days')`, это то же, что `periodOf()`. Демо — таблица в спеке, раздел «Демо-данные».

- [ ] **Step 1: Написать падающий тест** — `src/entities/budget/model/overview.test.ts`:

```ts
import { eq } from 'drizzle-orm';

import { seedDemo } from '@/shared/db/demo';
import { categories, limitOverrides, transactions } from '@/shared/db/schema';
import { createTestDb } from '@/shared/db/test-db';
import { insertTestTransaction, seededIds } from '@/shared/db/test-fixtures';

import { type BudgetSettings, getBudgetOverview, tileState } from './overview';

const TODAY = '2026-10-15';
const SETTINGS: BudgetSettings = { monthStartDay: 1, nearThreshold: 0.9 };

async function demoOverview() {
  const db = createTestDb();
  await seedDemo(db, TODAY);
  const overview = await getBudgetOverview(db, TODAY, SETTINGS);
  const row = (name: string) => overview.rows.find((r) => r.name === name)!;
  return { db, overview, row };
}

describe('getBudgetOverview на демо-данных макета C', () => {
  it('шапка: осталось 22 390 ₽, перенос 2 500 ₽, 17 дней, по 1 317 ₽', async () => {
    const { overview } = await demoOverview();
    expect(overview).toMatchObject({
      period: '2026-10',
      daysLeft: 17,
      totalAvailable: 6_450_000,
      totalCarry: 250_000,
      totalSpent: 4_211_000,
      totalRemaining: 2_239_000,
      perDay: 131_705,
    });
  });

  it('плитки в порядке сида с остатками и состояниями из макета', async () => {
    const { overview } = await demoOverview();
    expect(overview.rows.map((r) => [r.name, r.remaining, r.state])).toEqual([
      ['Продукты', 676_000, 'normal'],
      ['Дом и ЖКХ', 38_000, 'near'],
      ['Кафе', -86_000, 'over'],
      ['Одежда', 280_000, 'normal'],
      ['Транспорт', 259_000, 'normal'],
      ['Развлечения', 456_000, 'normal'],
      ['Здоровье', 600_000, 'normal'],
      ['Подписки', 16_000, 'near'],
    ]);
  });

  it('перенос: Развлечения +700, Здоровье +1 800 (доступно 6 800)', async () => {
    const { row } = await demoOverview();
    expect(row('Развлечения')).toMatchObject({ limit: 600_000, carryIn: 70_000, available: 670_000, spent: 214_000 });
    expect(row('Здоровье')).toMatchObject({ limit: 500_000, carryIn: 180_000, available: 680_000, spent: 80_000 });
  });

  it('повторная загрузка демо даёт ту же картину', async () => {
    const { db, overview } = await demoOverview();
    await seedDemo(db, TODAY);
    expect(await getBudgetOverview(db, TODAY, SETTINGS)).toEqual(overview);
  });

  it('удалённая трата не входит в spent', async () => {
    const { db } = await demoOverview();
    const { account, category } = await seededIds(db);
    insertTestTransaction(db, {
      type: 'expense',
      amount: 50_000,
      fromAccountId: account['Основная']!,
      categoryId: category['Продукты']!,
      date: TODAY,
      deletedAt: Date.now(),
    });
    const overview = await getBudgetOverview(db, TODAY, SETTINGS);
    expect(overview.rows.find((r) => r.name === 'Продукты')!.spent).toBe(1_124_000);
  });
});

describe('getBudgetOverview — периоды и лимиты', () => {
  it('начало месяца 10-го: трата 5-го относится к прошлому периоду', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    const base = { type: 'expense' as const, fromAccountId: account['Основная']!, categoryId: category['Кафе']! };
    insertTestTransaction(db, { ...base, amount: 100_000, date: '2026-10-05' });
    insertTestTransaction(db, { ...base, amount: 30_000, date: '2026-10-12' });
    const overview = await getBudgetOverview(db, TODAY, { ...SETTINGS, monthStartDay: 10 });
    expect(overview.period).toBe('2026-10');
    expect(overview.daysLeft).toBe(26);
    expect(overview.rows.find((r) => r.name === 'Кафе')!.spent).toBe(30_000);
  });

  it('перенос при начале месяца 10-го считает траты по периодам, а не по календарю', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    await db
      .update(categories)
      .set({ carryMode: 'surplus', carryStart: '2026-09' })
      .where(eq(categories.id, category['Кафе']!));
    // 2026-10-05 — ещё сентябрьский период (10 сен – 9 окт): лимит 7 000, потрачено 1 000 → +6 000
    insertTestTransaction(db, {
      type: 'expense',
      amount: 100_000,
      fromAccountId: account['Основная']!,
      categoryId: category['Кафе']!,
      date: '2026-10-05',
    });
    const overview = await getBudgetOverview(db, TODAY, { ...SETTINGS, monthStartDay: 10 });
    expect(overview.rows.find((r) => r.name === 'Кафе')).toMatchObject({
      carryIn: 600_000,
      available: 1_300_000,
      spent: 0,
    });
  });

  it('переопределение лимита на текущий период', async () => {
    const db = createTestDb();
    const { category } = await seededIds(db);
    await db.insert(limitOverrides).values({ categoryId: category['Одежда']!, period: '2026-10', amount: 1_500_000 });
    const overview = await getBudgetOverview(db, TODAY, SETTINGS);
    expect(overview.rows.find((r) => r.name === 'Одежда')).toMatchObject({ limit: 1_500_000, available: 1_500_000 });
  });

  it('категория без лимита и архивная не входят в итоги', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    await db.update(categories).set({ monthlyLimit: null }).where(eq(categories.id, category['Подписки']!));
    await db.update(categories).set({ archived: true }).where(eq(categories.id, category['Одежда']!));
    insertTestTransaction(db, {
      type: 'expense',
      amount: 99_000,
      fromAccountId: account['Основная']!,
      categoryId: category['Подписки']!,
      date: TODAY,
    });
    const overview = await getBudgetOverview(db, TODAY, SETTINGS);
    expect(overview.rows.map((r) => r.name)).not.toContain('Одежда');
    expect(overview.rows.find((r) => r.name === 'Подписки')).toMatchObject({
      hasLimit: false,
      spent: 99_000,
      state: 'normal',
    });
    expect(overview.totalSpent).toBe(0);
    expect(overview.totalAvailable).toBe(6_200_000 - 800_000 - 250_000);
  });

  it('перерасход по всем категориям: perDay не уходит в минус', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    insertTestTransaction(db, {
      type: 'expense',
      amount: 9_000_000,
      fromAccountId: account['Основная']!,
      categoryId: category['Кафе']!,
      date: TODAY,
    });
    const overview = await getBudgetOverview(db, TODAY, SETTINGS);
    expect(overview.totalRemaining).toBeLessThan(0);
    expect(overview.perDay).toBe(0);
  });

  it('доходы и переводы не считаются тратами', async () => {
    const db = createTestDb();
    const { account, category } = await seededIds(db);
    insertTestTransaction(db, {
      type: 'income',
      amount: 500_000,
      toAccountId: account['Основная']!,
      categoryId: category['Зарплата']!,
      date: TODAY,
    });
    insertTestTransaction(db, {
      type: 'transfer',
      amount: 500_000,
      fromAccountId: account['Основная']!,
      toAccountId: account['Наличные']!,
      date: TODAY,
    });
    expect((await getBudgetOverview(db, TODAY, SETTINGS)).totalSpent).toBe(0);
    expect(await db.$count(transactions)).toBe(2);
  });
});

describe('tileState', () => {
  it.each([
    [100_000, 0, 'normal'],
    [100_000, 89_999, 'normal'],
    [100_000, 90_000, 'near'],
    [100_000, 100_000, 'near'],
    [100_000, 100_001, 'over'],
    [0, 0, 'normal'],
    [0, 1, 'over'],
    [-5_000, 0, 'over'],
  ])('available %p, spent %p → %p', (available, spent, expected) => {
    expect(tileState(available, spent, 0.9)).toBe(expected);
  });
});
```

- [ ] **Step 2: Запустить — должен упасть**

Run: `npx jest src/entities/budget`
Expected: FAIL — `Cannot find module '@/shared/db/demo'`.

- [ ] **Step 3: Сводка** — `src/entities/budget/model/overview.ts`:

```ts
import { and, asc, eq, isNull, lt, sql } from 'drizzle-orm';

import { categories, limitOverrides, transactions } from '@/shared/db/schema';
import type { Db } from '@/shared/db/types';
import { computeCategoryMonths } from '@/shared/lib/carry';
import { divideKopecks, type Kopecks } from '@/shared/lib/money';
import { type DateKey, daysLeftInPeriod, type PeriodKey, periodOf, periodRange } from '@/shared/lib/period';

export type TileState = 'normal' | 'near' | 'over';

/** Нужная сводке часть настроек. Структурно совместима с AppSettings из entities/settings: срезы одного слоя друг друга не импортируют. */
export interface BudgetSettings {
  monthStartDay: number;
  nearThreshold: number;
}

export interface BudgetRow {
  categoryId: string;
  name: string;
  icon: string;
  hasLimit: boolean;
  limit: Kopecks;
  carryIn: Kopecks;
  available: Kopecks;
  spent: Kopecks;
  remaining: Kopecks;
  state: TileState;
}

export interface BudgetOverview {
  period: PeriodKey;
  startDay: number;
  daysLeft: number;
  rows: BudgetRow[];
  /** Итоги — только по категориям с лимитом. */
  totalAvailable: Kopecks;
  totalCarry: Kopecks;
  totalSpent: Kopecks;
  totalRemaining: Kopecks;
  perDay: Kopecks;
}

export function tileState(available: Kopecks, spent: Kopecks, nearThreshold: number): TileState {
  if (spent > available) return 'over';
  if (available > 0 && spent / available >= nearThreshold) return 'near';
  return 'normal';
}

export async function getBudgetOverview(db: Db, today: DateKey, settings: BudgetSettings): Promise<BudgetOverview> {
  const startDay = settings.monthStartDay;
  const period = periodOf(today, startDay);
  const { endExclusive } = periodRange(period, startDay);

  const cats = await db
    .select()
    .from(categories)
    .where(and(eq(categories.kind, 'expense'), eq(categories.archived, false)))
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  // Тот же период, что periodOf(): сдвиг даты назад на (startDay − 1) дней даёт месяц периода.
  const periodOfDate = sql<string>`strftime('%Y-%m', ${transactions.date}, ${`-${startDay - 1} days`})`;
  const spentRows = await db
    .select({
      categoryId: transactions.categoryId,
      period: periodOfDate,
      total: sql<number>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .where(and(eq(transactions.type, 'expense'), isNull(transactions.deletedAt), lt(transactions.date, endExclusive)))
    .groupBy(transactions.categoryId, periodOfDate);
  const overrideRows = await db.select().from(limitOverrides);

  const spentByCategory = new Map<string, Record<PeriodKey, Kopecks>>();
  for (const row of spentRows) {
    if (!row.categoryId) continue;
    const map = spentByCategory.get(row.categoryId) ?? {};
    map[row.period] = row.total;
    spentByCategory.set(row.categoryId, map);
  }
  const overridesByCategory = new Map<string, Record<PeriodKey, Kopecks>>();
  for (const row of overrideRows) {
    const map = overridesByCategory.get(row.categoryId) ?? {};
    map[row.period] = row.amount;
    overridesByCategory.set(row.categoryId, map);
  }

  const rows: BudgetRow[] = cats.map((c) => {
    const overrides = overridesByCategory.get(c.id) ?? {};
    const months = computeCategoryMonths(
      {
        monthlyLimit: c.monthlyLimit,
        carryMode: c.carryMode,
        carryStart: c.carryStart,
        overrides,
        spent: spentByCategory.get(c.id) ?? {},
      },
      period,
    );
    const month = months[months.length - 1]!;
    const hasLimit = c.monthlyLimit !== null || overrides[period] !== undefined;
    return {
      categoryId: c.id,
      name: c.name,
      icon: c.icon,
      hasLimit,
      limit: month.limit,
      carryIn: month.carryIn,
      available: month.available,
      spent: month.spent,
      remaining: month.closing,
      state: hasLimit ? tileState(month.available, month.spent, settings.nearThreshold) : 'normal',
    };
  });

  const limited = rows.filter((r) => r.hasLimit);
  const sum = (pick: (r: BudgetRow) => Kopecks) => limited.reduce((acc, r) => acc + pick(r), 0);
  const daysLeft = daysLeftInPeriod(today, startDay);
  const totalRemaining = sum((r) => r.remaining);
  return {
    period,
    startDay,
    daysLeft,
    rows,
    totalAvailable: sum((r) => r.available),
    totalCarry: sum((r) => r.carryIn),
    totalSpent: sum((r) => r.spent),
    totalRemaining,
    perDay: Math.max(0, divideKopecks(totalRemaining, daysLeft)),
  };
}
```

- [ ] **Step 4: Демо-данные** — `src/shared/db/demo.ts`:

```ts
import { eq } from 'drizzle-orm';

import { newId } from '@/shared/lib/id';
import { addDays, type DateKey, periodOf, periodRange, shiftPeriod } from '@/shared/lib/period';

import { accounts, categories, limitOverrides, settings, transactions, transactionTags } from './schema';
import { DEFAULT_CATEGORIES, seedDefaults } from './seed';
import type { Db } from './types';

type NewTransactionRow = typeof transactions.$inferInsert;

/**
 * Данные главного экрана макета C («Монеты — варианты дизайна», C-main): осталось 22 390 ₽,
 * перенос 700 (Развлечения) и 1 800 (Здоровье), счета 48 215 / 12 640 / 3 500 ₽.
 * Стирает операции и переопределения лимитов, ставит начало месяца на 1-е. Только для разработки.
 */
export async function seedDemo(db: Db, today: DateKey): Promise<void> {
  await seedDefaults(db);
  const current = periodOf(today, 1);
  const startOf = (monthsAgo: number) => periodRange(shiftPeriod(current, -monthsAgo), 1).start;
  /** День текущего периода, но не позже сегодня. */
  const now = (offset: number) => {
    const day = addDays(startOf(0), offset);
    return day > today ? today : day;
  };
  const ago = (monthsAgo: number, offset: number) => addDays(startOf(monthsAgo), offset);

  db.transaction((tx) => {
    const accountId = Object.fromEntries(
      tx
        .select()
        .from(accounts)
        .all()
        .map((a) => [a.name, a.id]),
    );
    const categoryId = Object.fromEntries(
      tx
        .select()
        .from(categories)
        .all()
        .map((c) => [c.name, c.id]),
    );
    const acc = (name: string) => {
      const id = accountId[name];
      if (!id) throw new Error(`Демо-данные: нет счёта «${name}»`);
      return id;
    };
    const cat = (name: string) => {
      const id = categoryId[name];
      if (!id) throw new Error(`Демо-данные: нет категории «${name}»`);
      return id;
    };

    tx.delete(transactionTags).run();
    tx.delete(transactions).run();
    tx.delete(limitOverrides).run();

    for (const c of DEFAULT_CATEGORIES) {
      tx.update(categories)
        .set({ monthlyLimit: c.monthlyLimit ?? null, carryMode: 'none', carryStart: null })
        .where(eq(categories.id, cat(c.name)))
        .run();
    }
    tx.update(categories)
      .set({ carryMode: 'surplus', carryStart: shiftPeriod(current, -1) })
      .where(eq(categories.id, cat('Развлечения')))
      .run();
    tx.update(categories)
      .set({ carryMode: 'surplus', carryStart: shiftPeriod(current, -2) })
      .where(eq(categories.id, cat('Здоровье')))
      .run();

    tx.update(accounts)
      .set({ initialBalance: 1_232_500 })
      .where(eq(accounts.id, acc('Основная')))
      .run();
    tx.update(accounts)
      .set({ initialBalance: 264_000 })
      .where(eq(accounts.id, acc('Накопления')))
      .run();
    tx.update(accounts)
      .set({ initialBalance: 0 })
      .where(eq(accounts.id, acc('Наличные')))
      .run();

    tx.insert(settings)
      .values({ key: 'monthStartDay', value: '1' })
      .onConflictDoUpdate({ target: settings.key, set: { value: '1', updatedAt: Date.now() } })
      .run();

    const main = acc('Основная');
    const expense = (category: string, rub: number, date: DateKey, from = main): NewTransactionRow => ({
      id: newId(),
      type: 'expense',
      amount: rub * 100,
      fromAccountId: from,
      categoryId: cat(category),
      date,
    });
    const income = (category: string, rub: number, date: DateKey): NewTransactionRow => ({
      id: newId(),
      type: 'income',
      amount: rub * 100,
      toAccountId: main,
      categoryId: cat(category),
      date,
    });
    const transfer = (to: string, rub: number, date: DateKey): NewTransactionRow => ({
      id: newId(),
      type: 'transfer',
      amount: rub * 100,
      fromAccountId: main,
      toAccountId: acc(to),
      date,
    });

    tx.insert(transactions)
      .values([
        // два месяца назад: «Здоровье» 4 400 из 5 000 → +600
        expense('Здоровье', 4400, ago(2, 9)),
        // прошлый месяц: «Развлечения» 5 300 из 6 000 → +700; «Здоровье» 3 800 из 5 600 → +1 800
        income('Зарплата', 45000, ago(1, 0)),
        expense('Развлечения', 5300, ago(1, 12)),
        expense('Здоровье', 3800, ago(1, 20)),
        // текущий месяц
        income('Зарплата', 45000, now(0)),
        income('Подработка', 15000, now(9)),
        transfer('Накопления', 10000, now(1)),
        transfer('Наличные', 5000, now(2)),
        expense('Продукты', 3640, now(1)),
        expense('Продукты', 4200, now(6)),
        expense('Продукты', 3400, now(13)),
        expense('Дом и ЖКХ', 9120, now(4)),
        expense('Кафе', 1500, now(5), acc('Наличные')),
        expense('Кафе', 6360, now(11)),
        expense('Одежда', 5200, now(8)),
        expense('Транспорт', 3410, now(3)),
        expense('Развлечения', 2140, now(7)),
        expense('Здоровье', 800, now(10)),
        expense('Подписки', 2340, now(2)),
      ])
      .run();
  });
}
```

- [ ] **Step 5: Публичный API среза и тест балансов демо**

`src/entities/budget/index.ts`:

```ts
export {
  type BudgetOverview,
  type BudgetRow,
  type BudgetSettings,
  getBudgetOverview,
  type TileState,
  tileState,
} from './model/overview';
```

`src/entities/account/model/balances.demo.test.ts` (балансы демо-данных как в лотке макета; лежит здесь, потому что проверяет `getAccountBalances`, а `demo.ts` появился только сейчас):

```ts
import { seedDemo } from '@/shared/db/demo';
import { createTestDb } from '@/shared/db/test-db';
import { seededIds } from '@/shared/db/test-fixtures';

import { getAccountBalances } from './balances';

it('балансы демо-данных — как в лотке макета', async () => {
  const db = createTestDb();
  await seedDemo(db, '2026-10-15');
  const { account } = await seededIds(db);
  const balances = await getAccountBalances(db);
  expect(balances[account['Основная']!]).toBe(4_821_500);
  expect(balances[account['Накопления']!]).toBe(1_264_000);
  expect(balances[account['Наличные']!]).toBe(350_000);
});
```

- [ ] **Step 6: Запустить — должен пройти**

Run: `npx jest src/entities/budget`
Run: `npx jest src/entities`
Expected: PASS — 20 тестов в `budget` (19) и `balances.demo` (1). Если не сходится `totalRemaining`, сначала сверьте суммы в `seedDemo` с таблицей в спеке: остатки всех восьми категорий в сумме дают 22 390 ₽.

- [ ] **Step 7: Проверки и коммит**

```bash
npm test && npm run typecheck && npm run lint
git add -A
git commit -m "feat: сводка бюджета периода с переносом и демо-данные макета C"
```

---

### Task 12: Подключение базы в приложении и страница «Бюджет»

**Files:**
- Create: `src/shared/db/useDataVersion.ts`
- Create: `src/application/DatabaseGate.tsx`, `src/application/index.ts`
- Create: `src/widgets/budget-summary/model/useBudgetOverview.ts`, `src/widgets/budget-summary/ui/BudgetSummary.tsx`, `src/widgets/budget-summary/index.ts`
- Modify: `src/pages/budget/ui/BudgetPage.tsx`, `src/pages/more/ui/MorePage.tsx`, `src/app/_layout.tsx`

Слои (сверху вниз): `app` (маршруты) → `application` → `pages` → `widgets` → `entities` → `shared`. Маршруты `src/app/(tabs)/*` не меняются: они уже реэкспортируют страницы (задача 4).

**Interfaces:**
- Consumes: `db`, `expoDrizzle` (`@/shared/db/client`), `seedDefaults` (`@/shared/db/seed`), `seedDemo` (`@/shared/db/demo`) — задачи 9 и 11; `getBudgetOverview`, `BudgetOverview`, `BudgetRow` из `@/entities/budget`, `getSettings` из `@/entities/settings` — задачи 10 и 11; `formatMoney` (задача 5), `periodTitle`, `monthNameGenitive`, `shiftPeriod`, `toDateKey` (задача 6), `AppText`, `Screen`, `PlaceholderScreen`, `useTokens`, `radii` (`@/shared/*`, задачи 2–3).
- Produces: `useDataVersion(): number` (`shared/db`) — растёт после изменений базы (пачкой раз в 50 мс) и при возврате приложения на передний план; `DatabaseGate({ children })` (`@/application`) — миграции и сид до рендера детей, экран ошибки при сбое; `useBudgetOverview(): { overview: BudgetOverview | null; error: Error | null }` и `BudgetSummary({ overview })` (`@/widgets/budget-summary`).

Здесь собирается всё, что раньше нельзя было связать без нарушения границ слоёв: два среза `entities` (`settings`, `budget`) объединяет вышестоящий виджет, а запуск базы и сида — слой `application`. Логика под ними покрыта тестами задач 5–11, поэтому здесь проверка — typecheck, lint (границы слоёв), бандл и устройство.

- [ ] **Step 1: Счётчик изменений базы** — `src/shared/db/useDataVersion.ts`:

```ts
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Счётчик, который растёт после изменений в базе (пачкой, раз в 50 мс) и при возврате приложения
 * на передний план (могла смениться дата). Кладите его в зависимости эффекта, который перечитывает данные.
 */
export function useDataVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const bump = () => setVersion((v) => v + 1);
    const changes = addDatabaseChangeListener(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        bump();
      }, 50);
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') bump();
    });
    return () => {
      changes.remove();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return version;
}
```

- [ ] **Step 2: Ворота базы (слой `application`)**

`src/application/DatabaseGate.tsx`:

```tsx
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { db, expoDrizzle } from '@/shared/db/client';
import { seedDefaults } from '@/shared/db/seed';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';

import migrations from '../../drizzle/migrations';

/** Применяет миграции и сид; до готовности ничего не рендерит, при ошибке показывает её. */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const { success, error } = useMigrations(expoDrizzle, migrations);
  const [ready, setReady] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (!success) return;
    seedDefaults(db).then(
      () => setReady(true),
      (e: unknown) => setSeedError(e instanceof Error ? e : new Error(String(e))),
    );
  }, [success]);

  const failure = error ?? seedError;
  if (failure) {
    return (
      <Screen>
        <View style={styles.error}>
          <AppText variant="titleApp">Не удалось открыть базу</AppText>
          <AppText variant="caption">{failure.message}</AppText>
        </View>
      </Screen>
    );
  }
  if (!ready) return null;
  return children;
}

const styles = StyleSheet.create({ error: { padding: 20, gap: 8 } });
```

`src/application/index.ts`:

```ts
export { DatabaseGate } from './DatabaseGate';
```

- [ ] **Step 3: Виджет сводки бюджета**

`src/widgets/budget-summary/model/useBudgetOverview.ts`:

```ts
import { useEffect, useState } from 'react';

import { db } from '@/shared/db/client';
import { useDataVersion } from '@/shared/db/useDataVersion';
import { getBudgetOverview, type BudgetOverview } from '@/entities/budget';
import { getSettings } from '@/entities/settings';
import { toDateKey } from '@/shared/lib/period';

type State = { overview: BudgetOverview | null; error: Error | null };

/** Сводка текущего периода; пересчитывается после каждого изменения базы. */
export function useBudgetOverview(): State {
  const version = useDataVersion();
  const [state, setState] = useState<State>({ overview: null, error: null });
  useEffect(() => {
    let cancelled = false;
    getSettings(db)
      .then((settings) => getBudgetOverview(db, toDateKey(new Date()), settings))
      .then(
        (overview) => !cancelled && setState({ overview, error: null }),
        (e: unknown) =>
          !cancelled && setState({ overview: null, error: e instanceof Error ? e : new Error(String(e)) }),
      );
    return () => {
      cancelled = true;
    };
  }, [version]);
  return state;
}
```

`src/widgets/budget-summary/ui/BudgetSummary.tsx`:

```tsx
import { ScrollView, StyleSheet, View } from 'react-native';

import type { BudgetOverview, BudgetRow } from '@/entities/budget';
import { formatMoney } from '@/shared/lib/money';
import { monthNameGenitive, periodTitle, shiftPeriod, toDateKey } from '@/shared/lib/period';
import { radii } from '@/shared/theme/tokens';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

const rub = (v: number) => formatMoney(v, { kopecks: 'never' });
const num = (v: number) => formatMoney(v, { kopecks: 'never', currency: false });

/** Временная сводка фазы 1: шапка и список категорий. В фазе 2 её заменит мозаика. */
export function BudgetSummary({ overview }: { overview: BudgetOverview }) {
  const t = useTokens();
  const carryFrom = monthNameGenitive(shiftPeriod(overview.period, -1));
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <AppText variant="titleApp">{periodTitle(overview.period, overview.startDay, toDateKey(new Date()))}</AppText>
        <View style={[styles.pill, { backgroundColor: t.tonal }]}>
          <AppText variant="label" color={t.onTonal}>
            Осталось {rub(overview.totalRemaining)}
          </AppText>
        </View>
      </View>
      <AppText variant="caption" color={t.inkSecondary} style={styles.subtitle}>
        {overview.daysLeft} дн. · по {rub(overview.perDay)} в день
      </AppText>
      <ScrollView contentContainerStyle={styles.list}>
        {overview.rows.map((row) => (
          <SummaryRow key={row.categoryId} row={row} carryFrom={carryFrom} />
        ))}
      </ScrollView>
    </View>
  );
}

function SummaryRow({ row, carryFrom }: { row: BudgetRow; carryFrom: string }) {
  const t = useTokens();
  const background = row.state === 'over' ? t.over.tile : row.state === 'near' ? t.near.tile : t.tile;
  const ink = row.state === 'over' ? t.over.text : row.state === 'near' ? t.near.text : t.ink;
  const secondary = row.state === 'normal' ? t.inkSecondary : ink;
  return (
    <View accessible style={[styles.row, { backgroundColor: background }]}>
      <View style={styles.rowTop}>
        <AppText variant="tileName" color={ink}>
          {row.name}
        </AppText>
        <AppText variant="tileAmount" color={ink}>
          {row.hasLimit ? rub(row.remaining) : rub(row.spent)}
        </AppText>
      </View>
      <AppText variant="caption" color={secondary}>
        {row.hasLimit ? `${num(row.spent)} из ${num(row.limit)}` : 'без лимита · потрачено'}
      </AppText>
      {row.carryIn !== 0 && (
        <AppText variant="caption" weight={600} color={row.state === 'normal' ? t.carry : ink}>
          {formatMoney(row.carryIn, { sign: 'always', kopecks: 'never', currency: false })} с {carryFrom}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  pill: { height: 32, borderRadius: 16, paddingHorizontal: 14, justifyContent: 'center' },
  subtitle: { paddingHorizontal: 20, paddingBottom: 8 },
  list: { paddingHorizontal: 12, paddingBottom: 12, gap: 4 },
  row: { borderRadius: radii.tile, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
```

`src/widgets/budget-summary/index.ts`:

```ts
export { useBudgetOverview } from './model/useBudgetOverview';
export { BudgetSummary } from './ui/BudgetSummary';
```

- [ ] **Step 4: Страницы и корневой layout**

`src/pages/budget/ui/BudgetPage.tsx` — заменить целиком:

```tsx
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { BudgetSummary, useBudgetOverview } from '@/widgets/budget-summary';

export function BudgetPage() {
  const { overview, error } = useBudgetOverview();
  return (
    <Screen>
      {error && (
        <View style={styles.message}>
          <AppText>Не удалось посчитать бюджет: {error.message}</AppText>
        </View>
      )}
      {overview && <BudgetSummary overview={overview} />}
    </Screen>
  );
}

const styles = StyleSheet.create({ message: { padding: 20 } });
```

`src/pages/more/ui/MorePage.tsx` — заменить целиком (кнопка демо — только в `__DEV__`):

```tsx
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { useState } from 'react';

import { db } from '@/shared/db/client';
import { seedDemo } from '@/shared/db/demo';
import { toDateKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function MorePage() {
  const t = useTokens();
  const [status, setStatus] = useState<string | null>(null);

  const loadDemo = async () => {
    setStatus('Загружаю…');
    try {
      await seedDemo(db, toDateKey(new Date()));
      setStatus(null);
      router.navigate('/');
    } catch (e) {
      setStatus(`Ошибка: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <PlaceholderScreen title="Ещё" hint="Счета, категории и настройки появятся в следующих фазах.">
      {__DEV__ && (
        <>
          <Button variant="secondary" onPress={loadDemo}>
            <Button.Label>Загрузить демо-данные</Button.Label>
          </Button>
          <AppText variant="caption" color={t.inkSecondary}>
            {status ?? 'Стирает операции и заполняет месяц данными из макета.'}
          </AppText>
        </>
      )}
    </PlaceholderScreen>
  );
}
```

`src/app/_layout.tsx` — заменить целиком (`DatabaseGate` вокруг `Stack`):

```tsx
import '../../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DatabaseGate } from '@/application';
import { fontAssets } from '@/shared/theme/fonts';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <StatusBar style="auto" />
        <DatabaseGate>
          <Stack screenOptions={{ headerShown: false }} />
        </DatabaseGate>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
```

- [ ] **Step 5: Проверки**

```bash
npm test
npm run typecheck
npm run lint
npx expo export --platform android --output-dir dist
```

Expected: `Test Suites: 13 passed`, `Tests: 220 passed`; typecheck и lint без ошибок (lint заодно проверяет границы слоёв и циклы); `› android bundles (1):`. Если `expo export` жалуется на путь из чужой папки, добавить `--clear`.

- [ ] **Step 6: Проверка на телефоне**

```bash
npm run adb      # телефон найден, проброс порта 8081
npm start
```

Открыть «Монеты» на телефоне (dev-клиент подключится к Metro; если нет — нажать `a` в терминале Metro).

1. Первый запуск: «Бюджет» — заголовок текущего месяца без года, «Осталось 62 000 ₽», 8 категорий с полными лимитами («0 из 18 000» и т. д.).
2. Закрыть приложение из списка недавних и открыть снова: категорий по-прежнему 8, дублей нет.
3. «Ещё» → «Загрузить демо-данные»: приложение возвращается на «Бюджет», в шапке «Осталось 22 390 ₽». Кафе красная с «−860 ₽», «Дом и ЖКХ» и «Подписки» янтарные, у «Развлечений» строка «+700 с <прошлый месяц>», у «Здоровья» — «+1 800 с <прошлый месяц>».
4. Суммы с разделителем разрядов: «6 760 ₽», «1 800». Если Hermes вывел «1240» без пробела, это открытый вопрос из спеки: завести задачу на свою группировку разрядов, текущую не блокировать.
5. Переключить тёмную тему: строки и шапка перекрашиваются без перезапуска.

- [ ] **Step 7: Коммит**

```bash
git add -A
git commit -m "feat: база в приложении и страница «Бюджет» с демо-данными"
```

---

### Task 13: Правки по итогам финального ревью и раскладка `shared` по модулям

Финальное ревью ветки вынесло вердикт «готово с правками», а владелец проекта потребовал разложить `src/shared/db` и `src/shared/lib` по подпапкам (плоские папки тяжело читать). Эта задача собирает всё в одну волну правок. Код задач 5–12 выше показан в раскладке, в которой он собирался; после этой задачи структура — как в разделе File Structure.

**Правила раскладки `shared`:** сегмент (`lib`, `db`, `theme`, `ui`) делится на модули-папки `<сегмент>/<модуль>/` с `index.ts` (публичный API) и файлом/файлами модуля рядом с тестами. Снаружи модуль импортируется как `@/shared/<сегмент>/<модуль>`, внутри `shared` соседний — как `../<модуль>`; импорт вглубь запрещён линтом. Модуль `db/seed` содержит `seed.ts` и `demo.ts`, модуль `db/testing` — `test-db.ts` и `test-fixtures.ts`; поэтому внешние импорты `@/shared/db/demo`, `/test-db`, `/test-fixtures` меняются на `@/shared/db/seed` и `@/shared/db/testing`.

**Files:**
- Move: все файлы `src/shared/{lib,theme,ui,db}/*` в папки модулей (делает скрипт, шаг 1)
- Create: `src/shared/**/<модуль>/index.ts` (создаёт скрипт), `src/shared/db/testing/test-db.test.ts`, `src/entities/budget/model/period-sql.ts`, `src/entities/budget/model/period-sql.test.ts`
- Modify: `eslint.config.js`, `src/architecture.test.ts`, `.prettierignore`, `AGENTS.md`, `drizzle.config.ts` (скрипт), `package.json` (`eslint-plugin-import`), `src/shared/db/client/client.ts`, `src/shared/db/testing/test-db.ts`, `src/application/DatabaseGate.tsx`, `src/app/_layout.tsx`, `src/entities/budget/model/overview.ts`, `src/pages/more/ui/MorePage.tsx`

**Что закрывает ревью:** (Important) внешние ключи включались до миграций — первая же пересборка таблицы могла молча удалить данные через каскад; (из ревью) тест циклических зависимостей, пустой сплэш между шрифтами и базой, демо-кнопка без подтверждения, `eslint-plugin-import` не был прямой зависимостью, проверка SQL-двойника `periodOf` только на двух датах, дрейф документации. Не входят: проверка на телефоне (Step 6 задачи 12 и шаги 10–11 задачи 3 делает человек), вёрстка заголовка при крупном шрифте и полуночное обновление (временный экран заменит мозаика фазы 2).

**Interfaces:**
- Consumes: всё из задач 1–12 по старым путям. Публичные пути после задачи: `@/shared/lib/{calc,carry,id,money,period}`, `@/shared/theme/{fonts,tokens,useTokens}`, `@/shared/ui/{AppText,PlaceholderScreen,Screen}`, `@/shared/db/{client,schema,seed,testing,types,useDataVersion}` — экспортируемые имена не меняются, только `seedDemo` теперь из `@/shared/db/seed`, а `createTestDb`, `seededIds`, `insertTestTransaction` из `@/shared/db/testing`.
- Produces: `periodOfSql(date: SQLWrapper | string, startDay: number): SQL<string>` (`entities/budget/model/period-sql.ts`, внутренний для среза `budget`).

- [ ] **Step 1: Перенести `shared` в модули-папки.** Сохранить скрипт ВНЕ репозитория (в папку для временных файлов сессии), запустить из корня репозитория, затем удалить. Он делает `git mv`, пишет `index.ts`, правит относительные и внешние импорты, объединяет повторные импорты одного модуля и обновляет путь схемы в `drizzle.config.ts`:

```python
#!/usr/bin/env python3
"""Одноразовый перенос src/shared в подпапки по модулям (FSD: модуль = папка с index.ts). Запускать из корня репозитория."""
import pathlib
import re
import subprocess

ROOT = pathlib.Path('.')
SHARED = ROOT / 'src' / 'shared'

# модуль -> файлы, которые в нём лежат (имена в старой плоской папке)
MODULES = {
    'lib': {
        'calc': ['calc.ts', 'calc.test.ts'],
        'carry': ['carry.ts', 'carry.test.ts'],
        'id': ['id.ts'],
        'money': ['money.ts', 'money.test.ts'],
        'period': ['period.ts', 'period.test.ts'],
    },
    'theme': {
        'fonts': ['fonts.ts'],
        'tokens': ['tokens.ts', 'tokens.test.ts'],
        'useTokens': ['useTokens.ts'],
    },
    'ui': {
        'AppText': ['AppText.tsx'],
        'PlaceholderScreen': ['PlaceholderScreen.tsx'],
        'Screen': ['Screen.tsx'],
    },
    'db': {
        'schema': ['schema.ts'],
        'types': ['types.ts'],
        'client': ['client.ts'],
        'seed': ['seed.ts', 'seed.test.ts', 'demo.ts'],
        'testing': ['test-db.ts', 'test-fixtures.ts'],
        'useDataVersion': ['useDataVersion.ts'],
    },
}

# содержимое index.ts каждого модуля
INDEX_EXPORTS = {
    ('seed',): ['./seed', './demo'],
    ('testing',): ['./test-db', './test-fixtures'],
}


def git_mv(src: pathlib.Path, dst: pathlib.Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['git', 'mv', str(src), str(dst)], check=True)


def main() -> None:
    # 1. перенос файлов и index.ts
    for segment, modules in MODULES.items():
        for module, files in modules.items():
            for name in files:
                git_mv(SHARED / segment / name, SHARED / segment / module / name)
            exports = INDEX_EXPORTS.get((module,)) or [f'./{module}']
            index = SHARED / segment / module / 'index.ts'
            index.write_text(''.join(f"export * from '{target}';\n" for target in exports), encoding='utf-8')

    # 2. импорты внутри модулей shared: соседние модули теперь через ../<модуль>
    inner = {
        'src/shared/lib/calc/calc.ts': [("'./money'", "'../money'")],
        'src/shared/lib/carry/carry.ts': [("'./money'", "'../money'"), ("'./period'", "'../period'")],
        'src/shared/theme/useTokens/useTokens.ts': [("'./tokens'", "'../tokens'")],
        'src/shared/ui/PlaceholderScreen/PlaceholderScreen.tsx': [("'./AppText'", "'../AppText'"), ("'./Screen'", "'../Screen'")],
        'src/shared/db/types/types.ts': [("'./schema'", "'../schema'")],
        'src/shared/db/client/client.ts': [("'./schema'", "'../schema'"), ("'./types'", "'../types'")],
        'src/shared/db/seed/seed.ts': [("'./schema'", "'../schema'"), ("'./types'", "'../types'")],
        'src/shared/db/seed/demo.ts': [("'./schema'", "'../schema'"), ("'./types'", "'../types'")],
        'src/shared/db/seed/seed.test.ts': [("'./schema'", "'../schema'"), ("'./test-db'", "'../testing'")],
        'src/shared/db/testing/test-db.ts': [
            ("'./schema'", "'../schema'"),
            ("'./types'", "'../types'"),
            ("'../../../drizzle'", "'../../../../drizzle'"),
        ],
        'src/shared/db/testing/test-fixtures.ts': [
            ("'./schema'", "'../schema'"),
            ("'./seed'", "'../seed'"),
            ("'./types'", "'../types'"),
        ],
        # тест токенов читает global.css из корня репозитория: путь стал на уровень длиннее
        'src/shared/theme/tokens/tokens.test.ts': [("'../../../global.css'", "'../../../../global.css'")],
    }
    for path, pairs in inner.items():
        p = ROOT / path
        text = p.read_text(encoding='utf-8')
        for old, new in pairs:
            if old not in text:
                raise SystemExit(f'{path}: не нашёл {old}')
            text = text.replace(old, new)
        p.write_text(text, encoding='utf-8')

    # 3. импорты снаружи: demo и test-* переехали в seed и testing
    outer = [('@/shared/db/demo', '@/shared/db/seed'), ('@/shared/db/test-db', '@/shared/db/testing'), ('@/shared/db/test-fixtures', '@/shared/db/testing')]
    for p in (ROOT / 'src').rglob('*.ts*'):
        if SHARED in p.parents and p.name == 'index.ts':
            continue
        text = p.read_text(encoding='utf-8')
        new = text
        for old, repl in outer:
            new = new.replace(f"'{old}'", f"'{repl}'")
        if new != text:
            p.write_text(new, encoding='utf-8')

    # 4. объединить повторяющиеся импорты одного модуля (import/no-duplicates)
    pattern = re.compile(r"^import \{([^}]*)\} from '(@/shared/db/(?:seed|testing))';\n", re.M)
    for p in (ROOT / 'src').rglob('*.ts*'):
        text = p.read_text(encoding='utf-8')
        found = pattern.findall(text)
        by_module = {}
        for names, module in found:
            by_module.setdefault(module, []).extend(n.strip() for n in names.split(',') if n.strip())
        merged = text
        for module, names in by_module.items():
            if len([1 for _, m in found if m == module]) < 2:
                continue
            first = True

            def repl(m, module=module, names=names):
                nonlocal first
                if m.group(2) != module:
                    return m.group(0)
                if first:
                    first = False
                    return "import { %s } from '%s';\n" % (', '.join(sorted(set(names))), module)
                return ''

            merged = pattern.sub(repl, merged)
        if merged != text:
            p.write_text(merged, encoding='utf-8')

    # 5. конфиг drizzle-kit
    cfg = ROOT / 'drizzle.config.ts'
    cfg.write_text(cfg.read_text(encoding='utf-8').replace('./src/shared/db/schema.ts', './src/shared/db/schema/schema.ts'), encoding='utf-8')


if __name__ == '__main__':
    main()
```

```bash
python3 -I /путь/к/restructure_shared.py
npx prettier --write "src/**/*.{ts,tsx}" drizzle.config.ts
git status --short   # переносы — R, новые index.ts — ??
```

- [ ] **Step 2: Проверить, что после переноса всё по-прежнему работает**

```bash
npm test
npm run typecheck
npm run lint
```

Expected: `Tests: 220 passed` (13 наборов); typecheck и lint без ошибок. Если упал тест токенов — в `tokens.test.ts` путь к `global.css` должен стать `'../../../../global.css'` (скрипт это делает). Если упал `test-db` — путь к миграциям `'../../../../drizzle'`.

- [ ] **Step 3: Коммит переноса**

```bash
git add -A
git commit -m "refactor: shared разложен по модулям-папкам с публичным index.ts"
```

- [ ] **Step 4: Тесты границ модулей и правила линтера (TDD).** Сначала заменить `src/architecture.test.ts` (в нём 5 новых случаев: модуль shared только через `index.ts` по алиасу и относительным путём, цикл `money ↔ calc`, `entities → entities`, `application → app`; у случаев со `shared/ui/Screen` обновлены пути под папки):

```ts
/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

/**
 * Границы FSD проверяет ESLint (eslint.config.js). Этот тест гарантирует, что правила действительно срабатывают:
 * иначе поломанный конфиг тихо пропустил бы любые нарушения. ESLint запускается отдельным процессом, потому что
 * его конфиг грузится через dynamic import, который Jest без флагов не поддерживает. Проверяемый код подставляется
 * через stdin вместо содержимого реального файла: для несуществующего файла import/no-cycle падает.
 */
const root = path.join(__dirname, '..');
const eslintBin = path.join(root, 'node_modules/eslint/bin/eslint.js');

jest.setTimeout(60_000);

async function rules(file: string, code: string): Promise<string[]> {
  const run = spawnSync(
    process.execPath,
    [eslintBin, '--stdin', '--stdin-filename', path.join(root, file), '--format', 'json'],
    { cwd: root, input: code, encoding: 'utf8', timeout: 50_000 },
  );
  if (run.error || !run.stdout) throw new Error(`ESLint не отработал: ${run.error?.message ?? run.stderr}`);
  const [result] = JSON.parse(run.stdout) as { messages: { ruleId: string | null }[] }[];
  if (!result) throw new Error('ESLint не вернул результат: файл попал под ignores?');
  return result.messages.map((m) => m.ruleId ?? 'parse-error');
}

describe('границы слоёв FSD', () => {
  it('нижний слой не импортирует верхний (shared → pages)', async () => {
    expect(await rules('src/shared/ui/Screen/Screen.tsx', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('виджет не импортирует страницу (widgets → pages)', async () => {
    expect(await rules('src/widgets/bottom-nav/index.ts', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('срез не импортирует соседний срез своего слоя (pages/history → pages/budget)', async () => {
    expect(await rules('src/pages/history/index.ts', "import '@/pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('обход через относительный путь тоже ловится', async () => {
    expect(await rules('src/shared/ui/Screen/Screen.tsx', "import '../../../pages/budget';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('внутрь среза другого слоя — только через index.ts', async () => {
    expect(await rules('src/app/(tabs)/index.tsx', "import '@/pages/budget/ui/BudgetPage';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('внутрь среза относительным путём тоже нельзя', async () => {
    expect(await rules('src/app/(tabs)/index.tsx', "import '../../pages/budget/ui/BudgetPage';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('модуль shared — только через index.ts (алиас)', async () => {
    expect(await rules('src/entities/settings/index.ts', "import '@/shared/lib/money/money';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('внутри shared соседний модуль — через "../<модуль>", не вглубь', async () => {
    expect(await rules('src/shared/lib/carry/carry.ts', "import '../money/money';\n")).toContain(
      'no-restricted-imports',
    );
  });

  it('циклическая зависимость ловится (money ↔ calc)', async () => {
    expect(
      await rules(
        'src/shared/lib/money/money.ts',
        "import { evaluateExpression } from '../calc';\nexport const z = evaluateExpression;\n",
      ),
    ).toContain('import/no-cycle');
  });

  it('срез entities не импортирует соседний срез entities', async () => {
    expect(await rules('src/entities/account/index.ts', "import '@/entities/settings';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('слой application не импортирует app', async () => {
    expect(await rules('src/application/index.ts', "import '@/app/_layout';\n")).toContain(
      'import/no-restricted-paths',
    );
  });

  it('допустимые импорты проходят: app → pages, pages → widgets, widgets → shared', async () => {
    expect(
      await rules('src/app/(tabs)/index.tsx', "export { BudgetPage as default } from '@/pages/budget';\n"),
    ).toEqual([]);
    expect(await rules('src/pages/history/index.ts', "export { BottomNav } from '@/widgets/bottom-nav';\n")).toEqual(
      [],
    );
    expect(await rules('src/widgets/bottom-nav/index.ts', "export { layout } from '@/shared/theme/tokens';\n")).toEqual(
      [],
    );
    expect(await rules('src/shared/lib/carry/carry.ts', "export * from '../money';\n")).toEqual([]);
  });
});
```

Запустить: `npx jest src/architecture`. Expected: FAIL — 2 из 12 (оба новых случая про импорт вглубь модуля `shared`: правил ещё нет); остальные проходят, потому что проверяют уже действующие правила.

- [ ] **Step 5: Правила в ESLint** — заменить `eslint.config.js` целиком (добавлены правила `SHARED_MODULE_PUBLIC_API` и `SHARED_SIBLING_PUBLIC_API`; область действия расширена до `{js,jsx,ts,tsx}`):

```js
const fs = require('node:fs');
const path = require('node:path');

const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

/**
 * Feature-Sliced Design. Слои сверху вниз: слой импортирует только нижележащие.
 *   app         — маршруты Expo Router (src/app); тонкие реэкспорты страниц
 *   application — запуск приложения: провайдеры, миграции (это FSD-слой «app»; src/app занят роутером)
 *   pages → widgets → features → entities → shared
 * Срезы одного слоя (pages/*, widgets/*, features/*, entities/*) друг друга не импортируют.
 * Срез открывает наружу только index.ts; так же и модуль shared (папка с index.ts). Циклы запрещены.
 */
const LAYERS = ['app', 'application', 'pages', 'widgets', 'features', 'entities', 'shared'];
const SLICED_LAYERS = ['pages', 'widgets', 'features', 'entities'];

const slicesOf = (layer) => {
  const dir = path.join(__dirname, 'src', layer);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
};

const zones = [];
LAYERS.forEach((layer, index) => {
  for (const upper of LAYERS.slice(0, index)) {
    zones.push({
      target: `./src/${layer}`,
      from: `./src/${upper}`,
      message: `FSD: слой «${layer}» не может импортировать вышележащий слой «${upper}».`,
    });
  }
});
for (const layer of SLICED_LAYERS) {
  for (const slice of slicesOf(layer)) {
    zones.push({
      target: `./src/${layer}/${slice}`,
      from: `./src/${layer}`,
      except: [`./${slice}`],
      message: `FSD: срез «${layer}/${slice}» не может импортировать другие срезы слоя «${layer}».`,
    });
  }
}

const SLICE_PUBLIC_API = {
  group: SLICED_LAYERS.flatMap((layer) => [`@/${layer}/*/*`, `**/${layer}/*/*`]),
  message: 'FSD: импортируйте срез через его публичный API (index.ts), а не вглубь.',
};
// shared делится на сегменты (lib, db, theme, ui), сегмент — на модули-папки: @/shared/<сегмент>/<модуль>.
const SHARED_MODULE_PUBLIC_API = {
  group: ['@/shared/*/*/*', '**/shared/*/*/*'],
  message: 'FSD: модуль shared импортируется через его index.ts (@/shared/<сегмент>/<модуль>), а не вглубь.',
};
// Внутри shared соседний модуль подключается как '../<модуль>', а не '../<модуль>/<файл>'.
const SHARED_SIBLING_PUBLIC_API = {
  group: ['../*/*'],
  message: 'FSD: соседний модуль shared подключайте через его index.ts: "../<модуль>".',
};

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    rules: {
      'import/no-restricted-paths': ['error', { zones }],
      'import/no-cycle': ['error', { maxDepth: Infinity }],
      'no-restricted-imports': ['error', { patterns: [SLICE_PUBLIC_API, SHARED_MODULE_PUBLIC_API] }],
    },
  },
  {
    // позже в списке — переопределяет правило целиком, поэтому правила для всех файлов повторены
    files: ['src/shared/**/*.{js,jsx,ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [SLICE_PUBLIC_API, SHARED_MODULE_PUBLIC_API, SHARED_SIBLING_PUBLIC_API] },
      ],
    },
  },
  {
    ignores: ['dist/*', 'drizzle/*', 'src/uniwind-types.d.ts'],
  },
]);
```

`.prettierignore` — заменить целиком (добавлен `tsconfig.json`: его массивы в одну строку Prettier не принимает):

```
dist/
drizzle/
assets/
package-lock.json
src/uniwind-types.d.ts
*.md
tsconfig.json
```

Прямая зависимость, на имена правил которой опираются границы:

```bash
npx expo install eslint-plugin-import --dev
```

В конец `AGENTS.md` добавить четыре пункта к разделу «Architecture (Feature-Sliced Design)»:

```md
- `shared` делится на сегменты (`lib`, `db`, `theme`, `ui`), сегмент — на модули-папки `<сегмент>/<модуль>/` с `index.ts`. Снаружи модуль импортируется как `@/shared/<сегмент>/<модуль>`, внутри `shared` соседний — как `../<модуль>`; импорт вглубь (`.../money/money`) запрещён линтом. Тесты лежат рядом с кодом.
- Внутри своего среза импортируйте относительными путями (`../model/x`): алиас вглубь среза запрещён даже для собственного среза.
- Миграции Drizzle идут в транзакции, где SQLite игнорирует `foreign_keys = OFF`, а пересборка таблицы (`DROP TABLE`) при включённых ключах каскадно удаляет данные. Поэтому внешние ключи включаются только после миграций (`DatabaseGate`, `createTestDb`) — не переносите `PRAGMA foreign_keys = ON` в `client.ts`.
- Округление до копеек — только через `src/shared/lib/money`; другие модули могут считать в float, но результат всегда проходит `roundToKopecks`.
```

Запустить: `npx jest src/architecture` → Expected: PASS — 12 тестов (около 15 секунд). Затем `npm run lint` и `npm run typecheck` — без ошибок.

- [ ] **Step 6: Коммит**

```bash
npm test   # Expected: Tests: 225 passed
git add -A
git commit -m "feat: линтер проверяет публичный API модулей shared, циклы и границы слоёв"
```

- [ ] **Step 7: Внешние ключи — после миграций, сплэш — после готовности базы.** Миграции Drizzle идут в транзакции, где SQLite игнорирует `PRAGMA foreign_keys = OFF`; пересборка таблицы (`CREATE __new; INSERT…SELECT; DROP TABLE; RENAME`) при включённых ключах каскадно удаляет строки зависимых таблиц или обрывает миграцию. Поэтому ключи включаются только после миграций.

`src/shared/db/client/client.ts`:

```ts
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from '../schema';
import type { Db } from '../types';

/**
 * Файл базы приложения. enableChangeListener нужен для useDataVersion.
 * Внешние ключи здесь НЕ включаются: их включает DatabaseGate после миграций (см. комментарий там).
 */
export const expoDb = openDatabaseSync('monety.db', { enableChangeListener: true });

/** Типизированный expo-клиент — нужен useMigrations. */
export const expoDrizzle = drizzle(expoDb, { schema });

/** Клиент для запросов: тот же тип Db, что у тестовой базы. */
export const db: Db = expoDrizzle;
```

`src/shared/db/testing/test-db.ts` (так же: сначала `migrate`, потом `pragma`):

```ts
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';

import * as schema from '../schema';
import type { Db } from '../types';

/** Чистая база в памяти с теми же миграциями, что в приложении. Только для Jest. */
export function createTestDb(): Db {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../../../drizzle') });
  // Как в приложении: внешние ключи включаются после миграций, иначе пересборка таблицы (DROP TABLE) удалила бы данные каскадом.
  sqlite.pragma('foreign_keys = ON');
  return db;
}
```

Тест гарантий схемы `src/shared/db/testing/test-db.test.ts` (внешние ключи включены и CHECK суммы работает):

```ts
import { accounts, transactions } from '../schema';
import { createTestDb } from './test-db';

describe('createTestDb: гарантии схемы', () => {
  it('внешние ключи включены: операция с неизвестным счётом отклоняется', () => {
    const db = createTestDb();
    expect(() =>
      db
        .insert(transactions)
        .values({ id: 't1', type: 'expense', amount: 100, fromAccountId: 'нет-такого', date: '2026-10-15' })
        .run(),
    ).toThrow();
  });

  it('CHECK: сумма операции должна быть положительной', () => {
    const db = createTestDb();
    db.insert(accounts)
      .values({ id: 'a1', name: 'Основная', type: 'card', icon: 'credit-card', color: 'violet' })
      .run();
    expect(() =>
      db
        .insert(transactions)
        .values({ id: 't1', type: 'expense', amount: 0, fromAccountId: 'a1', date: '2026-10-15' })
        .run(),
    ).toThrow();
  });
});
```

`src/application/DatabaseGate.tsx` (ключи включаются после `useMigrations`, сплэш скрывается, когда база готова или показана ошибка):

```tsx
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { db, expoDb, expoDrizzle } from '@/shared/db/client';
import { seedDefaults } from '@/shared/db/seed';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';

import migrations from '../../drizzle/migrations';

/**
 * Применяет миграции и сид; до готовности ничего не рендерит (сплэш остаётся), при ошибке показывает её.
 * Внешние ключи включаются только после миграций: миграции идут в транзакции, где SQLite игнорирует
 * `foreign_keys = OFF`, а пересборка таблицы (DROP TABLE) при включённых ключах каскадно удаляет связанные строки.
 */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const { success, error } = useMigrations(expoDrizzle, migrations);
  const [ready, setReady] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (!success) return;
    const fail = (e: unknown) => setSeedError(e instanceof Error ? e : new Error(String(e)));
    try {
      expoDb.execSync('PRAGMA foreign_keys = ON;');
    } catch (e) {
      fail(e);
      return;
    }
    seedDefaults(db).then(() => setReady(true), fail);
  }, [success]);

  const failure = error ?? seedError;
  useEffect(() => {
    if (ready || failure) SplashScreen.hide();
  }, [ready, failure]);
  if (failure) {
    return (
      <Screen>
        <View style={styles.error}>
          <AppText variant="titleApp">Не удалось открыть базу</AppText>
          <AppText variant="caption">{failure.message}</AppText>
        </View>
      </Screen>
    );
  }
  if (!ready) return null;
  return children;
}

const styles = StyleSheet.create({ error: { padding: 20, gap: 8 } });
```

`src/app/_layout.tsx` (сплэш теперь скрывает `DatabaseGate`):

```tsx
import '../../global.css';

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProvider } from 'heroui-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DatabaseGate } from '@/application';
import { fontAssets } from '@/shared/theme/fonts';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Сплэш скрывает DatabaseGate, когда база готова (или показал ошибку).
  if (!fontsLoaded && fontError === null) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <StatusBar style="auto" />
        <DatabaseGate>
          <Stack screenOptions={{ headerShown: false }} />
        </DatabaseGate>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
```

Запустить: `npx jest src/shared/db` → Expected: PASS (`seed` 4 + `test-db` 2); затем `npm test` → `Tests: 227 passed`.

- [ ] **Step 8: Коммит**

```bash
git add -A
git commit -m "fix: внешние ключи включаются после миграций, сплэш скрывается после готовности базы"
```

- [ ] **Step 9: SQL-двойник `periodOf` и его проверка на двух годах.** Помощник `src/entities/budget/model/period-sql.ts`:

```ts
import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';

/**
 * Период 'YYYY-MM' для даты 'YYYY-MM-DD' при начале месяца startDay (1–28) — SQL-двойник periodOf().
 * Сдвиг назад на (startDay − 1) дней: дата до начала периода попадает в предыдущий месяц.
 */
export function periodOfSql(date: SQLWrapper | string, startDay: number): SQL<string> {
  return sql<string>`strftime('%Y-%m', ${date}, ${`-${startDay - 1} days`})`;
}
```

Тест `src/entities/budget/model/period-sql.test.ts` сверяет `strftime` и `periodOf` для каждого дня 2027–2028 (с високосным февралём) и каждого `startDay` 1–28:

```ts
import { sql } from 'drizzle-orm';

import { createTestDb } from '@/shared/db/testing';
import { addDays, periodOf } from '@/shared/lib/period';

import { periodOfSql } from './period-sql';

describe('periodOfSql совпадает с periodOf', () => {
  it('для каждого дня 2027–2028 (включая високосный февраль) и каждого начала месяца 1–28', () => {
    const db = createTestDb();
    const mismatches: string[] = [];
    for (let startDay = 1; startDay <= 28; startDay += 1) {
      for (let date = '2027-01-01'; date <= '2028-12-31'; date = addDays(date, 1)) {
        const row = db.get<{ p: string }>(sql`select ${periodOfSql(date, startDay)} as p`);
        if (row.p !== periodOf(date, startDay))
          mismatches.push(`${date} / ${startDay}: ${row.p} ≠ ${periodOf(date, startDay)}`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});
```

В `src/entities/budget/model/overview.ts` два изменения: добавить после импортов `import { periodOfSql } from './period-sql';` (отдельным блоком после `@/…`-импортов) и заменить строку

```ts
  const periodOfDate = sql<string>`strftime('%Y-%m', ${transactions.date}, ${`-${startDay - 1} days`})`;
```

на

```ts
  const periodOfDate = periodOfSql(transactions.date, startDay);
```

После этого `sql` всё ещё используется в файле (`sum(...)`), импорт `sql` из `drizzle-orm` остаётся. Запустить: `npx jest src/entities/budget` → Expected: PASS (`overview` 19 + `period-sql` 1; несколько секунд). Затем `npm test` → `Tests: 228 passed`.

- [ ] **Step 10: Коммит**

```bash
git add -A
git commit -m "refactor: periodOfSql и проверка совпадения с periodOf на двух годах"
```

- [ ] **Step 11: Демо-кнопка с подтверждением.** До фазы 2 здесь ничего нельзя потерять, но после неё приложение с этой кнопкой станет рабочим. `src/pages/more/ui/MorePage.tsx` — заменить целиком (диалог подтверждения, кнопка недоступна, пока идёт загрузка):

```tsx
import { router } from 'expo-router';
import { Button } from 'heroui-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import { db } from '@/shared/db/client';
import { seedDemo } from '@/shared/db/seed';
import { toDateKey } from '@/shared/lib/period';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';
import { PlaceholderScreen } from '@/shared/ui/PlaceholderScreen';

export function MorePage() {
  const t = useTokens();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDemo = async () => {
    setBusy(true);
    setStatus('Загружаю…');
    try {
      await seedDemo(db, toDateKey(new Date()));
      setStatus(null);
      router.navigate('/');
    } catch (e) {
      setStatus(`Ошибка: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const confirmDemo = () =>
    Alert.alert(
      'Загрузить демо-данные?',
      'Все операции будут удалены, лимиты и перенос — заменены данными из макета.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Загрузить', style: 'destructive', onPress: loadDemo },
      ],
    );

  return (
    <PlaceholderScreen title="Ещё" hint="Счета, категории и настройки появятся в следующих фазах.">
      {__DEV__ && (
        <>
          <Button variant="secondary" isDisabled={busy} onPress={confirmDemo}>
            <Button.Label>Загрузить демо-данные</Button.Label>
          </Button>
          <AppText variant="caption" color={t.inkSecondary}>
            {status ?? 'Стирает операции и заполняет месяц данными из макета.'}
          </AppText>
        </>
      )}
    </PlaceholderScreen>
  );
}
```

- [ ] **Step 12: Финальные проверки и коммит**

```bash
npm test
npm run typecheck
npm run lint
npx expo export --clear --platform android --output-dir dist
```

Expected: `Test Suites: 15 passed`, `Tests: 228 passed`; typecheck и lint без ошибок; `› android bundles (1):`.

```bash
git add -A
git commit -m "fix: демо-данные загружаются только после подтверждения"
```

