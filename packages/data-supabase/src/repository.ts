import {
  AttachmentRegion,
  MemberRole,
  NotFoundError,
  parseFloorRecord,
  parseProjectRecord,
  ProjectKind,
  type FloorRecord,
  type Id,
  type Model,
  type ProjectRecord,
  type ProjectSummary,
  type Repository,
  type SaveResult,
} from '@el-karta/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json, Tables } from './database.types.ts';

export type ElKartaClient = SupabaseClient<Database>;
/** The roles a project can be shared with; there is one owner, its creator. */
export type ShareRole = Exclude<MemberRole, 'owner'>;
export type AttachmentKind = 'floorplan' | 'photo' | 'panel_photo' | 'breaker_list';
type FileBody = Parameters<ReturnType<ElKartaClient['storage']['from']>['upload']>[1];

/** The storage bucket for every project file; objects live under `<projectId>/` (ADR 0004). */
export const PROJECT_FILES_BUCKET = 'project-files';

export interface NewAttachment {
  /** Chosen by the caller, like floor ids, so the model can refer to it before the upload ends. */
  id: Id;
  projectId: Id;
  floorId?: Id;
  kind: AttachmentKind;
  /** File extension without the dot, such as `png`; part of the storage path. */
  extension: string;
  contentType: string;
  body: FileBody;
  /** What a photo shows; validated before anything is stored. */
  region?: AttachmentRegion;
}

/** An attachment row as stored. */
export interface Attachment {
  id: Id;
  projectId: Id;
  floorId: Id | null;
  kind: AttachmentKind;
  storagePath: string;
  /** Null when the row has none, or one that is not a valid `AttachmentRegion`. */
  region: AttachmentRegion | null;
  /** ISO timestamp. */
  createdAt: string;
}

export interface SignedUrl {
  url: string;
  /** Milliseconds since the epoch, as `Date.now()`. */
  expiresAt: number;
}

/** `RepositoryError.code` when a project's files were removed but its row could not be deleted. */
export const FILES_REMOVED = 'files-removed';

const STORAGE_PAGE = 1000;

export class RepositoryError extends Error {
  override name = 'RepositoryError';
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

const fail = (error: { message: string; code?: string | undefined }): never => {
  throw new RepositoryError(error.message, error.code);
};

export const attachmentPath = (projectId: Id, attachmentId: Id, extension: string) => {
  if (!/^[a-z0-9]{1,8}$/.test(extension)) throw new RepositoryError(`Bad extension "${extension}"`);
  return `${projectId}/${attachmentId}.${extension}`;
};

// Documents are validated by Zod on the way in and out; the database only sees JSON.
const json = (value: unknown) => value as NonNullable<Json>;

const floorFromRow = (row: Tables<'floors'>): FloorRecord =>
  parseFloorRecord({
    id: row.id,
    projectId: row.project_id,
    buildingId: row.building_id,
    name: row.name,
    sortOrder: row.sort_order,
    version: row.version,
    data: row.data,
  });

const attachmentFromRow = (row: Tables<'attachments'>): Attachment => {
  const region = row.region === null ? null : AttachmentRegion.safeParse(row.region);
  return {
    id: row.id,
    projectId: row.project_id,
    floorId: row.floor_id,
    kind: row.kind as AttachmentKind,
    storagePath: row.storage_path,
    region: region?.success ? region.data : null,
    createdAt: row.created_at,
  };
};

const projectFromRow = (row: Tables<'projects'>): ProjectRecord =>
  parseProjectRecord({
    id: row.id,
    name: row.name,
    kind: row.kind,
    version: row.version,
    data: row.data,
  });

/**
 * Repository over Supabase. Always pass a client signed in as the user, never the service role,
 * so row level security decides what the caller can see and change.
 */
export class SupabaseRepository implements Repository {
  constructor(private readonly client: ElKartaClient) {}

  async listProjects(): Promise<ProjectSummary[]> {
    const userId = await this.#userId();
    const { data, error } = await this.client
      .from('projects')
      .select('id, name, kind, project_members(user_id, role)')
      .order('updated_at', { ascending: false });
    if (error) fail(error);
    return (data ?? []).map((row) => {
      const own = row.project_members.find((member) => member.user_id === userId);
      return {
        id: row.id,
        name: row.name,
        kind: ProjectKind.parse(row.kind),
        // A project is only listed to its members; the least role is the safe reading otherwise.
        role: own ? MemberRole.parse(own.role) : 'viewer',
        memberCount: row.project_members.length,
      };
    });
  }

  async loadProject(projectId: Id): Promise<Model> {
    const [project, floors] = await Promise.all([
      this.client.from('projects').select('*').eq('id', projectId).maybeSingle(),
      this.client.from('floors').select('*').eq('project_id', projectId).order('sort_order'),
    ]);
    if (project.error) fail(project.error);
    if (floors.error) fail(floors.error);
    if (!project.data) throw new NotFoundError(`Project ${projectId} not found`);
    const records = (floors.data ?? []).map(floorFromRow);
    return {
      project: projectFromRow(project.data),
      floors: Object.fromEntries(records.map((floor) => [floor.id, floor])),
    };
  }

