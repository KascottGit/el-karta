import type { FloorData, Id, Vec3 } from '@el-karta/core';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Matrix4, Quaternion, Vector3, type Group } from 'three';
import type { HandleState } from '@/features/floorplan/canvas/handle-layout';
import type { SelectionItem } from '@/features/floorplan/canvas/selection';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { centimetresText, metresText } from '@/features/floorplan/fields/summary';
import { snapLabelKey } from '@/features/floorplan/snapping/snap-label';
import { useWallsStore } from '@/features/floorplan/walls/walls-store';
import { useModelStore } from '@/model/store';
import { HANDLE_LABEL, HANDLE_SIZE } from '@/ui/theme/handles';
import { useCanvasColors } from '@/ui/theme/tokens';
import { toThree } from '../meshes/merged';
import type { SceneRegistry } from '../scene-registry';
import { glyphOf, glyphParts, handleMaterial, paintHandleMaterials } from './handle-meshes';
import {
  gizmoHandles,
  gizmoTarget,
  handlePx,
  plateSpan,
  type GizmoHandle,
  type GizmoTarget,
} from './handles';
import { useGizmoStore } from './preview-store';
import { gizmoReadout } from './readout';
import { drawnAt, pointing } from './screen';

const NO_SELECTION: readonly SelectionItem[] = [];

const Y = new Vector3(0, 1, 0);
const three = (v: Vec3) => new Vector3(...toThree(v)).normalize();
const turnTo = (dir: Vec3) => new Quaternion().setFromUnitVectors(Y, three(dir));
/** +y to the face normal and +x along the face, so a bar stands upright on the face. */
function plateTurn(normal: Vec3) {
  const x = three(plateSpan(normal));
  const y = three(normal);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
/** A ring lies level, in the plane a corner is dragged in. */
const LEVEL = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

function handleTurn(h: GizmoHandle) {
  const glyph = glyphOf(h.action);
  if (glyph === 'ring') return LEVEL;
  if (h.constraint.kind !== 'axis' || glyph === 'dot') return new Quaternion();
  if (glyph === 'bar') return plateTurn(h.constraint.dir);
  return turnTo(glyph === 'arrow' ? pointing(h) : h.constraint.dir);
}

function HandleMesh({ handle, state }: { handle: GizmoHandle; state: HandleState }) {
  const quaternion = useMemo(() => handleTurn(handle), [handle]);
  return (
    <group position={toThree(handle.at)} userData={{ handle, state }}>
      <group quaternion={quaternion}>
        {glyphParts(glyphOf(handle.action)).map((part, i) => (
          // Shared geometry and materials; R3F would otherwise dispose them when a handle unmounts.
          <mesh
            key={i}
            geometry={part.geometry}
            material={handleMaterial(handle.action, part.role, state)}
            position={[0, part.y ?? 0, 0]}
            rotation={[part.flip ? Math.PI : 0, 0, 0]}
            renderOrder={10 + part.order + (state === 'pressed' ? 4 : 0)}
            dispose={null}
          />
        ))}
      </group>
    </group>
  );
}

/**
 * The measurement next to the dragged handle, and what it snapped to, in the same look as the 2D
 * label (`HandleLabel`).
 */
function DragLabel({
  floorId,
  data,
  target,
  handle,
}: {
  floorId: Id;
  data: FloorData;
  target: GizmoTarget;
  handle: GizmoHandle;
}) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const before = useModelStore((s) => s.model?.floors[floorId]?.data);
  const snap = useGizmoStore((s) => s.snap);
  const readout = before && gizmoReadout(before, data, target, handle.name);
  if (!readout) return null;
  const text =
    readout.unit === 'cm' ? centimetresText(t, readout.metres) : metresText(t, readout.metres);
  const pill = 'w-max rounded-full px-[7px] py-1 leading-none font-semibold tabular-nums';
  return (
    <Html
      position={glyphOf(handle.action) === 'arrow' ? [0, 1, 0] : [0, 0, 0]}
      style={{ pointerEvents: 'none' }}
      zIndexRange={[5, 0]}
    >
      <div
        data-testid="gizmo-label"
        className="flex -translate-y-1/2 translate-x-5 flex-col items-start gap-1"
      >
        <span
          className={pill}
          style={{
            background: HANDLE_LABEL.fill(c),
            color: HANDLE_LABEL.text(c),
            fontSize: HANDLE_LABEL.fontSize,
          }}
        >
          {text}
        </span>
        {snap && (
          <span
            className={pill}
            style={{
              background: HANDLE_LABEL.snapFill(c),
              color: HANDLE_LABEL.text(c),
              fontSize: HANDLE_LABEL.snapFontSize,
            }}
          >
            {t(snapLabelKey(snap))}
          </span>
        )}
      </div>
    </Html>
  );
}

