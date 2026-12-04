import { ozonCard, ozonPresets, parseOzonStatement, StatementError, type TextItem } from './ozon';
import { classifyRow } from './rules';

/** Синтетическая выписка той же вёрстки, что у банка: все имена, номера и суммы выдуманы. */
const item = (str: string, x: number, y: number): TextItem => ({ str, x, y });

interface Fake {
  when: string;
  doc: [string, string?];
  desc: string[];
  amount: string;
  balance: string;
}

/** Строки таблицы сверху вниз, начиная с высоты `top`; возвращает фрагменты и высоту ниже последней строки. */
function table(rows: Fake[], top: number): { items: TextItem[]; bottom: number } {
  const items: TextItem[] = [];
  let y = top;
  for (const r of rows) {
    items.push(item(r.when, 55, y), item(r.doc[0], 162, y), item(r.desc[0] ?? '', 220, y));
    items.push(item(r.amount, 325, y), item(r.amount, 415, y), item(r.balance, 512, y));
    const extra = Math.max(r.desc.length - 1, 1);
    for (let i = 1; i <= extra; i++) {
      const lineY = y - 14 * i;
      if (i === 1) items.push(item(r.when, 55, lineY), ...(r.doc[1] ? [item(r.doc[1], 162, lineY)] : []));
      if (r.desc[i]) items.push(item(r.desc[i] as string, 220, lineY));
    }
    y -= 14 * (extra + 1) + 10;
  }
  return { items, bottom: y };
}

const header = (opening: string): TextItem[] => [
  item('ООО «ОЗОН Банк», 123112, город Москва,', 276, 797),
  item('Справка о движении средств', 50, 684),
  item('Владелец:', 50, 627),
  item('Петров Пётр Петрович', 108, 627),
  item('Период выписки:', 50, 563),
  item('01.12.2026 – 03.12.2026', 145, 563),
  item(`Входящий остаток: ${opening}`, 50, 520),
  item('Дата операции', 55, 496),
  item('Назначение', 220, 482),
  item('Сумма операции', 383, 496),
  item('Документ', 162, 474),
];

const footer = (y: number, credit: string, debit: string, closing: string): TextItem[] => [
  item(`Итого зачислений за период: ${credit}`, 50, y),
  item(`Итого списаний за период: ${debit}`, 50, y - 20),
  item(`Исходящий остаток: ${closing}`, 50, y - 40),
  item('С уважением,', 50, y - 70),
  item('Руководитель департамента', 220, y - 90),
];

const CARD: Fake = {
  when: '03.12.2026 23:39:43',
  doc: ['100000001', '20'],
  desc: [
    'Оплата',
    'товаров по',
    'карте 0000',
    'сумма',
    '200.00 в',
    'KOFE U DOMA',
    'Samara RU',
    'дата 2026-12-',
    '03 время',
    '23:39:42',
  ],
  amount: '- 200.00 ₽',
  balance: '1 300.00 ₽',
};
const OWN: Fake = {
  when: '02.12.2026 10:00:00',
  doc: ['100000002', '07'],
  desc: ['Перевод', 'собственных', 'средств. Без', 'НДС.'],
  amount: '+ 1 000.00 ₽',
  balance: '1 500.00 ₽',
};
const SELF_SBP: Fake = {
  when: '01.12.2026 09:00:00',
  doc: ['100000003', '38'],
  desc: ['Перевод', 'A000011112222', 'через СБП.', 'Получатель:', 'Пётр', 'Петрович П.', 'Без НДС.'],
  amount: '- 500.00 ₽',
  balance: '500.00 ₽',
};

/** Полная выписка из трёх операций на одной странице; входящий остаток 1 000. */
function onePage(
  rows = [CARD, OWN, SELF_SBP],
  totals: [string, string, string] = ['1 000.00 ₽', '700.00 ₽', '1 300.00 ₽'],
) {
  const body = table(rows, 429);
  return [[...header('1 000.00 ₽'), ...body.items, ...footer(body.bottom - 10, ...totals), item('1', 547, 35)]];
}

