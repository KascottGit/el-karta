import { wallLength, type Wall } from '@el-karta/core';
import type { TFunction } from 'i18next';
import { sharedValue } from '../fields/numbers';
import { centimetresText, joinSummary, metresText } from '../fields/summary';

/**
 * The wall panel's summary, such as "2,60 m · 15 cm · 2,40 m hög": the length of a single wall,
 * then the thickness and height the walls share. A wall without its own height has the floor's.
 */
export function wallSummary(t: TFunction, walls: readonly Wall[], floorHeight: number): string {
  const thickness = sharedValue(walls.map((w) => w.thickness));
  const height = sharedValue(walls.map((w) => w.height ?? floorHeight));
  return joinSummary([
    walls.length === 1 && walls[0] && metresText(t, wallLength(walls[0])),
    thickness.value !== undefined && centimetresText(t, thickness.value),
    height.value !== undefined && t('walls.heightSummary', { height: metresText(t, height.value) }),
  ]);
}
