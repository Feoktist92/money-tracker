import type { ReportType } from '@/entities/transaction';
import type { Delta } from '@/shared/lib/report';
import { useTokens } from '@/shared/theme/useTokens';
import { AppText } from '@/shared/ui/AppText';

import { deltaSentence, deltaSpoken, deltaTone } from '../model/deltaText';

/**
 * Фраза про изменение к прошлому периоду («На 1 200 ₽ больше, чем в ноябре (+11%)»): рост расходов красным, падение
 * акцентом, у доходов наоборот. Смысл не держится на цвете: направление названо словами.
 */
export function DeltaText({ delta, type, than }: { delta: Delta; type: ReportType; than: string }) {
  const t = useTokens();
  const tone = deltaTone(delta, type);
  const color = tone === 'bad' ? t.over.text : tone === 'good' ? t.accent : t.inkSecondary;
  return (
    <AppText variant="label" color={color} accessibilityLabel={`Изменение: ${deltaSpoken(delta, than)}`}>
      {deltaSentence(delta, than)}
    </AppText>
  );
}
