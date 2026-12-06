import type { Page } from '@playwright/test';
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

/** Where the app draws a wall's face handles now, in plan metres: the middle of each grip and arrow. */
export interface FaceStackAt {
  out: Pt;
  grip: Pt;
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
        ) => { out: P; grip: P[]; arrow: [P, P] }[] | null;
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
        grip: mean(f.grip),
        arrow: mean(f.arrow),
      }));
    },
    [FACE_HANDLES, MODEL_STORE, EDITOR_STORE, wallId] as const,
  ) as Promise<FaceStackAt[]>;

/** The stack on the face pointing along `out`. */
export const stackFacing = (stacks: readonly FaceStackAt[], out: Pt) =>
  stacks.find((s) => s.out.x * out.x + s.out.y * out.y > 0.5)!;
