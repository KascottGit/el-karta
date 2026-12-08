import { deviceRoomId, type Device, type FloorRecord } from '@el-karta/core';
import type { ModelState } from '@/model/store';
import type { EditorState } from '@/features/floorplan/editor-store';

export const hasDeviceSelected = (editor: EditorState, model: ModelState) => {
  const devices = editor.floorId ? model.model?.floors[editor.floorId]?.data.devices : undefined;
  return !!devices && editor.selection.some((s) => s.collection === 'devices' && s.id in devices);
};

/** Two or more devices of the open floor are selected. */
export const hasDevicesSelected = (editor: EditorState, model: ModelState) => {
  const devices = editor.floorId ? model.model?.floors[editor.floorId]?.data.devices : undefined;
  return (
    !!devices &&
    editor.selection.filter((s) => s.collection === 'devices' && s.id in devices).length > 1
  );
};

/** The room a device belongs to, or whose ceiling it hangs from. */
export function deviceRoomName(floor: FloorRecord, device: Device): string | undefined {
  const roomId = deviceRoomId(device);
  return roomId === undefined ? undefined : floor.data.rooms[roomId]?.name;
}
