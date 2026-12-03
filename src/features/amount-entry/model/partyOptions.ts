import type { Party } from './session';

export interface PartyOption {
  value: string;
  label: string;
}

/**
 * Варианты счёта или категории для выбора при правке: активные из списка плюс текущий, если его там нет (он в архиве):
 * без него операцию с архивным счётом нельзя было бы сохранить, не поменяв счёт. `exclude` — id, которого в списке
 * быть не должно (у перевода счёт на другой стороне: «на тот же счёт» не выбрать).
 */
export function partyOptions(list: readonly Party[], current: Party, exclude?: string): PartyOption[] {
  const options = list.map(({ id, name }) => ({ value: id, label: name }));
  if (!list.some((party) => party.id === current.id))
    options.push({ value: current.id, label: `${current.name} (в архиве)` });
  return options.filter((option) => option.value !== exclude);
}

/** Выбранный id → счёт или категория: из списка, а если выбран текущий архивный — он сам. */
export function resolveParty(list: readonly Party[], current: Party, id: string): Party {
  return list.find((party) => party.id === id) ?? (current.id === id ? current : { id, name: id });
}
