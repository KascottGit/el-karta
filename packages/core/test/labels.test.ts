import { describe, expect, it } from 'vitest';
import { countsUp, fillLabel, labelSequence } from '../src/index.ts';

describe('fillLabel', () => {
  it('fills n, parent, room and floor, and leaves missing values as written', () => {
    expect(fillLabel('{parent}-F{n}', { n: 3, parent: 'C' })).toBe('C-F3');
    expect(fillLabel('{floor} {room} L{n}', { n: 2, room: 'Kök', floor: 'Plan 1' })).toBe(
      'Plan 1 Kök L2',
    );
    expect(fillLabel('{parent}-F{n}', { n: 1 })).toBe('{parent}-F1');
    expect(fillLabel('{unknown}{n}', { n: 1 })).toBe('{unknown}1');
  });

  it('pads n with zeros to the given width', () => {
    expect(fillLabel('L{n:2}', { n: 1 })).toBe('L01');
    expect(fillLabel('L{n:3}', { n: 120 })).toBe('L120');
    expect(fillLabel('L{n:3}', { n: 1234 })).toBe('L1234');
    expect(fillLabel('L{n:2}', { n: -3 })).toBe('L-03');
    expect(fillLabel('{room:2}', { room: 'Kök' })).toBe('Kök');
  });

  it('tells whether a template counts up', () => {
    expect(countsUp('UC2-F{n}')).toBe(true);
    expect(countsUp('L{n:2}')).toBe(true);
    expect(countsUp('{room}')).toBe(false);
  });
});

describe('labelSequence', () => {
  it('counts from start in steps, with each item its own values', () => {
    expect(labelSequence('UC2-F{n}', { start: 1, step: 1 }, 3)).toEqual([
      'UC2-F1',
      'UC2-F2',
      'UC2-F3',
    ]);
    expect(
      labelSequence('{room} {n:2}', { start: 10, step: 5 }, 2, (i) => ({
        room: i === 0 ? 'Kök' : 'Hall',
      })),
    ).toEqual(['Kök 10', 'Hall 15']);
    expect(labelSequence('x', { start: 1, step: 1 }, 0)).toEqual([]);
  });
});
