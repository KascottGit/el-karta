import type { FloorCollection, Id } from '@el-karta/core';
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4 } from 'three';
import { selectedIds, type SelectionItem } from '@/features/floorplan/canvas/selection';
import type { LinkRole } from '@/features/linked/use-linked';
import { instanceTemplate, type DeviceInstances, type InstanceShape } from './devices';
import type { FloorMeshes } from './floor-meshes';
import type { MergedMesh } from './merged';

/** How far the highlight stands out of the item's surfaces, in metres, so it never z-fights. */
export const HIGHLIGHT_INFLATE = 0.02;

export interface Highlight {
  geometry: BufferGeometry;
  /** The selected items it draws: those drawn on this floor in 3D. */
  items: SelectionItem[];
}

type Piece =
  | { kind: 'merged'; mesh: MergedMesh; start: number; count: number }
  | { kind: 'instance'; group: DeviceInstances; index: number };

interface Flat {
  position: ArrayLike<number>;
  normal: ArrayLike<number>;
}

const flatTemplates = new Map<InstanceShape, Flat>();

/** A shape's template without an index, so each triangle has its own vertices; built once. */
function flatTemplate(shape: InstanceShape): Flat {
  let flat = flatTemplates.get(shape);
  if (!flat) {
    const { geometry } = instanceTemplate(shape);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    flat = { position: g.getAttribute('position').array, normal: g.getAttribute('normal').array };
    flatTemplates.set(shape, flat);
  }
  return flat;
}

const vertexCount = (piece: Piece) =>
  piece.kind === 'merged' ? piece.count * 3 : flatTemplate(piece.group.shape).position.length / 3;

/** Writes vertices pushed out along their normals into arrays sized up front. */
class Collector {
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private at = 0;

  constructor(vertices: number) {
    this.positions = new Float32Array(vertices * 3);
    this.normals = new Float32Array(vertices * 3);
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const i = this.at;
    this.positions[i] = x + nx * HIGHLIGHT_INFLATE;
    this.positions[i + 1] = y + ny * HIGHLIGHT_INFLATE;
    this.positions[i + 2] = z + nz * HIGHLIGHT_INFLATE;
    this.normals[i] = nx;
    this.normals[i + 1] = ny;
    this.normals[i + 2] = nz;
    this.at = i + 3;
  }

  merged({ geometry }: MergedMesh, start: number, count: number) {
    const index = geometry.getIndex()?.array ?? [];
    const p = geometry.getAttribute('position').array;
    const n = geometry.getAttribute('normal').array;
    for (let i = start * 3; i < (start + count) * 3; i++) {
      const v = (index[i] ?? 0) * 3;
      this.vertex(p[v] ?? 0, p[v + 1] ?? 0, p[v + 2] ?? 0, n[v] ?? 0, n[v + 1] ?? 0, n[v + 2] ?? 0);
    }
  }

  private readonly matrix = new Matrix4();
  private readonly normalMatrix = new Matrix3();

  instance(group: DeviceInstances, index: number) {
    const { position: p, normal: n } = flatTemplate(group.shape);
    const [e0, e1, e2, , e4, e5, e6, , e8, e9, e10, , e12, e13, e14] = this.matrix.fromArray(
      group.matrices,
      index * 16,
    ).elements;
    const [n0, n1, n2, n3, n4, n5, n6, n7, n8] = this.normalMatrix.getNormalMatrix(
      this.matrix,
    ).elements;
    for (let v = 0; v < p.length; v += 3) {
      const x = p[v] ?? 0;
      const y = p[v + 1] ?? 0;
      const z = p[v + 2] ?? 0;
      const a = n[v] ?? 0;
      const b = n[v + 1] ?? 0;
      const c = n[v + 2] ?? 0;
      const nx = n0 * a + n3 * b + n6 * c;
      const ny = n1 * a + n4 * b + n7 * c;
      const nz = n2 * a + n5 * b + n8 * c;
      // Math.hypot is several times slower than this in V8, and this loop runs per vertex.
      const k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      this.vertex(
        e0 * x + e4 * y + e8 * z + e12,
        e1 * x + e5 * y + e9 * z + e13,
        e2 * x + e6 * y + e10 * z + e14,
        nx * k,
        ny * k,
        nz * k,
      );
    }
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new BufferAttribute(this.normals, 3));
    return g;
  }
}

function mergedPieces(
  mesh: MergedMesh,
  collection: FloorCollection,
  ids: ReadonlySet<Id>,
  items: SelectionItem[],
  pieces: Piece[],
) {
  for (const id of ids) {
    const range = mesh.ranges.get(id);
    if (!range) continue;
    items.push({ collection, id });
    pieces.push({ kind: 'merged', mesh, ...range });
  }
}

function instancePieces(
  meshes: FloorMeshes,
  ids: ReadonlySet<Id>,
  items: SelectionItem[],
  pieces: Piece[],
) {
  if (ids.size === 0) return;
  for (const group of meshes.devices) {
    group.ids.forEach((id, index) => {
      if (!ids.has(id)) return;
      items.push({ collection: 'devices', id });
      pieces.push({ kind: 'instance', group, index });
    });
  }
}

/**
 * The given walls, openings, rooms and devices of one floor as a separate geometry, standing
 * slightly out of their surfaces. Built from the floor's meshes without changing them, so selecting
 * or focusing never rebuilds the merged geometry or the device instances. Null when none of the
 * items is drawn on this floor.
 */
export function highlightGeometry(
  meshes: FloorMeshes,
  selection: readonly SelectionItem[],
): Highlight | null {
  if (selection.length === 0) return null;
  const items: SelectionItem[] = [];
  const pieces: Piece[] = [];
  mergedPieces(meshes.walls, 'walls', selectedIds(selection, 'walls'), items, pieces);
  mergedPieces(meshes.openings, 'openings', selectedIds(selection, 'openings'), items, pieces);
  mergedPieces(meshes.slabs, 'rooms', selectedIds(selection, 'rooms'), items, pieces);
  instancePieces(meshes, selectedIds(selection, 'devices'), items, pieces);
  if (pieces.length === 0) return null;
  const out = new Collector(pieces.reduce((n, piece) => n + vertexCount(piece), 0));
  for (const piece of pieces) {
    if (piece.kind === 'merged') out.merged(piece.mesh, piece.start, piece.count);
    else out.instance(piece.group, piece.index);
  }
  return { geometry: out.geometry(), items };
}

/** The roles of a linked set drawn in their own tone; the focus keeps the selection highlight. */
export type LinkTone = Exclude<LinkRole, 'focus'>;

export const LINK_TONES: readonly LinkTone[] = ['path', 'circuit', 'control'];

export interface LinkHighlight {
  tone: LinkTone;
  geometry: BufferGeometry;
  /** The devices of this tone drawn on the floor. */
  ids: Id[];
}

/**
 * One highlight per tone for a floor's devices of the linked set, built like the selection's from
 * the floor's meshes without changing them. A tone with nothing drawn on the floor is left out.
 */
export function linkHighlights(
  meshes: FloorMeshes,
  links: Readonly<Record<LinkTone, readonly Id[]>>,
): LinkHighlight[] {
  return LINK_TONES.flatMap((tone) => {
    const h = highlightGeometry(
      meshes,
      links[tone].map((id) => ({ collection: 'devices' as const, id })),
    );
    return h ? [{ tone, geometry: h.geometry, ids: h.items.map((i) => i.id) }] : [];
  });
}
