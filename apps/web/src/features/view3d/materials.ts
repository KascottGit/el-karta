import { DoubleSide, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { canvasColorsFor, type CanvasColors } from '@/ui/theme/tokens';
import { LINK_TONES, type LinkTone } from './meshes/highlight';

/** A tint for a floor's walls: the floor being aligned and its reference floor (`align.*` tokens). */
export type WallTint = 'floor' | 'reference';

interface Materials {
  wall: MeshLambertMaterial;
  /** Walls of the floors the align tool works on. */
  alignedWall: Readonly<Record<WallTint, MeshLambertMaterial>>;
  slab: MeshLambertMaterial;
  device: MeshLambertMaterial;
  opening: {
    readonly door: MeshLambertMaterial;
    readonly window: MeshLambertMaterial;
    readonly passage: MeshBasicMaterial;
  };
  highlight: MeshBasicMaterial;
  /** The linked set's devices (`features/linked/`), one material per tone. */
  link: Readonly<Record<LinkTone, MeshBasicMaterial>>;
}

const highlightMaterial = () =>
  new MeshBasicMaterial({
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

let shared: Materials | undefined;
let painted: CanvasColors = canvasColorsFor('light');

function paint(m: Materials, c: CanvasColors) {
  m.wall.color.set(c.scene.wall);
  m.alignedWall.floor.color.set(c.align.floor);
  m.alignedWall.reference.color.set(c.align.reference);
  m.slab.color.set(c.scene.slab);
  // Multiplied by each instance's own colour.
  m.device.color.set(c.scene.device);
  m.opening.door.color.set(c.scene.door);
  m.opening.window.color.set(c.scene.glass);
  m.highlight.color.set(c.selection.stroke);
  for (const tone of LINK_TONES) m.link[tone].color.set(c.link[tone]);
}

/**
 * Materials shared by every floor; created once and never disposed. A theme change recolours them
 * in place (`paintMaterials`), so no mesh is rebuilt.
 */
export function materials(): Materials {
  if (!shared) {
    shared = {
      wall: new MeshLambertMaterial(),
      alignedWall: { floor: new MeshLambertMaterial(), reference: new MeshLambertMaterial() },
      // Pushed back, so the bottoms of walls standing on the slab win the depth test.
      slab: new MeshLambertMaterial({
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
      device: new MeshLambertMaterial(),
      opening: {
        door: new MeshLambertMaterial(),
        window: new MeshLambertMaterial({ transparent: true, opacity: 0.35, depthWrite: false }),
        // Not drawn, but raycast: three.js skips invisible materials when rendering and never when
        // raycasting, so a tap in a passage's gap picks it.
        passage: new MeshBasicMaterial({ visible: false }),
      },
      highlight: highlightMaterial(),
      link: {
        path: highlightMaterial(),
        circuit: highlightMaterial(),
        control: highlightMaterial(),
      },
    };
    paint(shared, painted);
  }
  return shared;
}

/** Recolours the shared materials for a theme. */
export function paintMaterials(c: CanvasColors) {
  painted = c;
  if (shared) paint(shared, c);
}
