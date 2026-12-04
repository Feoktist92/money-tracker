/** Категории для строк выписки без выбранной категории: создаются при первом импорте. */
export const DEFAULT_CATEGORY = {
  expense: { name: 'Без категории', icon: 'shapes', color: 'slate' },
  income: { name: 'Прочие доходы', icon: 'shapes', color: 'slate' },
} as const;