  async createProject(model: Model): Promise<Model> {
    const { project } = model;
    const { error } = await this.client.rpc('create_project', {
      project: json({ id: project.id, name: project.name, kind: project.kind, data: project.data }),
      floors: json(
        Object.values(model.floors).map((floor) => ({
          id: floor.id,
          buildingId: floor.buildingId,
          name: floor.name,
          sortOrder: floor.sortOrder,
          data: floor.data,
        })),
      ),
    });
    if (error) fail(error);
    return this.loadProject(project.id);
  }

  async saveProject(
    record: ProjectRecord,
    expectedVersion: number,
  ): Promise<SaveResult<ProjectRecord>> {
    const { data, error } = await this.client
      .from('projects')
      .update({
        name: record.name,
        kind: record.kind,
        data: json(record.data),
        schema_version: record.data.schemaVersion,
        version: expectedVersion + 1,
      })
      .eq('id', record.id)
      .eq('version', expectedVersion)
      .select()
      .maybeSingle();
    if (error) fail(error);
    if (data) return { ok: true, record: projectFromRow(data) };
    const latest = await this.client.from('projects').select('*').eq('id', record.id).maybeSingle();
    if (latest.error) fail(latest.error);
    if (!latest.data) throw new NotFoundError(`Project ${record.id} not found`);
    return { ok: false, latest: projectFromRow(latest.data) };
  }

  async saveFloor(record: FloorRecord, expectedVersion: number): Promise<SaveResult<FloorRecord>> {
    const { data, error } = await this.client
      .from('floors')
      .update({
        building_id: record.buildingId,
        name: record.name,
        sort_order: record.sortOrder,
        data: json(record.data),
        schema_version: record.data.schemaVersion,
        version: expectedVersion + 1,
      })
      .eq('id', record.id)
      .eq('version', expectedVersion)
      .select()
      .maybeSingle();
    if (error) fail(error);
    if (data) return { ok: true, record: floorFromRow(data) };
    const latest = await this.client.from('floors').select('*').eq('id', record.id).maybeSingle();
    if (latest.error) fail(latest.error);
    if (!latest.data) throw new NotFoundError(`Floor ${record.id} not found`);
    return { ok: false, latest: floorFromRow(latest.data) };
  }

  async createFloor(record: FloorRecord): Promise<FloorRecord> {
    const { data, error } = await this.client
      .from('floors')
      .insert({
        id: record.id,
        project_id: record.projectId,
        building_id: record.buildingId,
        name: record.name,
        sort_order: record.sortOrder,
        data: json(record.data),
        schema_version: record.data.schemaVersion,
        version: record.version,
      })
      .select()
      .single();
    if (error) fail(error);
    return floorFromRow(data!);
  }

  async deleteFloor(projectId: Id, floorId: Id): Promise<void> {
    const { data, error } = await this.client
      .from('floors')
      .delete()
      .eq('id', floorId)
      .eq('project_id', projectId)
      .select('id');
    if (error) fail(error);
    if (!data?.length) throw new NotFoundError(`Floor ${floorId} not found`);
  }

