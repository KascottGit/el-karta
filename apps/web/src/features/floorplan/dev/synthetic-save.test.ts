import { generateProject, type FloorRecord } from '@el-karta/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createSyntheticRepository, syntheticSaveStore } from './synthetic-save';

const firstFloor = (floors: Record<string, FloorRecord>) => Object.values(floors)[0]!;

async function setUp() {
  const repository = createSyntheticRepository();
  const model = await repository.createProject(generateProject('small'));
  return { repository, model, floor: firstFloor(model.floors) };
}

afterEach(() => {
  syntheticSaveStore.setState({ hold: false, fail: false, remote: null });
});

describe('createSyntheticRepository', () => {
  it('saves to memory and exposes the stored copy once the project is created', async () => {
    const { repository, model, floor } = await setUp();
    const result = await repository.saveFloor(floor, floor.version);
    expect(result.ok).toBe(true);
    const remote = syntheticSaveStore.getState().remote!;
    expect(firstFloor((await remote.loadProject(model.project.id)).floors).version).toBe(
      floor.version + 1,
    );
  });

  it('fails saves while `fail` is set', async () => {
    const { repository, floor } = await setUp();
    syntheticSaveStore.setState({ fail: true });
    await expect(repository.saveFloor(floor, floor.version)).rejects.toThrow();
    syntheticSaveStore.setState({ fail: false });
    expect((await repository.saveFloor(floor, floor.version)).ok).toBe(true);
  });

  it('holds saves until released', async () => {
    const { repository, floor } = await setUp();
    syntheticSaveStore.setState({ hold: true });
    let done = false;
    const saving = repository.saveFloor(floor, floor.version).then((r) => {
      done = true;
      return r;
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(done).toBe(false);
    syntheticSaveStore.setState({ hold: false });
    expect((await saving).ok).toBe(true);
  });

  it('reports a version conflict after another client saved through the stored copy', async () => {
    const { repository, floor } = await setUp();
    await syntheticSaveStore.getState().remote!.saveFloor(floor, floor.version);
    const result = await repository.saveFloor(floor, floor.version);
    expect(result.ok).toBe(false);
  });
});
