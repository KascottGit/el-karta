import { beforeEach, describe, expect, it } from 'vitest';
import { editorStore } from '../editor-store';
import { wallsStore } from './walls-store';

const WALLS_DEFAULT_MODE = wallsStore.getInitialState().mode;

beforeEach(() => {
  editorStore.getState().openFloor('f1', [{ collection: 'walls', id: 'w1' }]);
  wallsStore.setState({ detach: true, symmetric: true, mode: 'thickness' });
});

describe('wallsStore toggles', () => {
  it('switches detaching off when the selection changes', () => {
    editorStore.getState().select([{ collection: 'walls', id: 'w2' }]);
    expect(wallsStore.getState().detach).toBe(false);
    expect(wallsStore.getState().symmetric).toBe(true);
  });

  it('switches detaching off on another floor', () => {
    editorStore.getState().openFloor('f2');
    expect(wallsStore.getState().detach).toBe(false);
  });

  it('keeps detaching on for other editor changes', () => {
    editorStore.getState().setViewport({ x: 1, y: 2, scale: 3 });
    expect(wallsStore.getState().detach).toBe(true);
  });
});

describe('wall handle mode', () => {
  it('starts at Flytta', () => {
    expect(WALLS_DEFAULT_MODE).toBe('move');
  });

  it('goes back to Flytta when the selection changes', () => {
    editorStore.getState().select([{ collection: 'walls', id: 'w2' }]);
    expect(wallsStore.getState().mode).toBe('move');
  });

  it('goes back to Flytta on another floor', () => {
    editorStore.getState().openFloor('f2', [{ collection: 'walls', id: 'w1' }]);
    expect(wallsStore.getState().mode).toBe('move');
  });

  it('stays for the same selection in a new array and for other editor changes', () => {
    editorStore.getState().select([{ collection: 'walls', id: 'w1' }]);
    editorStore.getState().setViewport({ x: 1, y: 2, scale: 3 });
    expect(wallsStore.getState().mode).toBe('thickness');
    expect(wallsStore.getState().detach).toBe(true);
  });
});
