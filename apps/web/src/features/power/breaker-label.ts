import type { Device } from '@el-karta/core';
import { PowerProps } from '@el-karta/plugin-power';
import type { TFunction } from 'i18next';
import { joinSummary } from '@/features/floorplan/fields/summary';

/**
 * A breaker as one line, `F3 · 16 A · L2 · Kök uttag · 5 enheter`, leaving out what is unknown. The
 * phase is shown only for a 1-pole breaker; a 3-pole one says so instead.
 */
export function breakerLine(breaker: Device, t: TFunction, loads?: number): string {
  const parsed = PowerProps.breaker.safeParse(breaker.props);
  const props = parsed.success ? parsed.data : {};
  const { placement } = breaker;
  return joinSummary([
    placement.kind === 'container' && t('power.breaker.slot', { n: placement.slot + 1 }),
    props.rating !== undefined && t('power.breaker.rating', { rating: props.rating }),
    props.poles === 3 ? t('power.breaker.poles', { poles: 3 }) : props.phase,
    props.circuit,
    loads !== undefined && t('power.breaker.loads', { count: loads }),
  ]);
}
