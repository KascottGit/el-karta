import { addCopies, type CopySite, type Device } from '@el-karta/core';
import { Copy } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import { editorStore, useEditorStore } from '@/features/floorplan/editor-store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { DecimalField } from '@/features/floorplan/fields/decimal-field';
import { FieldGrid } from '@/features/floorplan/fields/field';
import { SelectField } from '@/features/floorplan/fields/select-field';
import {
  ARRAY_MAX_COUNT,
  ARRAY_MIN_COUNT,
  arraySites,
  arrayTotal,
  effectiveParams,
  type ArrayDirection,
  type ArrayMode,
  type ArrayParams,
} from './array';
import { setArrayActive, setArrayParams, useArrayStore } from './array-store';
import { CopyGhosts } from './copy-ghosts';
import { arrayOriginal } from './device-selection';
import { copyAt } from './replicate';

const newId = () => crypto.randomUUID();

interface ArrayPlan {
  original: Device;
  params: ArrayParams;
  /** Empty while the panel is not set up, and while the values are invalid. */
  sites: CopySite[];
  skipped: number;
}

/** The copies the panel's values make of the selected device; the sites are computed only while active. */
function useArrayPlan(floorId: string): ArrayPlan | null {
  const floor = useModelStore((s) => s.model?.floors[floorId]);
  const selection = useEditorStore((s) => s.selection);
  const stored = useArrayStore((s) => s.params);
  const active = useArrayStore((s) => s.active);
  const original = floor ? arrayOriginal(selection, floor) : null;
  const data = floor?.data;
  return useMemo(() => {
    if (!data || !original) return null;
    const params = effectiveParams(original, stored);
    const none = { original, params, sites: [], skipped: 0 };
    if (!active || arrayTotal(params) > ARRAY_MAX_COUNT) return none;
    return { ...none, ...arraySites(data, original, params) };
  }, [data, original, stored, active]);
}

/**
 * The copies "Upprepa" would store, faded, on the overlays so a field change redraws only them and
 * not the devices layer.
 */
export function ArrayPreview({ ctx }: { ctx: CanvasContext }) {
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const plan = useArrayPlan(ctx.floorId);
  const devices = useMemo(() => {
    if (!plan) return [];
    // Ghosts only need distinct ids; real ones are made on "Placera".
    let n = 0;
    const previewId = () => `array-preview-${n++}`;
    return plan.sites.map((site) => copyAt(plan.original, site, previewId).device);
  }, [plan]);
  if (!data || devices.length === 0) return null;
  return <CopyGhosts data={data} devices={devices} />;
}

/** "Upprepa" for one selected device: a row or a grid of copies, previewed before it is stored. */
export function ArrayPanel({ ctx }: { ctx: CanvasContext }) {
  const plan = useArrayPlan(ctx.floorId);
  if (!plan) return null;
  return <ArrayForm key={plan.original.id} ctx={ctx} plan={plan} />;
}

const isWhole = (n: number) => Number.isInteger(n);
const isPositive = (n: number) => n > 0;
const WALL_DIRECTIONS: readonly ArrayDirection[] = ['b', 'a'];
const PLAN_DIRECTIONS: readonly ArrayDirection[] = ['east', 'south', 'west', 'north'];

