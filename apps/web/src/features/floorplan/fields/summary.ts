import type { TFunction } from 'i18next';
import { formatDecimal } from './numbers';

/** A panel header's one-line summary: the parts that are known, joined with a middle dot. */
export const joinSummary = (parts: readonly (string | null | undefined | false)[]): string =>
  parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' · ');

/** A length in metres to the centimetre, such as "2,60 m". */
export const metresText = (t: TFunction, metres: number) =>
  t('fields.metresValue', { value: formatDecimal(metres, 2, 2) });

/** A thickness in centimetres, such as "15 cm". */
export const centimetresText = (t: TFunction, metres: number) =>
  t('fields.centimetresValue', { value: formatDecimal(metres * 100, 1) });

/** Width by height (or depth) in metres, such as "0,90 × 2,10 m". */
export const sizeText = (t: TFunction, a: number, b: number) =>
  t('fields.sizeValue', { a: formatDecimal(a, 2, 2), b: formatDecimal(b, 2, 2) });

/** An area in square metres to one decimal, such as "12,5 m²". */
export const areaText = (t: TFunction, squareMetres: number) =>
  t('fields.areaValue', { value: formatDecimal(squareMetres, 1) });
