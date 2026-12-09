import type {
  FloorRecord,
  Id,
  MemberRole,
  Model,
  ProjectKind,
  ProjectRecord,
} from '../schemas/index.ts';

export interface ProjectSummary {
  id: Id;
  name: string;
  kind: ProjectKind;
  /** The caller's own role in the project. */
  role: MemberRole;
  /** Everyone with access, the caller included. */
  memberCount: number;
}

/** A conflict means someone else saved first; `latest` is their version to replay onto. */
export type SaveResult<T> = { ok: true; record: T } | { ok: false; latest: T };

export interface Repository {
  listProjects(): Promise<ProjectSummary[]>;
  loadProject(projectId: Id): Promise<Model>;
  createProject(model: Model): Promise<Model>;
  saveProject(record: ProjectRecord, expectedVersion: number): Promise<SaveResult<ProjectRecord>>;
  saveFloor(record: FloorRecord, expectedVersion: number): Promise<SaveResult<FloorRecord>>;
  /** Stores a new floor row immediately (not a queued change) and returns it as stored. */
  createFloor(record: FloorRecord): Promise<FloorRecord>;
  /** Deletes a floor row immediately. Throws `NotFoundError` if it does not exist or the caller may not delete it. */
  deleteFloor(projectId: Id, floorId: Id): Promise<void>;
  /**
   * Deletes the project with everything in it, its stored files included. Owners only: for anyone
   * else, or an unknown id, nothing is deleted and it throws `NotFoundError`.
   */
  deleteProject(projectId: Id): Promise<void>;
  /**
   * Removes the caller's own membership. Throws `NotFoundError` if the caller is not a member, or is
   * the owner (an owner cannot leave).
   */
  leaveProject(projectId: Id): Promise<void>;
}

export class NotFoundError extends Error {
  override name = 'NotFoundError';
}
