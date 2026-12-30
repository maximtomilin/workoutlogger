import { describe, expect, it } from 'vitest';
import { dropIndex, moveItem, room, rowShift } from '../src/components/reorder';

// Three rows with 10 between them; the middle one is tall, like one that is being edited
const rows = [
  { y: 0, height: 60 },
  { y: 70, height: 200 },
  { y: 280, height: 60 },
];

describe('dragging a row', () => {
  it('moves an item up or down', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });

  it('passes a row once its edge is past the middle of that row', () => {
    expect(dropIndex(rows, 0, 0)).toBe(0);
    expect(dropIndex(rows, 0, 110)).toBe(0);
    expect(dropIndex(rows, 0, 111)).toBe(1);
    expect(dropIndex(rows, 0, 5000)).toBe(2);
    expect(dropIndex(rows, 2, -109)).toBe(2);
    expect(dropIndex(rows, 2, -111)).toBe(1);
    expect(dropIndex(rows, 2, -5000)).toBe(0);
  });

  it('can reach both ends of the list', () => {
    expect(room(rows, 0)).toEqual({ up: 0, down: 280 });
    expect(room(rows, 1)).toEqual({ up: 70, down: 70 });
    for (const from of [0, 1, 2]) {
      const { up, down } = room(rows, from);
      expect([dropIndex(rows, from, -up), dropIndex(rows, from, down)]).toEqual([0, 2]);
    }
  });

  it('makes exactly enough room for the dragged row', () => {
    expect([0, 1, 2].map((i) => rowShift(rows, 0, 2, i))).toEqual([0, -70, -70]);
    expect([0, 1, 2].map((i) => rowShift(rows, 1, 0, i))).toEqual([210, 0, 0]);
    expect([0, 1, 2].map((i) => rowShift(rows, 2, 1, i))).toEqual([0, 70, 0]);
    expect(rowShift([rows[0]], 0, 0, 0)).toBe(0);
  });
});
