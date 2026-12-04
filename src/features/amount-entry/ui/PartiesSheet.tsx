import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ActionButton } from '@/shared/ui/ActionButton';
import { Chips } from '@/shared/ui/Chips';
import { PickerSheet } from '@/shared/ui/PickerSheet';

import { partyOptions, resolveParty } from '../model/partyOptions';
import type { EntryChoices, EntrySession, Party } from '../model/session';

/**
 * Выбор счёта и категории правимой операции. Набор полей зависит от вида: расход — счёт и категория расходов, доход —
 * счёт и категория доходов, перевод — «со счёта» и «на счёт» (счёт другой стороны недоступен). Выбор применяется сразу,
 * «Готово» закрывает окно. Вид операции не меняется.
 */
export function PartiesSheet({
  session,
  choices,
  onChange,
  onClose,
}: {
  session: EntrySession;
  choices: EntryChoices;
  onChange: (session: EntrySession) => void;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const picker = (
    label: string,
    list: readonly Party[],
    current: Party,
    set: (party: Party) => void,
    exclude?: string,
  ) => (
    <Chips
      label={label}
      options={partyOptions(list, current, exclude)}
      value={current.id}
      onChange={(id) => set(resolveParty(list, current, id))}
      onSurface
    />
  );

  return (
    <PickerSheet title="Счёт и категория" onClose={onClose}>
      <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={styles.content}>
        {session.type === 'transfer' ? (
          <>
            {picker(
              'Со счёта',
              choices.accounts,
              session.from,
              (from) => onChange({ ...session, from }),
              session.to.id,
            )}
            {picker('На счёт', choices.accounts, session.to, (to) => onChange({ ...session, to }), session.from.id)}
          </>
        ) : (
          <>
            {picker('Счёт', choices.accounts, session.account, (account) => onChange({ ...session, account }))}
            {session.type === 'expense'
              ? picker('Категория', choices.expenseCategories, session.category, (category) =>
                  onChange({ ...session, category }),
                )
              : picker('Категория', choices.incomeCategories, session.category, (category) =>
                  onChange({ ...session, category }),
                )}
          </>
        )}
      </ScrollView>
      <View style={styles.done}>
        <ActionButton label="Готово" onPress={onClose} />
      </View>
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingBottom: 8 },
  done: { paddingTop: 4 },
});
