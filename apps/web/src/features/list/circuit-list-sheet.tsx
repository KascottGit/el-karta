import type { Device } from '@el-karta/core';
import { BREAKER_KINDS, circuitRows, PHASES } from '@el-karta/plugin-power';
import { Download, Printer, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { LinkMark } from '@/features/linked/link-mark';
import { focusDevice } from '@/features/linked/focus-device';
import { useLinkRoles } from '@/features/linked/use-link-roles';
import { useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { Input } from '@/ui/input';
import { SheetDialog } from '@/ui/sheet-dialog';
import {
  circuitCsv,
  columnLabels,
  csvFileName,
  filterRows,
  NO_FILTERS,
  rowCells,
  type ListFilters,
} from './circuit-table';
import { downloadText } from './download-text';

const CHECKBOX = 'flex min-h-11 items-center gap-2 text-sm';

function Filters({
  filters,
  onChange,
}: {
  filters: ListFilters;
  onChange: (next: ListFilters) => void;
}) {
  const { t } = useTranslation();
  const any = { value: '', label: t('list.filters.any') };
  const set = (patch: Partial<ListFilters>) => {
    onChange({ ...filters, ...patch });
  };
  return (
    <div className="grid grid-cols-2 items-end gap-2 border-b p-2 print:hidden md:grid-cols-4">
      <Input
        type="search"
        value={filters.text}
        aria-label={t('list.filters.text')}
        placeholder={t('list.filters.text')}
        className="col-span-2 h-11 md:col-span-4"
        onChange={(e) => {
          set({ text: e.target.value });
        }}
      />
      <SelectField
        label={t('list.filters.phase')}
        value={filters.phase}
        options={[any, ...PHASES.map((p) => ({ value: p, label: p }))]}
        onChange={(phase) => {
          set({ phase });
        }}
      />
      <SelectField
        label={t('list.filters.kind')}
        value={filters.kind}
        options={[any, ...BREAKER_KINDS.map((k) => ({ value: k, label: k }))]}
        onChange={(kind) => {
          set({ kind });
        }}
      />
      <label className={CHECKBOX}>
        <input
          type="checkbox"
          className="size-5"
          checked={filters.unlabelled}
          onChange={(e) => {
            set({ unlabelled: e.target.checked });
          }}
        />
        {t('list.filters.unlabelled')}
      </label>
      <label className={CHECKBOX}>
        <input
          type="checkbox"
          className="size-5"
          checked={filters.showFree}
          onChange={(e) => {
            set({ showFree: e.target.checked });
          }}
        />
        {t('list.filters.showFree')}
      </label>
    </div>
  );
}

function CircuitList({
  panel,
  ctx,
  onClose,
}: {
  panel: Device;
  ctx: Pick<CanvasContext, 'openFloor'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  const roles = useLinkRoles();
  const [filters, setFilters] = useState(NO_FILTERS);
  const rows = useMemo(() => (model ? circuitRows(model, panel.id) : []), [model, panel.id]);
  const shown = useMemo(() => filterRows(rows, filters), [rows, filters]);
  if (!model) return null;
  const panelName = panel.label || t(`power.types.${panel.type}`, { defaultValue: panel.type });
  const date = new Date().toLocaleDateString('sv-SE');

  return (
    <>
      <div className="flex items-center gap-1 border-b p-1 print:border-0">
        <div className="min-w-0 flex-1 px-2">
          <h1 className="truncate text-base font-medium">
            {t('list.title', { panel: panelName })}
          </h1>
          <p className="hidden text-sm print:block">
            {t('list.printedLine', { project: model.project.name, date })}
          </p>
          <p className="text-xs text-muted-foreground print:hidden">
            {t('list.count', { count: shown.length })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 print:hidden"
          onClick={() => {
            downloadText(csvFileName(panelName), circuitCsv(shown, t), 'text/csv;charset=utf-8');
          }}
        >
          <Download aria-hidden />
          <span className="max-md:sr-only">{t('list.csv')}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 print:hidden"
          onClick={() => {
            window.print();
          }}
        >
          <Printer aria-hidden />
          <span className="max-md:sr-only">{t('list.print')}</span>
        </Button>
        <Dialog.Close asChild>
          <IconButton aria-label={t('list.close')} className="print:hidden">
            <X aria-hidden />
          </IconButton>
        </Dialog.Close>
      </div>
      <Filters filters={filters} onChange={setFilters} />
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain print:overflow-visible">
        {shown.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('list.none')}</p>
        ) : (
          <table
            aria-label={t('list.table', { panel: panelName })}
            className="w-full min-w-max border-collapse text-left text-sm print:min-w-0 print:text-xs"
          >
            <thead className="sticky top-0 bg-background print:static">
              <tr className="border-b">
                {columnLabels(t).map((label) => (
                  <th key={label} className="px-3 py-2 text-xs font-medium text-muted-foreground">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const free = !row.breaker;
                const [designation, ...rest] = rowCells(row, t);
                const breaker = row.breaker;
                return (
                  <tr
                    key={`${row.slot}:${breaker?.id ?? 'free'}`}
                    data-slot={row.slot}
                    data-link={breaker ? roles.get(breaker.id) : undefined}
                    className={`border-b ${free ? 'text-muted-foreground' : ''}`}
                  >
                    <td className="p-0 font-medium">
                      {breaker ? (
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center text-left outline-none hover:bg-muted focus-visible:bg-muted print:min-h-0"
                          onClick={() => {
                            onClose();
                            focusDevice(ctx, model, breaker.id);
                          }}
                        >
                          <LinkMark role={roles.get(breaker.id)}>{designation}</LinkMark>
                        </button>
                      ) : (
                        <span className="flex min-h-11 items-center border-s-4 border-transparent ps-2 print:min-h-0">
                          {designation}
                        </span>
                      )}
                    </td>
                    {rest.map((cell, i) => (
                      <td key={i} className="px-3 py-1.5 align-middle">
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

/**
 * A panel's gruppförteckning as a full-screen sheet: one row per slot, filters, CSV export and
 * print. A tap on a row shows its breaker in the panel and closes the sheet. Printing shows only
 * this sheet (index.css).
 */
export function CircuitListSheet({
  panel,
  ctx,
  open,
  onOpenChange,
}: {
  panel: Device;
  ctx: Pick<CanvasContext, 'openFloor'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <SheetDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('list.open')}
      testId="circuit-list-sheet"
      printArea
      className="print:static print:block print:bg-white print:p-0 print:text-black"
    >
      <CircuitList
        panel={panel}
        ctx={ctx}
        onClose={() => {
          onOpenChange(false);
        }}
      />
    </SheetDialog>
  );
}