/**
 * The handles of the selected wall or opening on the editor's floor (ADR 0009), drawn from the
 * data the floor is drawn from, so they follow a drag's preview. A wall shows the handles of its
 * mode (decision 11). Each keeps its size on screen; while one is dragged it is drawn larger with
 * its measurement beside it and the others fade.
 */
export const Gizmo = memo(function Gizmo({
  floorId,
  data,
  registry,
}: {
  floorId: Id;
  data: FloorData;
  registry: SceneRegistry;
}) {
  const selection = useEditorStore((s) => (s.floorId === floorId ? s.selection : NO_SELECTION));
  const target = useMemo(() => gizmoTarget(selection), [selection]);
  const mode = useWallsStore((s) => s.mode);
  const detach = useWallsStore((s) => s.detach);
  const handles = useMemo(
    () =>
      target
        ? gizmoHandles(data, target, target.collection === 'walls' ? { mode, detach } : undefined)
        : [],
    [data, target, mode, detach],
  );
  const active = useGizmoStore((s) => s.active);
  const group = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const colors = useCanvasColors();

  useLayoutEffect(() => {
    paintHandleMaterials(colors);
    invalidate();
  }, [colors, invalidate]);

  useLayoutEffect(() => {
    if (!target || handles.length === 0) return;
    const entry = { floorId, target, handles };
    registry.showGizmo(entry);
    invalidate();
    return () => {
      registry.hideGizmo(entry);
      invalidate();
    };
  }, [registry, floorId, target, handles, invalidate]);

  const local = useMemo(() => new Matrix4(), []);
  useFrame(({ camera, size }) => {
    const floor = group.current?.parent;
    if (!floor) return;
    floor.updateWorldMatrix(true, false);
    local.copy(floor.matrixWorld).invert();
    for (const child of group.current?.children ?? []) {
      const { handle, state } = child.userData as { handle?: GizmoHandle; state?: HandleState };
      if (!handle) continue;
      const { centre, metres } = drawnAt(camera, size, floor, handle);
      child.position.copy(centre.applyMatrix4(local));
      const pressed = state === 'pressed' ? HANDLE_SIZE.pressedScale : 1;
      child.scale.setScalar(handlePx(handle.action) * metres * pressed);
    }
  });

  if (!target || handles.length === 0) return null;
  const stateOf = (h: GizmoHandle): HandleState =>
    active === null ? 'idle' : h.name === active ? 'pressed' : 'faded';
  const dragged = handles.find((h) => h.name === active);
  return (
    <group ref={group}>
      {handles.map((h) => (
        <HandleMesh key={h.name} handle={h} state={stateOf(h)} />
      ))}
      {dragged && <LabelAt handle={dragged} floorId={floorId} data={data} target={target} />}
    </group>
  );
});

/** The label, in a group that follows the dragged handle like its mesh. */
function LabelAt(props: {
  floorId: Id;
  data: FloorData;
  target: GizmoTarget;
  handle: GizmoHandle;
}) {
  const quaternion = useMemo(() => handleTurn(props.handle), [props.handle]);
  return (
    <group userData={{ handle: props.handle, state: 'pressed' }}>
      <group quaternion={quaternion}>
        <DragLabel {...props} />
      </group>
    </group>
  );
}