describe('parseOzonStatement', () => {
  it('операции в порядке файла: дата, время, сумма со знаком в копейках, остаток', () => {
    const s = parseOzonStatement(onePage());
    expect(s.rows.map((r) => [r.date, r.time, r.amount, r.balanceAfter])).toEqual([
      ['2026-12-03', '23:39:43', -20_000, 130_000],
      ['2026-12-02', '10:00:00', 100_000, 150_000],
      ['2026-12-01', '09:00:00', -50_000, 50_000],
    ]);
  });

  it('номер документа склеивается из двух строк, назначение — в одну, дата в нём не разрывается', () => {
    const [card] = parseOzonStatement(onePage()).rows;
    expect(card?.externalId).toBe('10000000120');
    expect(card?.text).toBe(
      'Оплата товаров по карте 0000 сумма 200.00 в KOFE U DOMA Samara RU дата 2026-12-03 время 23:39:42',
    );
  });

  it('у оплаты картой выделяется магазин без города и страны; у перевода магазина нет', () => {
    const [card, own] = parseOzonStatement(onePage()).rows;
    expect(card?.merchant).toBe('KOFE U DOMA');
    expect(own?.merchant).toBeNull();
  });

  it('шапка: владелец, период, остатки и итоги', () => {
    expect(parseOzonStatement(onePage())).toMatchObject({
      owner: 'Петров Пётр Петрович',
      period: { from: '2026-12-01', to: '2026-12-03' },
      openingBalance: 100_000,
      closingBalance: 130_000,
    });
  });

  it('подпись и итоги под таблицей не прилипают к последней операции', () => {
    const rows = parseOzonStatement(onePage()).rows;
    expect(rows[2]?.text).toBe('Перевод A000011112222 через СБП. Получатель: Пётр Петрович П. Без НДС.');
  });

  it('операция, разорванная границей страницы, дочитывается на следующей; номер страницы не мешает', () => {
    const first = table([CARD], 429);
    const start = table([{ ...OWN, desc: ['Перевод', 'собственных'] }], first.bottom);
    const second = table([SELF_SBP], 700);
    const pages = [
      [...header('1 000.00 ₽'), ...first.items, ...start.items, item('1', 547, 35)],
      [
        item('средств. Без', 220, 805),
        item('НДС.', 220, 791),
        ...second.items,
        ...footer(second.bottom - 10, '1 000.00 ₽', '700.00 ₽', '1 300.00 ₽'),
        item('2', 547, 35),
      ],
    ];
    const rows = parseOzonStatement(pages).rows;
    expect(rows).toHaveLength(3);
    expect(rows[1]?.text).toBe('Перевод собственных средств. Без НДС.');
  });

  it('шапка таблицы, повторённая на новой странице, не прилипает ни к назначению, ни к номеру документа', () => {
    const head = (top: number) => [
      item('Дата операции', 55, top),
      item('Сумма операции', 383, top),
      item('Назначение', 220, top - 14),
      item('Документ', 162, top - 22),
    ];
    const first = table([CARD], 429);
    const start = table([{ ...OWN, desc: ['Перевод', 'собственных'] }], first.bottom);
    const second = table([SELF_SBP], 700);
    const pages = [
      [...header('1 000.00 ₽'), ...first.items, ...start.items],
      [
        // шапка сразу над продолжением разорванной операции; слова бывают и отдельными кусками
        item('Дата', 55, 820),
        item('операции', 75, 820),
        item('Назначение', 220, 810),
        item('платежа', 262, 810),
        item('средств. Без', 220, 798),
        item('в', 220, 790),
        item('НДС.', 220, 782),
        ...head(760),
        ...second.items,
        ...footer(second.bottom - 10, '1 000.00 ₽', '700.00 ₽', '1 300.00 ₽'),
      ],
    ];
    const rows = parseOzonStatement(pages).rows;
    // короткая строка «в» после настоящего продолжения — часть назначения, а не шапка
    expect(rows[1]?.text).toBe('Перевод собственных средств. Без в НДС.');
    expect(rows[1]?.externalId).toBe('10000000207');
    expect(rows.map((r) => r.externalId)).toEqual(['10000000120', '10000000207', '10000000338']);
  });

  it('шапка и итоги читаются, даже если чтец PDF отдал двоеточие отдельным куском', () => {
    // «Владелец:» → «Владелец» + «:»; куски стоят на той же строке чуть правее.
    const split = onePage().map((page) =>
      page.flatMap((i) => {
        const at = i.str.indexOf(':');
        const isLabel = i.x < 60 && at > 0 && !/\d$/.test(i.str.slice(0, at));
        return isLabel ? [item(i.str.slice(0, at), i.x, i.y), item(i.str.slice(at), i.x + 1, i.y)] : [i];
      }),
    );
    expect(parseOzonStatement(split)).toMatchObject({
      openingBalance: 100_000,
      closingBalance: 130_000,
      period: { from: '2026-12-01', to: '2026-12-03' },
    });
  });

  it('тысячи могут разделяться неразрывным пробелом', () => {
    const nbsp = (s: string) => s.replace(/(\d) (\d{3})/g, '$1\u00A0$2');
    const pages = onePage().map((p) => p.map((i) => ({ ...i, str: nbsp(i.str) })));
    expect(parseOzonStatement(pages).rows[1]?.amount).toBe(100_000);
  });

  it('пустая выписка: нулевые итоги, остаток не меняется', () => {
    const s = parseOzonStatement([[...header('1 000.00 ₽'), ...footer(400, '0.00 ₽', '0.00 ₽', '1 000.00 ₽')]]);
    expect(s.rows).toEqual([]);
  });
});

