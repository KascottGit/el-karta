import type { Id } from '@el-karta/core';
import { ChevronLeft } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AppMenu } from '@/app/app-menu';
import { FloorSwitcher } from '@/features/projects/floor-switcher';
import { SearchButton, SearchSheet } from '@/features/search/search-sheet';
import { iconButton } from '@/ui/icon-button';
import { useToastOffset } from '@/ui/sonner';
import { SegmentedControl, SegmentedItem } from '@/ui/toggle-group';
import { useIsDesktop } from '@/ui/use-media-query';
import { resolveExtensions, type CanvasContext } from './canvas/extension';
import { editorStore } from './editor-store';
import { extensions } from './extensions';
import { SaveStatus } from './save/save-status';
import { useViewMode, VIEW_MODES, type ViewMode } from './view-mode';

const isViewMode = (value: string): value is ViewMode =>
  (VIEW_MODES as readonly string[]).includes(value);

/** 2D, 3D, or both side by side; the side-by-side mode only on screens `md` and wider. */
function ViewSwitch() {
  const { t } = useTranslation();
  const [mode, setMode] = useViewMode();
  return (
    <SegmentedControl
      type="single"
      aria-label={t('view3d.viewMode.label')}
      value={mode}
      onValueChange={(value) => {
        if (isViewMode(value)) setMode(value);
      }}
    >
      {VIEW_MODES.map((m) => (
        <SegmentedItem
          key={m}
          value={m}
          className={m === 'split' ? 'hidden md:inline-flex md:items-center' : undefined}
        >
          {t(`view3d.viewMode.${m}`)}
        </SegmentedItem>
      ))}
    </SegmentedControl>
  );
}

const TOAST_OFFSET = 'calc(16px + env(safe-area-inset-bottom))';
/** Above the phone's bottom toolbar (3.5rem over the safe area). */
const TOOLBAR_TOAST_OFFSET = 'calc(3.5rem + 16px + env(safe-area-inset-bottom))';

export interface OpenFloor {
  floorId: Id;
  name: string;
  /** Opens another floor: a new URL, keeping the search parameters (the view mode). */
  onOpenFloor: (floorId: Id) => void;
}

const searchProviders = resolveExtensions(extensions).search;

/** The search sheet; picking a result opens its floor as the floor switcher does. */
function FloorSearch({ onOpenFloor }: Pick<OpenFloor, 'onOpenFloor'>) {
  const ctx = useMemo<Pick<CanvasContext, 'openFloor'>>(
    () => ({
      openFloor: (id, selection) => {
        editorStore.getState().openFloor(id, selection);
        onOpenFloor(id);
      },
    }),
    [onOpenFloor],
  );
  return <SearchSheet providers={searchProviders} ctx={ctx} />;
}

/**
 * The editor's top bar: one row of fixed-size slots, 48 px under the safe area, so nothing in it
 * can move the canvas (ADR 0012). Back and the menu are always there, so every state of an editor
 * route has a way out, and so is the save status; the floor name and view switch need an open floor.
 */
export function EditorTopBar({ backTo, floor }: { backTo: string; floor?: OpenFloor }) {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  useToastOffset(floor && !desktop ? TOOLBAR_TOAST_OFFSET : TOAST_OFFSET);
  return (
    <header
      data-testid="editor-top-bar"
      className="flex h-[calc(3rem+env(safe-area-inset-top))] shrink-0 items-center gap-1 border-b px-1 pt-[env(safe-area-inset-top)]"
    >
      <Link to={backTo} aria-label={t('editor.back')} className={iconButton()}>
        <ChevronLeft aria-hidden />
      </Link>
      {floor ? (
        <>
          <FloorSwitcher {...floor} />
          <ViewSwitch />
          <SearchButton />
          <FloorSearch onOpenFloor={floor.onOpenFloor} />
        </>
      ) : (
        <div className="flex-1" />
      )}
      <SaveStatus />
      <AppMenu />
    </header>
  );
}

/** An editor route without an editor (loading, not found, blocked): the top bar and a message. */
export function EditorMessage({ backTo, children }: { backTo: string; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorTopBar backTo={backTo} />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </div>
  );
}
