import type { EditorExtension } from '@/features/floorplan/canvas/extension';
import { cellSearch, deviceSearch, roomSearch, zoneSearch } from './core-providers';

/** What the search sheet finds without any domain: devices on the plan, rooms, zones and grid locations. */
export const searchExtension: EditorExtension = {
  id: 'search',
  search: [deviceSearch, roomSearch, zoneSearch, cellSearch],
};
