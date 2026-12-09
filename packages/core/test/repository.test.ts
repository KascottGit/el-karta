import { describe, expect, it } from 'vitest';
import { generateProject, InMemoryRepository, NotFoundError } from '../src/index.ts';

const project = (seed: number) => generateProject('small', seed);

describe('InMemoryRepository projects and membership', () => {
  it('lists created projects as owned and shared ones with their role and member count', async () => {
    const repo = new InMemoryRepository();
    const own = await repo.createProject(project(1));
    const shared = await repo.addSharedProject(project(2), 'editor', 3);
    const summaries = await repo.listProjects();
    expect(summaries.find((p) => p.id === own.project.id)).toMatchObject({
      role: 'owner',
      memberCount: 1,
    });
    expect(summaries.find((p) => p.id === shared.project.id)).toMatchObject({
      role: 'editor',
      memberCount: 3,
    });
  });

  it('lets the owner delete a project with its floors', async () => {
    const repo = new InMemoryRepository();
    const kept = await repo.createProject(project(1));
    const gone = await repo.createProject(project(2));
    await repo.deleteProject(gone.project.id);
    expect((await repo.listProjects()).map((p) => p.id)).toEqual([kept.project.id]);
    await expect(repo.loadProject(gone.project.id)).rejects.toThrow(NotFoundError);
    const [floor] = Object.values(gone.floors);
    await expect(repo.saveFloor(floor!, floor!.version)).rejects.toThrow(NotFoundError);
    await expect(repo.deleteProject(gone.project.id)).rejects.toThrow(NotFoundError);
  });

  it('does not let a member who is not the owner delete the project', async () => {
    const repo = new InMemoryRepository();
    const shared = await repo.addSharedProject(project(1), 'viewer');
    await expect(repo.deleteProject(shared.project.id)).rejects.toThrow(NotFoundError);
    expect(await repo.loadProject(shared.project.id)).toEqual(shared);
  });

  it('lets a member leave, but not the owner', async () => {
    const repo = new InMemoryRepository();
    const own = await repo.createProject(project(1));
    const shared = await repo.addSharedProject(project(2), 'editor');
    await repo.leaveProject(shared.project.id);
    expect((await repo.listProjects()).map((p) => p.id)).toEqual([own.project.id]);
    await expect(repo.leaveProject(shared.project.id)).rejects.toThrow(NotFoundError);
    await expect(repo.leaveProject(own.project.id)).rejects.toThrow(NotFoundError);
    expect(await repo.loadProject(own.project.id)).toEqual(own);
  });
});
