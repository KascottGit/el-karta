import {
  copyDevice,
  nearestWall,
  roomAt,
  roomFacingWall,
  wallLength,
  type CopySite,
  type Device,
  type DeviceCopy,
  type FloorData,
  type Id,
  type Pt,
} from '@el-karta/core';
import { ceilingSite, siteAnchor } from './device-site';

type SiteFloor = Pick<FloorData, 'walls' | 'rooms'>;

/** Rounding in offsets summed from spacings must not push the last copy off its wall. */
const END_TOLERANCE = 1e-6;

/**
 * Where a copy of `original` goes for a point `at`, placed the way the original is (decision 4 of
 * M7): a wall device on the nearest wall face within `reach` metres, keeping its height; a ceiling
 * device on the ceiling of the room under `at`; a floor device at `at`, keeping its turn and size.
 * Null when there is no such place, so the copy is skipped.
 */
export function copySite(
  floor: SiteFloor,
  original: Device,
  at: Pt,
  reach: number,
): CopySite | null {
  const { placement } = original;
  switch (placement.kind) {
    case 'wall': {
      const hit = nearestWall(floor, at, reach);
      return hit ? wallSiteAt(floor, hit.wallId, hit.side, hit.offset, placement.height) : null;
    }
    case 'ceiling':
      return ceilingSite(floor, at);
    case 'floor':
      return { placement: { ...placement, at }, roomId: roomAt(floor, at) };
    case 'container':
      return null;
  }
}

/**
 * A copy of a wall device on its own wall and side, `offset` metres from end `a`; null past either
 * end or when the original is not on a wall.
 */
export function alongWallSite(floor: SiteFloor, original: Device, offset: number): CopySite | null {
  const { placement } = original;
  if (placement.kind !== 'wall') return null;
  return wallSiteAt(floor, placement.wallId, placement.side, offset, placement.height);
}

function wallSiteAt(
  floor: SiteFloor,
  wallId: Id,
  side: 'left' | 'right',
  offset: number,
  height: number,
): CopySite | null {
  const wall = floor.walls[wallId];
  if (!wall) return null;
  const length = wallLength(wall);
  if (offset < -END_TOLERANCE || offset > length + END_TOLERANCE) return null;
  const clamped = Math.min(length, Math.max(0, offset));
  return {
    placement: { kind: 'wall', wallId, offset: clamped, side, height },
    roomId: roomFacingWall(floor, wall, clamped, side),
  };
}

/** The copy of `original` at `site`, with fresh ids, ready for core `addCopies`. */
export const copyAt = (
  original: Device,
  site: CopySite,
  newId: () => Id = () => crypto.randomUUID(),
): DeviceCopy => ({ from: original.id, device: copyDevice(original, newId(), site, newId) });

/** The plan point a device's copies are laid out from (its marker, or its centre). */
export const copyAnchor = (floor: SiteFloor, device: Device): Pt | null =>
  siteAnchor(floor, device);
