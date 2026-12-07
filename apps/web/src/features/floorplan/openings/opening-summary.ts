import type { Opening } from '@el-karta/core';
import type { TFunction } from 'i18next';
import { sharedValue } from '../fields/numbers';
import { joinSummary, metresText, sizeText } from '../fields/summary';

/**
 * The opening panel's summary, such as "1,20 × 1,30 m · bröstning 0,90 m": the size and the sill
 * height the openings share.
 */
export function openingSummary(t: TFunction, openings: readonly Opening[]): string {
  const width = sharedValue(openings.map((o) => o.width)).value;
  const height = sharedValue(openings.map((o) => o.height)).value;
  const sill = sharedValue(openings.map((o) => o.sill));
  return joinSummary([
    width !== undefined && height !== undefined && sizeText(t, width, height),
    !sill.mixed &&
      sill.value !== undefined &&
      t('openings.sillSummary', { sill: metresText(t, sill.value) }),
  ]);
}
