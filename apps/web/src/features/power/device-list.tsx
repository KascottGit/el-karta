import { findDevice, type Device } from '@el-karta/core';
import { useModelStore } from '@/model/store';
import { joinSummary } from '@/features/floorplan/fields/summary';
import { LinkMark } from '@/features/linked/link-mark';
import { useLinkRoles } from '@/features/linked/use-link-roles';
import { deviceRoomName } from '@/features/devices/device-selection';
import { deviceTypeName } from '@/features/devices/type-name';

/**
 * Devices at the other end of a breaker's or switch's connections, each with its floor and room,
 * since they may be anywhere in the building.
 */
export function DeviceList({
  title,
  devices,
  empty,
}: {
  title: string;
  devices: readonly Device[];
  empty: string;
}) {
  const model = useModelStore((s) => s.model);
  const roles = useLinkRoles();
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">{title}</h3>
      {devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-md border text-sm">
          {devices.map((device) => {
            const floor = model && findDevice(model, device.id)?.floor;
            return (
              <li key={device.id} className="flex min-h-11 items-center px-3">
                <LinkMark role={roles.get(device.id) === 'focus' ? 'focus' : undefined}>
                  {joinSummary([
                    device.label || deviceTypeName(device),
                    floor?.name,
                    floor && deviceRoomName(floor, device),
                  ])}
                </LinkMark>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
