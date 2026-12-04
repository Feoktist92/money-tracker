import { sheetBottomPadding } from './sheetBottomPadding';

describe('sheetBottomPadding', () => {
  it('без клавиатуры — отступ от нижнего края и системной панели', () => {
    expect(sheetBottomPadding(0, 0)).toBe(16);
    expect(sheetBottomPadding(24, 0)).toBe(40);
  });

  it('с клавиатурой высота клавиатуры и панель навигации складываются', () => {
    expect(sheetBottomPadding(24, 300)).toBe(16 + 300 + 24);
    expect(sheetBottomPadding(0, 300)).toBe(316);
  });
});