function ArrayForm({ ctx, plan }: { ctx: CanvasContext; plan: ArrayPlan }) {
  const { t } = useTranslation();
  const active = useArrayStore((s) => s.active);
  const { original, params, sites, skipped } = plan;
  const wall = original.placement.kind === 'wall';
  // The preview must not outlive the panel.
  useEffect(
    () => () => {
      setArrayActive(false);
    },
    [],
  );
  const count = arrayTotal(params);
  const invalid = count < ARRAY_MIN_COUNT || count > ARRAY_MAX_COUNT;

  return (
    <PanelSection icon={Copy} title={t('bulk.array.title')}>
      {!active ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setArrayActive(true);
          }}
        >
          {t('bulk.array.start')}
        </Button>
      ) : (
        <>
          {!wall && (
            <SelectField
              label={t('bulk.array.mode')}
              value={params.mode}
              options={[
                { value: 'row', label: t('bulk.array.modeRow') },
                { value: 'grid', label: t('bulk.array.modeGrid') },
              ]}
              onChange={(value) => {
                setArrayParams({ mode: value === 'grid' ? 'grid' : ('row' satisfies ArrayMode) });
              }}
            />
          )}
          {params.mode === 'row' ? (
            <>
              <FieldGrid columns={2}>
                <DecimalField
                  label={t('bulk.array.count')}
                  value={params.count}
                  digits={0}
                  accept={(n) => isWhole(n) && n >= ARRAY_MIN_COUNT && n <= ARRAY_MAX_COUNT}
                  onCommit={(count) => {
                    setArrayParams({ count });
                  }}
                />
                <DecimalField
                  label={t('bulk.array.spacing')}
                  value={params.spacing}
                  digits={2}
                  unit="m"
                  accept={isPositive}
                  onCommit={(spacing) => {
                    setArrayParams({ spacing });
                  }}
                />
              </FieldGrid>
              <SelectField
                label={t('bulk.array.direction')}
                value={params.direction}
                options={(wall ? WALL_DIRECTIONS : PLAN_DIRECTIONS).map((d) => ({
                  value: d,
                  label: t(`bulk.array.directions.${d}`),
                }))}
                onChange={(value) => {
                  const direction = [...WALL_DIRECTIONS, ...PLAN_DIRECTIONS].find(
                    (d) => d === value,
                  );
                  if (direction) setArrayParams({ direction });
                }}
              />
            </>
          ) : (
            <>
              <FieldGrid columns={2}>
                <DecimalField
                  label={t('bulk.array.columns')}
                  value={params.columns}
                  digits={0}
                  accept={(n) => isWhole(n) && n >= 1 && n <= ARRAY_MAX_COUNT}
                  onCommit={(columns) => {
                    setArrayParams({ columns });
                  }}
                />
                <DecimalField
                  label={t('bulk.array.rows')}
                  value={params.rows}
                  digits={0}
                  accept={(n) => isWhole(n) && n >= 1 && n <= ARRAY_MAX_COUNT}
                  onCommit={(rows) => {
                    setArrayParams({ rows });
                  }}
                />
              </FieldGrid>
              <FieldGrid columns={2}>
                <DecimalField
                  label={t('bulk.array.spacingX')}
                  value={params.spacingX}
                  digits={2}
                  unit="m"
                  accept={isPositive}
                  onCommit={(spacingX) => {
                    setArrayParams({ spacingX });
                  }}
                />
                <DecimalField
                  label={t('bulk.array.spacingY')}
                  value={params.spacingY}
                  digits={2}
                  unit="m"
                  accept={isPositive}
                  onCommit={(spacingY) => {
                    setArrayParams({ spacingY });
                  }}
                />
              </FieldGrid>
            </>
          )}
          {invalid && (
            <p className="text-sm text-destructive" data-testid="array-invalid">
              {t('bulk.array.invalid', { min: ARRAY_MIN_COUNT, max: ARRAY_MAX_COUNT })}
            </p>
          )}
          {skipped > 0 && (
            <p className="text-sm text-muted-foreground" data-testid="array-skipped">
              {t('bulk.array.skipped', { count: skipped })}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              className="min-h-11 flex-1"
              disabled={sites.length === 0}
              onClick={() => {
                const copies = sites.map((site) => copyAt(original, site, newId));
                modelStore.getState().apply(
                  addCopies(
                    ctx.floorId,
                    copies.map((c) => [c]),
                    newId,
                  ),
                );
                // One set per copy keeps each copy's breaker and switch; the row is selected whole.
                editorStore
                  .getState()
                  .select([
                    { collection: 'devices', id: original.id },
                    ...copies.map((c) => ({ collection: 'devices' as const, id: c.device.id })),
                  ]);
              }}
            >
              {sites.length === 0
                ? t('bulk.array.placeNone')
                : t('bulk.array.place', { count: sites.length })}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setArrayActive(false);
              }}
            >
              {t('bulk.array.cancel')}
            </Button>
          </div>
        </>
      )}
    </PanelSection>
  );
}
