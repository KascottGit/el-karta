import type { Id } from '@el-karta/core';
import { ChevronLeft } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { FloorSwitcher } from '@/features/projects/floor-switcher';
import { useModelStore } from '@/model/store';
import { iconButton } from '@/ui/icon-button';
import { SegmentedControl, SegmentedItem } from '@/ui/toggle-group';
import { EditorWorkspace } from './canvas/editor-workspace';
import { EditorMenu } from './editor-menu';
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

/**
 * The editor for one floor of the project in the model store. Memoized, since the pages around it
 * re-render on every edit and the editor's parts subscribe to what they show themselves.
 */
export const FloorEditor = memo(function FloorEditor({
  floorId,
  backTo,
  onOpenFloor,
}: {
  floorId: Id;
  backTo: string;
  /** Opens another floor: a new URL, keeping the search parameters (the view mode). */
  onOpenFloor: (floorId: Id) => void;
}) {
  const { t } = useTranslation();
  // Only the name, so that edits to the floor do not re-render the workspace.
  const name = useModelStore((s) => s.model?.floors[floorId]?.name);

  if (name === undefined) {
    return <p className="p-4 text-destructive">{t('editor.floorNotFound')}</p>;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* One row of fixed-size slots, so nothing here can move the canvas (ADR 0012). */}
      <header
        data-testid="editor-top-bar"
        className="flex h-[calc(3rem+env(safe-area-inset-top))] shrink-0 items-center gap-1 border-b px-1 pt-[env(safe-area-inset-top)]"
      >
        <Link to={backTo} aria-label={t('editor.back')} className={iconButton()}>
          <ChevronLeft aria-hidden />
        </Link>
        <FloorSwitcher floorId={floorId} name={name} onOpenFloor={onOpenFloor} />
        <ViewSwitch />
        <SaveStatus />
        <EditorMenu />
      </header>
      <EditorWorkspace floorId={floorId} extensions={extensions} onOpenFloor={onOpenFloor} />
    </div>
  );
});