describe('parseOzonStatement: проверка разбора', () => {
  it('разрыв в цепочке остатков — отказ', () => {
    const broken = onePage([CARD, { ...OWN, balance: '1 499.00 ₽' }, SELF_SBP]);
    expect(() => parseOzonStatement(broken)).toThrow(StatementError);
    expect(() => parseOzonStatement(broken)).toThrow(/не целиком/);
  });

  it('пропавшая операция (итоги банка больше) — отказ', () => {
    expect(() => parseOzonStatement(onePage([CARD, OWN]))).toThrow(StatementError);
    expect(() => parseOzonStatement(onePage(undefined, ['1 000.00 ₽', '701.00 ₽', '1 300.00 ₽']))).toThrow(
      /не целиком/,
    );
    expect(() => parseOzonStatement(onePage(undefined, ['999.00 ₽', '700.00 ₽', '1 300.00 ₽']))).toThrow(/не целиком/);
    expect(() => parseOzonStatement(onePage(undefined, ['1 000.00 ₽', '700.00 ₽', '1 301.00 ₽']))).toThrow(
      /не целиком/,
    );
  });

  it('не выписка Ozon: другой документ или нет остатков и итогов', () => {
    expect(() => parseOzonStatement([[item('Счёт на оплату', 50, 700)]])).toThrow(/не похоже на выписку/);
    expect(() => parseOzonStatement([[...header('1 000.00 ₽')]])).toThrow(/не похоже на выписку/);
    expect(() => parseOzonStatement([])).toThrow(/не похоже на выписку/);
  });
});

describe('ozonPresets', () => {
  const s = parseOzonStatement(onePage());
  const decide = (index: number, owner: string | null = s.owner) =>
    classifyRow(s.rows[index] as (typeof s.rows)[number], ozonPresets(owner), () => undefined);

  it('оплата картой импортируется, переводы своих средств и СБП себе пропускаются', () => {
    expect(decide(0)).toEqual({ action: 'import', categoryId: null, ruled: true });
    expect(decide(1)).toEqual({ action: 'skip', ruled: true });
    expect(decide(2)).toEqual({ action: 'skip', ruled: true });
  });

  it('СБП другому человеку не считается переводом себе', () => {
    expect(decide(2, 'Сидоров Сидор Сидорович')).toEqual({ action: 'import', categoryId: null, ruled: false });
    expect(decide(2, null)).toEqual({ action: 'import', categoryId: null, ruled: false });
  });
});

