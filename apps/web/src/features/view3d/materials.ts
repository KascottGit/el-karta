import { DoubleSide, LineBasicMaterial, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { canvasColorsFor, type CanvasColors } from '@/ui/theme/tokens';

const gizmoMaterial = () =>
  new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });

interface Materials {
  wall: MeshLambertMaterial;
  slab: MeshLambertMaterial;
  device: MeshLambertMaterial;
  opening: {
    readonly door: MeshLambertMaterial;
    readonly window: MeshLambertMaterial;
    readonly passage: MeshBasicMaterial;
  };
  highlight: MeshBasicMaterial;
  gizmo: MeshBasicMaterial;
  gizmoActive: MeshBasicMaterial;
  gizmoPlate: MeshBasicMaterial;
  gizmoOutline: LineBasicMaterial;
}

let shared: Materials | undefined;
let painted: CanvasColors = canvasColorsFor('light');

function paint(m: Materials, c: CanvasColors) {
  m.wall.color.set(c.scene.wall);
  m.slab.color.set(c.scene.slab);
  // Multiplied by each instance's own colour.
  m.device.color.set(c.scene.device);
  m.opening.door.color.set(c.scene.door);
  m.opening.window.color.set(c.scene.glass);
  m.highlight.color.set(c.selection.stroke);
  m.gizmo.color.set(c.selection.stroke);
  m.gizmoActive.color.set(c.snap);
  // A face plate has the selection outline, like the 2D thickness grip.
  m.gizmoPlate.color.set(c.handle.resize);
  m.gizmoOutline.color.set(c.selection.stroke);
}

/**
 * Materials shared by every floor; created once and never disposed. A theme change recolours them
 * in place (`paintMaterials`), so no mesh is rebuilt.
 */
export function materials(): Materials {
  if (!shared) {
    shared = {
      wall: new MeshLambertMaterial(),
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
      highlight: new MeshBasicMaterial({
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      // Drawn over everything, so a handle inside a wall or behind another can still be grabbed.
      gizmo: gizmoMaterial(),
      gizmoActive: gizmoMaterial(),
      gizmoPlate: gizmoMaterial(),
      gizmoOutline: new LineBasicMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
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
