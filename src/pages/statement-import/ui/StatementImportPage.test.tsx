import { Alert, BackHandler, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create } from 'react-test-renderer';

import { accounts, transactions } from '@/shared/db/schema';
import { seededIds } from '@/shared/db/testing';
import { db } from '@/shared/db/client';
import type { TextItem } from '@/shared/lib/bankStatement';
import { pickFile } from '@/shared/lib/files';
import { PdfError, readPdfPages } from '@/shared/lib/pdfText';

import { StatementImportPage } from './StatementImportPage';

jest.mock('@/shared/db/client', () => ({ db: jest.requireActual('@/shared/db/testing').createTestDb() }));
jest.mock('@/shared/lib/files', () => ({ pickFile: jest.fn() }));
jest.mock('@/shared/lib/pdfText', () => ({
  ...jest.requireActual('@/shared/lib/pdfText'),
  readPdfPages: jest.fn(),
}));
const mockBack = jest.fn();
jest.mock('@/shared/lib/navigation', () => ({ goBack: () => mockBack() }));

/** Выдуманная выписка из двух операций той же вёрстки, что у банка. */
const item = (str: string, x: number, y: number): TextItem => ({ str, x, y });
const op = (y: number, doc: string, desc: string, amount: string, balance: string) => [
  item('05.11.2026 12:00:00', 55, y),
  item(doc, 162, y),
  item(desc, 220, y),
  item(amount, 325, y),
  item(amount, 415, y),
  item(balance, 512, y),
];
const PAGES: TextItem[][] = [
  [
    item('ООО «ОЗОН Банк»', 276, 797),
    item('Владелец: Петров Пётр Петрович', 50, 627),
    item('Период выписки: 01.11.2026 – 30.11.2026', 50, 563),
    item('Входящий остаток: 1 000.00 ₽', 50, 520),
    ...op(400, '2', 'Перевод собственных средств', '- 300.00 ₽', '600.00 ₽'),
    ...op(
      370,
      '1',
      'Оплата товаров по карте 1111 сумма 100.00 в LAVKA Gorod RU дата 2026-11-05 время',
      '- 100.00 ₽',
      '900.00 ₽',
    ),
    item('Исходящий остаток: 600.00 ₽', 50, 200),
    item('Итого зачислений за период: 0.00 ₽', 50, 180),
    item('Итого списаний за период: 400.00 ₽', 50, 160),
  ],
];

const pick = jest.mocked(pickFile);
const read = jest.mocked(readPdfPages);

let ids: Awaited<ReturnType<typeof seededIds>>;
beforeAll(async () => {
  ids = await seededIds(db);
});

const mounted: ReturnType<typeof create>[] = [];
beforeEach(() => {
  db.delete(transactions).run();
  db.update(accounts).set({ cardLast4: null }).run();
  pick
    .mockReset()
    .mockResolvedValue({ name: 'x.pdf', readText: async () => '', readBytes: async () => new Uint8Array() });
  read.mockReset().mockResolvedValue(PAGES);
  mockBack.mockReset();
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
  jest.restoreAllMocks();
});

function mount() {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 28, left: 0, right: 0, bottom: 0 },
        }}
      >
        <StatementImportPage />
      </SafeAreaProvider>,
    );
  });
  mounted.push(tree);
  const find = (label: string | RegExp) =>
    tree.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        (typeof label === 'string'
          ? n.props.accessibilityLabel === label
          : label.test(String(n.props.accessibilityLabel))),
    );
  const button = (label: string | RegExp) => find(label)[0]!;
  /** Нажатие и всё, что за ним: чтение файла идёт с паузой, чтобы успел показаться индикатор. */
  const press = async (label: string | RegExp) => {
    await act(async () => {
      button(label).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
  };
  const texts = () =>
    tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join('').replaceAll('\u00A0', ' '));
  return { find, button, press, texts };
}

const saved = () => db.select().from(transactions).all();

describe('StatementImportPage', () => {
  it('выбор файла → предпросмотр; без счёта записать нельзя; запись и отмена', async () => {
    const { press, button, texts } = mount();
    await press('Выбрать файл');
    expect(texts()).toEqual(expect.arrayContaining(['1 ноя – 30 ноя · 2 операции', 'Новые · 1', 'Пропускаются · 1']));
    expect(button('Добавить 1').props.accessibilityState).toEqual({ disabled: true });

    await press('Основная');
    await press('Добавить 1');
    expect(saved()).toHaveLength(1);
    expect(texts()).toEqual(expect.arrayContaining(['Добавлена 1 операция.', 'Пропущено 1, уже было 0.']));

    await press('Отменить импорт');
    expect(saved()).toHaveLength(0);
    expect(texts()).toContain('Импорт отменён: удалена 1 операция.');
    await press('Готово');
    expect(mockBack).toHaveBeenCalled();
  });

  it('во второй раз счёт выбран по карте, а записанное числится «уже есть»', async () => {
    const first = mount();
    await first.press('Выбрать файл');
    await first.press('Основная');
    await first.press('Добавить 1');

    const second = mount();
    await second.press('Выбрать файл');
    expect(second.button('Основная').props.accessibilityState).toEqual({ selected: true });
    expect(second.texts()).toContain('Уже есть · 1');
    expect(second.button('Добавить 0').props.accessibilityState).toEqual({ disabled: true });
    expect(saved()[0]?.fromAccountId).toBe(ids.account['Основная']);
  });

  it('отмена выбора файла ничего не меняет', async () => {
    pick.mockResolvedValue(null);
    const { press, find } = mount();
    await press('Выбрать файл');
    expect(read).not.toHaveBeenCalled();
    expect(find('Выбрать файл')).not.toHaveLength(0);
  });

  it.each([
    ['не читается как PDF', () => read.mockRejectedValue(new PdfError('Это не PDF или файл повреждён.')), /не PDF/],
    ['другой документ', () => read.mockResolvedValue([[item('Счёт', 50, 700)]]), /не похоже на выписку/],
    ['неожиданный сбой', () => read.mockRejectedValue(new Error('boom')), /Не получилось прочитать файл: boom/],
  ])('%s: сообщение и можно выбрать другой файл', async (_name, arrange, message) => {
    arrange();
    const { press, texts, find } = mount();
    await press('Выбрать файл');
    expect(texts().some((t) => message.test(t))).toBe(true);
    expect(find('Выбрать файл')).not.toHaveLength(0);
  });

  it('«Назад» после изменений спрашивает; без изменений уходит сразу', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    const { press } = mount();
    await press('Выбрать файл');
    await press('Назад');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();

    await press(/^LAVKA,/);
    await press('Пропустить');
    await press('Готово');
    await press('Назад');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalledTimes(1);
    // системная кнопка «Назад» спрашивает так же
    const handler = listen.mock.calls.at(-1)?.[1] as () => boolean;
    act(() => {
      expect(handler()).toBe(true);
    });
    expect(alert).toHaveBeenCalledTimes(2);
    const buttons = alert.mock.calls[1]?.[2] ?? [];
    act(() => buttons.find((b) => b.text === 'Выйти')?.onPress?.());
    expect(mockBack).toHaveBeenCalledTimes(2);
  });
});
