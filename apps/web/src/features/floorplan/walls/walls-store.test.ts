import { beforeEach, describe, expect, it } from 'vitest';
import { editorStore } from '../editor-store';
import { wallsStore } from './walls-store';

beforeEach(() => {
  editorStore.getState().openFloor('f1', [{ collection: 'walls', id: 'w1' }]);
  wallsStore.setState({ detach: true, symmetric: true });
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
