import { InMemoryRepository, type Repository } from '@el-karta/core';
import { createStore } from 'zustand/vanilla';

interface SyntheticSaveState {
  /** Saves wait while this is set, so a test can see the saving state. */
  hold: boolean;
  /** Saves throw while this is set, like a lost connection. */
  fail: boolean;
  /** The stored documents, written to directly as another user would, to provoke a conflict. */
  remote: Repository | null;
}

/** Dev-only: how the synthetic page's in-memory saves behave, set by e2e tests through the module URL. */
export const syntheticSaveStore = createStore<SyntheticSaveState>()(() => ({
  hold: false,
  fail: false,
  remote: null,
}));

function untilReleased(): Promise<void> {
  if (!syntheticSaveStore.getState().hold) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = syntheticSaveStore.subscribe((s) => {
      if (s.hold) return;
      unsubscribe();
      resolve();
    });
  });
}

async function gate() {
  await untilReleased();
  if (syntheticSaveStore.getState().fail) throw new Error('Synthetic save failed');
}

/** A fresh in-memory repository whose saves follow `syntheticSaveStore`. */
export function createSyntheticRepository(): Repository {
  const stored = new InMemoryRepository();
  return {
    listProjects: () => stored.listProjects(),
    loadProject: (id) => stored.loadProject(id),
    // Set here rather than on creation, which React may run for a repository it then drops.
    createProject: (model) => {
      syntheticSaveStore.setState({ remote: stored });
      return stored.createProject(model);
    },
    saveProject: async (record, version) => {
      await gate();
      return stored.saveProject(record, version);
    },
    saveFloor: async (record, version) => {
      await gate();
      return stored.saveFloor(record, version);
    },
    createFloor: (record) => stored.createFloor(record),
    deleteFloor: (projectId, floorId) => stored.deleteFloor(projectId, floorId),
    deleteProject: (projectId) => stored.deleteProject(projectId),
    leaveProject: (projectId) => stored.leaveProject(projectId),
  };
}