/** Выписка из одной операции с заданным назначением (всё выдумано). */
function single(desc: string[], amount: '+ 100.00 ₽' | '- 100.00 ₽') {
  const up = amount.startsWith('+');
  const body = table(
    [{ when: '03.12.2026 12:00:00', doc: ['1'], desc, amount, balance: up ? '1 100.00 ₽' : '900.00 ₽' }],
    429,
  );
  const totals = footer(
    body.bottom - 10,
    up ? '100.00 ₽' : '0.00 ₽',
    up ? '0.00 ₽' : '100.00 ₽',
    up ? '1 100.00 ₽' : '900.00 ₽',
  );
  return parseOzonStatement([[...header('1 000.00 ₽'), ...body.items, ...totals]]);
}

describe('ozonCard', () => {
  const row = (text: string) => ({ text }) as Parameters<typeof ozonCard>[0][number];

  it('последние четыре цифры карты из оплат; при нескольких картах — самая частая', () => {
    expect(
      ozonCard([
        row('Оплата товаров по карте 1111 сумма 10.00 в A B RU дата 2026-12-01 время 10:00:00'),
        row('Оплата товаров по карте 2222 сумма 10.00 в A B RU дата 2026-12-01 время 10:00:00'),
        row('Взнос наличных денежных средств по карте 2222 сумма 5.00 в ATM X RU'),
      ]),
    ).toBe('2222');
  });

  it('нет ни одной карты — null; число длиннее четырёх цифр картой не считается', () => {
    expect(ozonCard([row('Перевод собственных средств'), row('по карте 123456 что-то')])).toBeNull();
    expect(ozonCard([])).toBeNull();
  });
});

describe('настоящие формулировки банка', () => {
  const decide = (s: ReturnType<typeof single>) =>
    classifyRow(s.rows[0] as (typeof s.rows)[number], ozonPresets(s.owner), () => undefined);

  it.each([
    [['Для зачисления на', 'счет Петрова Петра.', 'Выплата заработной', 'платы'], '+ 100.00 ₽'],
    [['Выплата кешбека по', 'программе', 'лояльности'], '+ 100.00 ₽'],
    [['Платеж в пользу', 'Оператор, 9000000000.', 'НДС не облагается'], '- 100.00 ₽'],
  ] as const)('импортируется: %j', (desc, amount) => {
    expect(decide(single([...desc], amount))).toEqual({ action: 'import', categoryId: null, ruled: true });
  });

  it('пробелы перед знаками препинания, оставленные чтецом PDF, убираются', () => {
    const s = single(['Перевод по СБП', '. Получатель', ': Анна Ивановна К', '. Без НДС', ', договор 1'], '- 100.00 ₽');
    expect(s.rows[0]?.text).toBe('Перевод по СБП. Получатель: Анна Ивановна К. Без НДС, договор 1');
  });

  it('СБП от самого себя пропускается, хотя банк ставит пробел перед двоеточием', () => {
    const s = single(['Перевод A1 через СБП.', 'Отправитель', ': Пётр', 'Петрович П.'], '+ 100.00 ₽');
    expect(decide(s)).toEqual({ action: 'skip', ruled: true });
  });

  it.each([
    [['Взнос наличных', 'денежных средств по', 'карте 0000'], '+ 100.00 ₽'],
    [['Списание по переводу', 'денежных средств по', 'карте 0000'], '- 100.00 ₽'],
    [['Перевод клиенту', 'Банка. НДС не', 'облагается.'], '- 100.00 ₽'],
  ] as const)('решает пользователь (без правила): %j', (desc, amount) => {
    expect(decide(single([...desc], amount))).toEqual({ action: 'import', categoryId: null, ruled: false });
  });

  it('магазин: возврат по карте, покупка на Ozon (слово разорвано переносом), получатель платежа', () => {
    const refund = single(
      ['Возврат оплаты', 'товаров по карте', '0000 сумма 100.00 в', 'STROY MARKET', 'Moskva RU дата', '2026-12-03'],
      '+ 100.00 ₽',
    );
    const ozon = single(['Оплата', 'товаров/усл', 'уг на Платформе', 'Ozon, заказ № 1'], '- 100.00 ₽');
    const bill = single(['Платеж в пользу', 'Оператор, 9000000000.'], '- 100.00 ₽');
    expect([refund, ozon, bill].map((s) => s.rows[0]?.merchant)).toEqual(['STROY MARKET', 'Ozon', 'Оператор']);
  });
});
