import { parseFloorRecord, parseProjectRecord } from '../migrations/index.ts';
import type { FloorRecord, Id, MemberRole, Model, ProjectRecord } from '../schemas/index.ts';
import {
  NotFoundError,
  type ProjectSummary,
  type Repository,
  type SaveResult,
} from './repository.ts';

interface StoredProject {
  project: string;
  floors: Map<Id, string>;
  role: MemberRole;
  memberCount: number;
}

/** Runs synchronously but reports errors as rejected promises, like a remote repository would. */
const settle = <T>(fn: () => T | Promise<T>): Promise<T> => {
  try {
    return Promise.resolve(fn());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
};

/**
 * Stores serialized documents and parses them on load, like a database would. For tests, demos and
 * offline tooling. Seen by one signed-in person: the owner of what they create, and a member of what
 * `addSharedProject` adds.
 */
export class InMemoryRepository implements Repository {
  readonly #projects = new Map<Id, StoredProject>();

  listProjects(): Promise<ProjectSummary[]> {
    return settle(() =>
      [...this.#projects.values()].map(({ project, role, memberCount }) => {
        const { id, name, kind } = parseProjectRecord(JSON.parse(project));
        return { id, name, kind, role, memberCount };
      }),
    );
  }

  loadProject(projectId: Id): Promise<Model> {
    return settle(() => {
      const stored = this.#get(projectId);
      const floors: Record<Id, FloorRecord> = {};
      for (const raw of stored.floors.values()) {
        const floor = parseFloorRecord(JSON.parse(raw));
        floors[floor.id] = floor;
      }
      return { project: parseProjectRecord(JSON.parse(stored.project)), floors };
    });
  }

  createProject(model: Model): Promise<Model> {
    return this.#store(model, 'owner', 1);
  }

  /** Adds a project someone else owns and has shared with this person as `role`. */
  addSharedProject(
    model: Model,
    role: Exclude<MemberRole, 'owner'>,
    memberCount = 2,
  ): Promise<Model> {
    return this.#store(model, role, memberCount);
  }

  saveProject(record: ProjectRecord, expectedVersion: number): Promise<SaveResult<ProjectRecord>> {
    return settle(() => {
      const stored = this.#get(record.id);
      const current = parseProjectRecord(JSON.parse(stored.project));
      if (current.version !== expectedVersion) return { ok: false, latest: current };
      const saved = { ...record, version: expectedVersion + 1 };
      stored.project = JSON.stringify(saved);
      return { ok: true, record: saved };
    });
  }

  saveFloor(record: FloorRecord, expectedVersion: number): Promise<SaveResult<FloorRecord>> {
    return settle(() => {
      const raw = this.#get(record.projectId).floors.get(record.id);
      if (raw === undefined) throw new NotFoundError(`Floor ${record.id} not found`);
      const current = parseFloorRecord(JSON.parse(raw));
      if (current.version !== expectedVersion) return { ok: false, latest: current };
      const saved = { ...record, version: expectedVersion + 1 };
      this.#get(record.projectId).floors.set(record.id, JSON.stringify(saved));
      return { ok: true, record: saved };
    });
  }

  createFloor(record: FloorRecord): Promise<FloorRecord> {
    return settle(() => {
      const { floors } = this.#get(record.projectId);
      if (floors.has(record.id)) throw new Error(`Floor ${record.id} already exists`);
      const raw = JSON.stringify(record);
      const stored = parseFloorRecord(JSON.parse(raw));
      floors.set(record.id, raw);
      return stored;
    });
  }

  deleteFloor(projectId: Id, floorId: Id): Promise<void> {
    return settle(() => {
      if (!this.#get(projectId).floors.delete(floorId))
        throw new NotFoundError(`Floor ${floorId} not found`);
    });
  }

  deleteProject(projectId: Id): Promise<void> {
    return settle(() => {
      if (this.#get(projectId).role !== 'owner')
        throw new NotFoundError(`Project ${projectId} not found`);
      this.#projects.delete(projectId);
    });
  }

  leaveProject(projectId: Id): Promise<void> {
    return settle(() => {
      if (this.#get(projectId).role === 'owner')
        throw new NotFoundError(`No membership in ${projectId} to leave`);
      this.#projects.delete(projectId);
    });
  }

  #store(model: Model, role: MemberRole, memberCount: number): Promise<Model> {
    return settle(() => {
      if (this.#projects.has(model.project.id))
        throw new Error(`Project ${model.project.id} already exists`);
      this.#projects.set(model.project.id, {
        project: JSON.stringify(model.project),
        floors: new Map(
          Object.values(model.floors).map((floor) => [floor.id, JSON.stringify(floor)]),
        ),
        role,
        memberCount,
      });
      return this.loadProject(model.project.id);
    });
  }

  #get(projectId: Id): StoredProject {
    const stored = this.#projects.get(projectId);
    if (!stored) throw new NotFoundError(`Project ${projectId} not found`);
    return stored;
  }
}
