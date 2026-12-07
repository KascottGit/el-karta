import { expect, type Page } from '@playwright/test';
import { EDITOR_STORE, MODEL_STORE, type Pt } from './app-modules';

/** Centres the 2D view on `at` at `scale` px/m, putting it at `(fx, fy)` of the canvas. */
export async function zoomTo(page: Page, at: Pt, scale: number, fx: number, fy: number) {
  const box = (await page.getByTestId('floor-editor-canvas').boundingBox())!;
  await page.evaluate(
    async ([url, viewport]) => {
      const { editorStore } = (await import(/* @vite-ignore */ url)) as {
        editorStore: { getState(): { setViewport(v: typeof viewport): void } };
      };
      editorStore.getState().setViewport(viewport);
    },
    [
      EDITOR_STORE,
      { x: box.width * fx - at.x * scale, y: box.height * fy - at.y * scale, scale },
    ] as const,
  );
}

const FACE_HANDLES = '/src/features/floorplan/walls/face-handles.ts';

/**
 * Where the app draws a wall's face handles now, in plan metres: the middle of the thickness bar
 * (Tjocklek mode) and of the move arrow (Flytta mode).
 */
export interface FaceStackAt {
  out: Pt;
  bar: Pt;
  arrow: Pt;
}

/** The selected wall's face stacks as `faceHandles` lays them out at the current zoom. */
export const faceStacks = (page: Page, wallId: string) =>
  page.evaluate(
    async ([handlesUrl, modelUrl, editorUrl, id]) => {
      type P = { x: number; y: number };
      const { faceHandles } = (await import(/* @vite-ignore */ handlesUrl)) as {
        faceHandles: (
          wall: unknown,
          pxToWorld: (px: number) => number,
        ) => { out: P; bar: P; arrow: [P, P] }[] | null;
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: { floors: Record<string, { data: { walls: Record<string, unknown> } }> };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string; viewport: { scale: number } } };
      };
      const { floorId, viewport } = editorStore.getState();
      const wall = modelStore.getState().model.floors[floorId]!.data.walls[id];
      const mean = (ps: readonly P[]) => ({
        x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
        y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
      });
      return (faceHandles(wall, (px) => px / viewport.scale) ?? []).map((f) => ({
        out: f.out,
        bar: f.bar,
        arrow: mean(f.arrow),
      }));
    },
    [FACE_HANDLES, MODEL_STORE, EDITOR_STORE, wallId] as const,
  ) as Promise<FaceStackAt[]>;

const OPENING_HANDLES = '/src/features/floorplan/openings/opening-handle.ts';

/** Where the app draws an opening's handles now, in plan metres, by part (`openingHandles`). */
export const openingHandleSpots = (page: Page, openingId: string) =>
  page.evaluate(
    async ([handlesUrl, modelUrl, editorUrl, id]) => {
      type P = { x: number; y: number };
      const { openingHandles } = (await import(/* @vite-ignore */ handlesUrl)) as {
        openingHandles: (
          wall: unknown,
          opening: unknown,
          pxToWorld: (px: number) => number,
        ) => { part: string; spot: { at: P } }[];
      };
      const { modelStore } = (await import(/* @vite-ignore */ modelUrl)) as {
        modelStore: {
          getState(): {
            model: {
              floors: Record<
                string,
                {
                  data: {
                    walls: Record<string, unknown>;
                    openings: Record<string, { wallId: string }>;
                  };
                }
              >;
            };
          };
        };
      };
      const { editorStore } = (await import(/* @vite-ignore */ editorUrl)) as {
        editorStore: { getState(): { floorId: string; viewport: { scale: number } } };
      };
      const { floorId, viewport } = editorStore.getState();
      const data = modelStore.getState().model.floors[floorId]!.data;
      const opening = data.openings[id]!;
      const handles = openingHandles(
        data.walls[opening.wallId],
        opening,
        (px) => px / viewport.scale,
      );
      return Object.fromEntries(handles.map((h) => [h.part, h.spot.at]));
    },
    [OPENING_HANDLES, MODEL_STORE, EDITOR_STORE, openingId] as const,
  ) as Promise<Record<'slide' | 'start' | 'end', Pt>>;

/** The stack on the face pointing along `out`. */
export const stackFacing = (stacks: readonly FaceStackAt[], out: Pt) =>
  stacks.find((s) => s.out.x * out.x + s.out.y * out.y > 0.5)!;

const HANDLE_MODE_NAMES = { move: 'Flytta', thickness: 'Tjocklek', corners: 'Hörn' } as const;
export type WallHandleMode = keyof typeof HANDLE_MODE_NAMES;

/** The selected wall's handle mode switch item for `mode`, in the wall panel. */
export const wallHandleModeItem = (page: Page, mode: WallHandleMode) =>
  page
    .getByRole('radiogroup', { name: 'Handtag' })
    .getByRole('radio', { name: HANDLE_MODE_NAMES[mode], exact: true });

/** Shows the selected wall's move arrows, thickness bars or corner dots (decision 11). */
export async function setWallHandleMode(page: Page, mode: WallHandleMode) {
  const item = wallHandleModeItem(page, mode);
  if ((page.viewportSize()?.width ?? 1280) < 768) await item.tap();
  else await item.click();
  await expect(item).toHaveAttribute('aria-checked', 'true');
}

interface LabelNode {
  name(): string;
  getAttr(attr: 'text'): string;
}

/** The texts of the measurement and snap labels beside a dragged 2D handle (`HandleLabel`). */
export const handleLabels = (page: Page) =>
  page.evaluate(() => {
    const konva = (
      window as unknown as {
        Konva: { stages: { find(f: (n: LabelNode) => boolean): LabelNode[] }[] };
      }
    ).Konva;
    return konva.stages[0]!.find((n) => n.name() === 'handle-label').map((n) => n.getAttr('text'));
  });
