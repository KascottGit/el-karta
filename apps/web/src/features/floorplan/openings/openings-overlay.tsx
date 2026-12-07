import {
  add,
  EPSILON,
  leftNormal,
  normalize,
  scale as scaled,
  sub,
  wallLength,
  type Wall,
} from '@el-karta/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { HANDLE_GLYPH } from '@/ui/theme/handles';
import { useCanvasColors } from '@/ui/theme/tokens';
import { DEFAULT_TOOL, useEditorStore, type EditorState } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { HandleGlyph, HandleLabel } from '../canvas/handle-shapes';
import { metresText } from '../fields/summary';
import { useWallsStore } from '../walls/walls-store';
import { openingEdgeHandle, openingHandles, openingSlide } from './opening-handle';
import { OpeningShape } from './opening-shape';
import { useOpeningsStore } from './openings-store';

const NO_WALLS: readonly Wall[] = [];

/**
 * Where the active opening tool would place an opening, an opening being dragged, and the openings
 * of walls whose corner is being dragged, on those walls as they would be after the drop; and the
 * handles of a selected opening.
 */
export function OpeningsOverlay({ ctx }: { ctx: CanvasContext }) {
  const colors = useCanvasColors();
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const preview = useOpeningsStore((s) =>
    s.preview?.floorId === ctx.floorId ? s.preview.opening : null,
  );
  const dragged = useOpeningsStore((s) =>
    s.drag?.floorId === ctx.floorId ? s.drag.opening : null,
  );
  const movedWalls = useWallsStore((s) =>
    s.drag?.floorId === ctx.floorId ? s.drag.preview : NO_WALLS,
  );
  if (!data) return null;
  const previewWall = preview && data.walls[preview.wallId];
  const draggedWall = dragged && data.walls[dragged.wallId];
  const moved = new Map(movedWalls.map((w) => [w.id, w]));
  const onMovedWalls =
    moved.size > 0
      ? Object.values(data.openings).flatMap((opening) => {
          const wall = moved.get(opening.wallId);
          return wall ? [{ wall, opening }] : [];
        })
      : [];
  return (
    <>
      {onMovedWalls.map(({ wall, opening }) => (
        <OpeningShape
          key={opening.id}
          wall={wall}
          opening={opening}
          look="plain"
          colors={colors}
          listening={false}
        />
      ))}
      {previewWall && (
        <OpeningShape
          wall={previewWall}
          opening={preview}
          look="preview"
          colors={colors}
          listening={false}
        />
      )}
      {draggedWall && (
        <OpeningShape
          wall={draggedWall}
          opening={dragged}
          look="selected"
          colors={colors}
          listening={false}
        />
      )}
      <OpeningHandles ctx={ctx} />
    </>
  );
}

/** The id of the only selected item if it is an opening and the select tool is idle. */
const resizableId = (s: EditorState) => {
  const only = s.selection.length === 1 ? s.selection[0] : undefined;
  return only?.collection === 'openings' && s.tool === DEFAULT_TOOL && s.drawing === null
    ? only.id
    : null;
};

/**
 * The slide arrow and edge dots of the only selected opening (`openingHandles`). While one is
 * dragged they follow the dragged opening, that one pressed and the others faded, with the width
 * (an edge) or the distance along the wall (the slide) beside it.
 */
function OpeningHandles({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const id = useEditorStore(resizableId);
  const scale = useEditorStore((s) => s.viewport.scale);
  const committed = useModelStore((s) =>
    id ? s.model?.floors[ctx.floorId]?.data.openings[id] : undefined,
  );
  const drag = useOpeningsStore((s) =>
    s.drag?.floorId === ctx.floorId && s.drag.id === id ? s.drag : null,
  );
  const opening = drag?.opening ?? committed;
  const wall = useModelStore((s) =>
    opening ? s.model?.floors[ctx.floorId]?.data.walls[opening.wallId] : undefined,
  );
  const wallDragging = useWallsStore((s) => s.drag !== null);
  const handles = useMemo(
    () => (opening && wall ? openingHandles(wall, opening, (px) => px / scale) : []),
    [opening, wall, scale],
  );
  if (!opening || !wall || wallDragging || wallLength(wall) < EPSILON) return null;
  const dragged = drag && handles.find((h) => h.part === drag.part);
  const across = leftNormal(normalize(sub(wall.b, wall.a)));
  return (
    <>
      {handles.map(({ part, spot }) => (
        <HandleGlyph
          key={part}
          spot={spot}
          colors={c}
          state={drag ? (part === drag.part ? 'pressed' : 'faded') : 'idle'}
          hit={
            drag
              ? undefined
              : part === 'slide'
                ? handle(openingSlide, { id: opening.id })
                : handle(openingEdgeHandle, { id: opening.id, edge: part })
          }
        />
      ))}
      {dragged && (
        <HandleLabel
          at={
            dragged.part === 'slide'
              ? add(dragged.spot.at, scaled(across, HANDLE_GLYPH['double-arrow'].width / 2 / scale))
              : dragged.spot.at
          }
          dir={dragged.part === 'slide' ? across : dragged.spot.dir}
          text={metresText(t, dragged.part === 'slide' ? opening.offset : opening.width)}
          colors={c}
        />
      )}
    </>
  );
}
