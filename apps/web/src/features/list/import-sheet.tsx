import type { Device } from '@el-karta/core';
import {
  CIRCUIT_FIELDS,
  defaultMapping,
  defaultPanelValue,
  importCircuitList,
  panelValues,
  parseCircuitRows,
  planCircuitImport,
  POSITIONAL_FIELDS,
  rowsOfPanel,
  type CircuitField,
} from '@el-karta/plugin-power';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { SheetDialog } from '@/ui/sheet-dialog';
import { readCsvFile } from './import-file';

const IGNORE = '';

const fieldLabel = (field: CircuitField, t: TFunction) =>
  field === 'panel' ? t('list.import.panel') : t(`list.columns.${field}`);

const poles = (poles: number | undefined, phase: string | undefined, t: TFunction) =>
  poles === 3 ? t('power.breaker.poles', { poles: 3 }) : (phase ?? '');

function ImportContent({ panel, onClose }: { panel: Device; onClose: () => void }) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  const [table, setTable] = useState<string[][] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [header, setHeader] = useState(false);
  const [fields, setFields] = useState<(CircuitField | null)[]>([]);
  const [panelValue, setPanelValue] = useState<string | undefined>(undefined);

  const dataRows = useMemo(() => (table ? table.slice(header ? 1 : 0) : []), [table, header]);
  const parsed = useMemo(() => parseCircuitRows(dataRows, fields), [dataRows, fields]);
  const panels = useMemo(() => panelValues(parsed), [parsed]);
  const activePanel =
    panelValue !== undefined && panels.includes(panelValue)
      ? panelValue
      : defaultPanelValue(panels, panel.label);
  const selected = useMemo(() => rowsOfPanel(parsed, activePanel), [parsed, activePanel]);
  const plan = useMemo(
    () => (model ? planCircuitImport(model, panel.id, selected) : []),
    [model, panel.id, selected],
  );

  const importable = plan.filter((p) => p.slot !== null).length;

  const load = async (file: File) => {
    try {
      const rows = await readCsvFile(file);
      const mapping = defaultMapping(rows[0]);
      setTable(rows);
      setHeader(mapping.header);
      setFields(mapping.fields);
      setPanelValue(undefined);
      setReadFailed(false);
    } catch {
      setTable(null);
      setReadFailed(true);
    }
  };

  const toggleHeader = (on: boolean) => {
    if (!table) return;
    const first = table[0] ?? [];
    setHeader(on);
    setFields(
      on ? defaultMapping(first).fields : first.map((_, i) => POSITIONAL_FIELDS[i] ?? null),
    );
  };

  const columnCount = Math.max(0, ...(table ?? []).map((r) => r.length));
  const columnName = (i: number) =>
    (header ? table?.[0]?.[i]?.trim() : '') || t('list.import.column', { n: i + 1 });
  const fieldOptions = [
    { value: IGNORE, label: t('list.import.ignore') },
    ...CIRCUIT_FIELDS.map((f) => ({ value: f, label: fieldLabel(f, t) })),
  ];
  const warned = (index: number) => parsed.find((r) => r.index === index)?.warnings ?? [];

  return (
    <>
      <div className="flex items-center gap-1 border-b p-1">
        <div className="min-w-0 flex-1 px-2">
          <h1 className="truncate text-base font-medium">{t('list.import.title')}</h1>
          {table && (
            <p className="text-xs text-muted-foreground">
              {t('list.import.count', { count: importable })}
            </p>
          )}
        </div>
        <Dialog.Close asChild>
          <IconButton aria-label={t('list.import.close')}>
            <X aria-hidden />
          </IconButton>
        </Dialog.Close>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto overscroll-contain p-3">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted-foreground">
            {t('list.import.file')}
          </span>
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="block min-h-11 w-full text-sm"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file);
            }}
          />
        </label>
        {readFailed && (
          <p role="alert" className="text-sm text-destructive">
            {t('list.import.readError')}
          </p>
        )}
        {table && table.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('list.import.empty')}</p>
        )}
        {table && table.length > 0 && (
          <>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5"
                checked={header}
                onChange={(e) => {
                  toggleHeader(e.target.checked);
                }}
              />
              {t('list.import.header')}
            </label>
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">
                {t('list.import.columns')}
              </legend>
              {Array.from({ length: columnCount }, (_, i) => (
                <SelectField
                  key={i}
                  label={columnName(i)}
                  value={fields[i] ?? IGNORE}
                  options={fieldOptions}
                  onChange={(value) => {
                    setFields((prev) => {
                      const next = Array.from({ length: columnCount }, (_, j) => prev[j] ?? null);
                      const field = CIRCUIT_FIELDS.find((f) => f === value) ?? null;
                      // A field lives in one column.
                      return next.map((f, j) => (j === i ? field : f === field ? null : f));
                    });
                  }}
                />
              ))}
            </fieldset>
            {panels.length > 0 && (
              <SelectField
                label={t('list.import.panelRows')}
                value={activePanel ?? ''}
                options={panels.map((p) => ({ value: p, label: p }))}
                onChange={setPanelValue}
              />
            )}
            <p className="text-xs text-muted-foreground">{t('list.import.hint')}</p>
            {plan.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('list.import.none')}</p>
            ) : (
              <div className="overflow-auto">
                <table
                  aria-label={t('list.import.table')}
                  className="w-full min-w-max border-collapse text-left text-sm"
                >
                  <thead>
                    <tr className="border-b">
                      {[
                        t('list.import.slot'),
                        t('list.columns.designation'),
                        t('list.columns.rating'),
                        t('list.columns.phase'),
                        t('list.columns.kind'),
                        t('list.columns.circuit'),
                        t('list.import.status'),
                      ].map((label) => (
                        <th
                          key={label}
                          className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {plan.map(({ row, slot, existing, label }) => {
                      const warnings = warned(row.index);
                      return (
                        <tr key={row.index} data-slot={slot} className="border-b align-top">
                          <td className="px-2 py-1.5">{slot === null ? '' : slot + 1}</td>
                          <td className="px-2 py-1.5 font-medium">{label}</td>
                          <td className="px-2 py-1.5">{row.props.rating ?? ''}</td>
                          <td className="px-2 py-1.5">
                            {poles(row.props.poles, row.props.phase, t)}
                          </td>
                          <td className="px-2 py-1.5">{row.props.kind ?? ''}</td>
                          <td className="px-2 py-1.5">{row.props.circuit ?? ''}</td>
                          <td className="px-2 py-1.5">
                            {slot === null
                              ? t('list.import.skipped')
                              : existing === null
                                ? t('list.import.new')
                                : t('list.import.update')}
                            {slot === null && (
                              <div className="text-xs text-warning">
                                <strong>{t('list.import.warning')}</strong>{' '}
                                {t('list.import.noRoom')}
                              </div>
                            )}
                            {warnings.length > 0 && (
                              <div className="text-xs text-warning">
                                <strong>{t('list.import.warning')}</strong>{' '}
                                {warnings
                                  .map((w) =>
                                    t('list.import.warningText', {
                                      field: fieldLabel(w.field, t),
                                      value: w.value,
                                    }),
                                  )
                                  .join('; ')}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
      <div className="border-t p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <Button
          type="button"
          className="min-h-11 w-full"
          disabled={importable === 0}
          onClick={() => {
            modelStore
              .getState()
              .apply(importCircuitList(panel.id, selected, () => crypto.randomUUID()));
            onClose();
          }}
        >
          {t('list.import.apply')}
        </Button>
      </div>
    </>
  );
}

/**
 * Imports a circuit list from a CSV file as the breakers of one panel (decision 9 of M7): pick the
 * file, check the column mapping and the panel, read the preview, then one edit writes it. The
 * sheet closes and the panel stays selected, so its "Säkringar" list shows the result.
 */
export function ImportSheet({
  panel,
  open,
  onOpenChange,
}: {
  panel: Device;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <SheetDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('list.import.title')}
      testId="circuit-import-sheet"
    >
      <ImportContent
        panel={panel}
        onClose={() => {
          onOpenChange(false);
        }}
      />
    </SheetDialog>
  );
}
