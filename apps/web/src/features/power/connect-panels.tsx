import { findDevice } from '@el-karta/core';
import { controlledBy, controls, POWER_PORTS } from '@el-karta/plugin-power';
import { Cable } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { joinSummary } from '@/features/floorplan/fields/summary';
import { deviceTypeName } from '@/features/devices/type-name';
import { useConnectStore } from './connect-store';
import { finishConnect, membersOf, startConnect } from './connect-tool';
import { hasPowerPort } from './feeding';
import { DeviceList } from './device-list';
import type { PowerDevice } from './power-edits';

/** The connect tool's panel: its source, what is connected to it on every floor, and "Klar". */
export function ConnectToolPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const source = useConnectStore((s) => s.source);
  const model = useModelStore((s) => s.model);
  const device = source && model ? findDevice(model, source.id)?.device : undefined;
  const done = (
    <Button
      type="button"
      className="min-h-11"
      onClick={() => {
        finishConnect(ctx);
      }}
    >
      {t('power.connect.done')}
    </Button>
  );
  if (!source || !model || !device) {
    return (
      <PanelSection
        icon={Cable}
        title={t('power.connect.tool')}
        actions={done}
        hint={{ id: 'power.connect.start', text: t('power.connect.noSourceHint') }}
      />
    );
  }
  const members = membersOf(model, source).map((link) => link.device);
  const circuit = source.kind === 'circuit';
  return (
    <PanelSection
      icon={Cable}
      title={t(circuit ? 'power.connect.addLoads' : 'power.connect.chooseLights')}
      summary={joinSummary([
        device.label || deviceTypeName(device),
        circuit
          ? t('power.breaker.loads', { count: members.length })
          : t('power.connect.lights', { count: members.length }),
      ])}
      actions={done}
      hint={
        circuit
          ? { id: 'power.connect.circuit', text: t('power.connect.circuitHint') }
          : { id: 'power.connect.control', text: t('power.connect.controlHint') }
      }
    >
      <DeviceList
        title={t(circuit ? 'power.breaker.loadsTitle' : 'power.controls')}
        devices={members}
        empty={t(circuit ? 'power.breaker.noLoads' : 'power.noControls')}
      />
    </PanelSection>
  );
}

/**
 * A switch's lights ("Styr", with "Välj lampor" to change them in the connect tool) or a light's
 * switches ("Styrs av").
 */
export function ControlLinks({ device }: { device: PowerDevice }) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  if (!model) return null;
  if (hasPowerPort(device, POWER_PORTS.controlOut)) {
    return (
      <>
        <DeviceList
          title={t('power.controls')}
          devices={controls(model, device.id).map((link) => link.device)}
          empty={t('power.noControls')}
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            startConnect({ id: device.id, kind: 'control' });
          }}
        >
          {t('power.connect.chooseLights')}
        </Button>
      </>
    );
  }
  if (!hasPowerPort(device, POWER_PORTS.controlIn)) return null;
  return (
    <DeviceList
      title={t('power.controlledBy')}
      devices={controlledBy(model, device.id).map((link) => link.device)}
      empty={t('power.noSwitches')}
    />
  );
}