  /**
   * Deletes the project. Its files go first, since the database cascade does not reach Storage: if
   * any cannot be removed, the row is kept. If the row then cannot be deleted, the error has the
   * code `FILES_REMOVED`, and calling this again finishes the job.
   */
  async deleteProject(projectId: Id): Promise<void> {
    if ((await this.#role(projectId)) !== 'owner')
      throw new NotFoundError(`Project ${projectId} not found`);
    const files = this.client.storage.from(PROJECT_FILES_BUCKET);
    const paths = await this.#listFiles(projectId);
    for (let start = 0; start < paths.length; start += STORAGE_PAGE) {
      const batch = paths.slice(start, start + STORAGE_PAGE);
      const removed = await files.remove(batch);
      if (removed.error) throw new RepositoryError(removed.error.message);
      if (removed.data.length < batch.length)
        throw new RepositoryError(`Could not remove the files of project ${projectId}`);
    }
    const { data, error } = await this.client
      .from('projects')
      .delete()
      .eq('id', projectId)
      .select('id');
    const notDeleted = error?.message ?? (data?.length ? null : `Project ${projectId} not deleted`);
    if (notDeleted !== null) throw new RepositoryError(notDeleted, FILES_REMOVED);
  }

  /** Removes the caller's own membership. The owner cannot leave (`NotFoundError`). */
  async leaveProject(projectId: Id): Promise<void> {
    const userId = await this.#userId();
    const { data, error } = await this.client
      .from('project_members')
      .delete()
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .select('user_id');
    if (error) fail(error);
    if (!data?.length) throw new NotFoundError(`No membership in ${projectId} to leave`);
  }

  /**
   * Stores a file in the project's storage folder and records it as an attachment, both as the
   * signed-in user: only owners and editors can. If the row cannot be added, the file is removed.
   */
  async uploadAttachment(attachment: NewAttachment): Promise<{ storagePath: string }> {
    const region =
      attachment.region === undefined ? null : AttachmentRegion.parse(attachment.region);
    const storagePath = attachmentPath(attachment.projectId, attachment.id, attachment.extension);
    const files = this.client.storage.from(PROJECT_FILES_BUCKET);
    const uploaded = await files.upload(storagePath, attachment.body, {
      contentType: attachment.contentType,
      upsert: false,
    });
    if (uploaded.error) throw new RepositoryError(uploaded.error.message);
    const { error } = await this.client.from('attachments').insert({
      id: attachment.id,
      project_id: attachment.projectId,
      floor_id: attachment.floorId ?? null,
      kind: attachment.kind,
      storage_path: storagePath,
      region: region === null ? null : json(region),
    });
    if (error) {
      await files.remove([storagePath]);
      fail(error);
    }
    return { storagePath };
  }

  /** A time-limited URL for reading an attachment's file. Any project member can get one. */
  async attachmentUrl(attachmentId: Id, expiresInSeconds = 3600): Promise<SignedUrl> {
    const { data, error } = await this.client
      .from('attachments')
      .select('storage_path')
      .eq('id', attachmentId)
      .maybeSingle();
    if (error) fail(error);
    if (!data) throw new NotFoundError(`Attachment ${attachmentId} not found`);
    const requestedAt = Date.now();
    const signed = await this.client.storage
      .from(PROJECT_FILES_BUCKET)
      .createSignedUrl(data.storage_path, expiresInSeconds);
    if (signed.error) throw new RepositoryError(signed.error.message);
    return { url: signed.data.signedUrl, expiresAt: requestedAt + expiresInSeconds * 1000 };
  }

  /** The floor's attachments of one kind that the caller can read, oldest first. */
  async listAttachments(floorId: Id, kind: AttachmentKind): Promise<Attachment[]> {
    const { data, error } = await this.client
      .from('attachments')
      .select('*')
      .eq('floor_id', floorId)
      .eq('kind', kind)
      .order('created_at')
      .order('id');
    if (error) fail(error);
    return (data ?? []).map(attachmentFromRow);
  }

  /**
   * Deletes an attachment's row, then its file. Owners and editors only; for anyone else, or an
   * unknown id, nothing is deleted and it throws `NotFoundError`. The row goes first, so a failed
   * file removal leaves an unreachable file rather than a row without one. Once the row is gone
   * the attachment is deleted, so a failed file removal is reported in `fileRemoved`, not thrown.
   */
  async deleteAttachment(attachmentId: Id): Promise<{ fileRemoved: boolean }> {
    const { data, error } = await this.client
      .from('attachments')
      .delete()
      .eq('id', attachmentId)
      .select('storage_path');
    if (error) fail(error);
    const row = data?.[0];
    if (!row) throw new NotFoundError(`Attachment ${attachmentId} not found`);
    const removed = await this.client.storage.from(PROJECT_FILES_BUCKET).remove([row.storage_path]);
    return { fileRemoved: !removed.error };
  }

  /** Adds an existing user (by the email they signed in with) to the project. Owners only. */
  async shareProject(projectId: Id, email: string, role: ShareRole = 'editor'): Promise<void> {
    const { error } = await this.client.rpc('share_project', {
      p_project_id: projectId,
      p_email: email,
      p_role: role,
    });
    if (error) fail(error);
  }

  async #userId(): Promise<string> {
    const { data, error } = await this.client.auth.getSession();
    if (error) fail(error);
    const id = data.session?.user.id;
    if (!id) throw new RepositoryError('Not signed in');
    return id;
  }

  /** The caller's role in the project, or null when they are not a member. */
  async #role(projectId: Id): Promise<MemberRole | null> {
    const userId = await this.#userId();
    const { data, error } = await this.client
      .from('project_members')
      .select('role')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) fail(error);
    return data ? MemberRole.parse(data.role) : null;
  }

  /** Every object under `prefix` in the project bucket, subfolders included. */
  async #listFiles(prefix: string): Promise<string[]> {
    const files = this.client.storage.from(PROJECT_FILES_BUCKET);
    const paths: string[] = [];
    for (let offset = 0; ; offset += STORAGE_PAGE) {
      const { data, error } = await files.list(prefix, {
        limit: STORAGE_PAGE,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw new RepositoryError(error.message);
      for (const entry of data) {
        const path = `${prefix}/${entry.name}`;
        // Storage lists a folder as an entry without an id.
        if (entry.id === null) paths.push(...(await this.#listFiles(path)));
        else paths.push(path);
      }
      if (data.length < STORAGE_PAGE) return paths;
    }
  }
}
