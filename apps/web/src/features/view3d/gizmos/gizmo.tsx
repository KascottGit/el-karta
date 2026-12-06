import type { FloorData, Id, Vec3 } from '@el-karta/core';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
} from 'three';
import type { SelectionItem } from '@/features/floorplan/canvas/selection';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { materials } from '../materials';
import { toThree } from '../meshes/merged';
import type { SceneRegistry } from '../scene-registry';
import { GRIP_PX } from '@/features/floorplan/walls/face-handles';
import { gizmoHandles, gizmoTarget, HANDLE_PX, plateSpan, type GizmoHandle } from './handles';
import { useGizmoStore } from './preview-store';
import { drawnAt } from './screen';

const NO_SELECTION: readonly SelectionItem[] = [];

/**
 * Unit-sized parts, scaled per frame to their size in pixels; an arrow points along +y, a plate is
 * `GRIP_PX.depth` deep along +y and spans x and z.
 */
let parts:
  | {
      shaft: BufferGeometry;
      head: BufferGeometry;
      sphere: BufferGeometry;
      cube: BufferGeometry;
      plate: BufferGeometry;
      plateEdges: BufferGeometry;
    }
  | undefined;
function geometries() {
  if (parts) return parts;
  const plate = new BoxGeometry(1, GRIP_PX.depth / GRIP_PX.length, 1);
  parts = {
    shaft: new CylinderGeometry(0.05, 0.05, 0.6, 12),
    head: new ConeGeometry(0.16, 0.2, 16),
    sphere: new SphereGeometry(0.5, 16, 12),
    cube: new BoxGeometry(1, 1, 1),
    plate,
    plateEdges: new EdgesGeometry(plate),
  };
  return parts;
}

const Y = new Vector3(0, 1, 0);
const three = (v: Vec3) => new Vector3(...toThree(v)).normalize();
const turnTo = (dir: Vec3) => new Quaternion().setFromUnitVectors(Y, three(dir));
/** +y to the face normal and +x along the face, so the plate stands upright on the face. */
function plateTurn(normal: Vec3) {
  const x = three(plateSpan(normal));
  const y = three(normal);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

function handleTurn({ constraint, shape }: GizmoHandle) {
  if (constraint.kind !== 'axis') return new Quaternion();
  return shape === 'plate' ? plateTurn(constraint.dir) : turnTo(constraint.dir);
}

function HandleMesh({ handle, active }: { handle: GizmoHandle; active: boolean }) {
  const g = geometries();
  const { gizmo, gizmoActive, gizmoPlate, gizmoOutline } = materials();
  const material = active ? gizmoActive : handle.shape === 'plate' ? gizmoPlate : gizmo;
  const quaternion = useMemo(() => handleTurn(handle), [handle]);
  // Shared geometry and materials; R3F would otherwise dispose them when a handle unmounts.
  const part = (geometry: BufferGeometry, y = 0, flip = false) => (
    <mesh
      geometry={geometry}
      material={material}
      position={[0, y, 0]}
      rotation={[flip ? Math.PI : 0, 0, 0]}
      renderOrder={2}
      dispose={null}
    />
  );
  return (
    <group position={toThree(handle.at)} quaternion={quaternion} userData={{ handle }}>
      {handle.shape === 'arrow' ? (
        <>
          {part(g.shaft)}
          {part(g.head, 0.4)}
          {part(g.head, -0.4, true)}
        </>
      ) : handle.shape === 'plate' ? (
        <>
          {part(g.plate)}
          <lineSegments
            geometry={g.plateEdges}
            material={gizmoOutline}
            renderOrder={3}
            dispose={null}
          />
        </>
      ) : (
        part(handle.shape === 'sphere' ? g.sphere : g.cube)
      )}
    </group>
  );
}

/**
 * The handles of the selected wall or opening on the editor's floor (ADR 0009), drawn from the
 * data the floor is drawn from, so they follow a drag's preview. Each keeps its size on screen.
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
  const handles = useMemo(() => (target ? gizmoHandles(data, target) : []), [data, target]);
  const active = useGizmoStore((s) => s.active);
  const group = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);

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
      const handle = child.userData['handle'] as GizmoHandle | undefined;
      if (!handle) continue;
      const { centre, metres } = drawnAt(camera, size, floor, handle);
      child.position.copy(centre.applyMatrix4(local));
      child.scale.setScalar(HANDLE_PX[handle.shape] * metres);
    }
  });

  if (handles.length === 0) return null;
  return (
    <group ref={group}>
      {handles.map((h) => (
        <HandleMesh key={h.name} handle={h} active={h.name === active} />
      ))}
    </group>
  );
});
