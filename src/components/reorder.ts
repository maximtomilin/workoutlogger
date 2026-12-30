export type RowLayout = { y: number; height: number };

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const result = [...items];
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}

// How far a row can be dragged up and down before it reaches the end of the list
export function room(rows: RowLayout[], from: number): { up: number; down: number } {
  const last = rows[rows.length - 1];
  return {
    up: rows[from].y - rows[0].y,
    down: last.y + last.height - rows[from].y - rows[from].height,
  };
}

// Where a row lands when it is dropped `distance` below (or, if negative, above) its own place.
// It passes another row once its leading edge is past the middle of that row.
export function dropIndex(rows: RowLayout[], from: number, distance: number): number {
  const top = rows[from].y + distance;
  const bottom = top + rows[from].height;
  return rows.filter((row, i) => {
    if (i === from) return false;
    const middle = row.y + row.height / 2;
    return i < from ? middle <= top : middle < bottom;
  }).length;
}

// How far row `index` makes room while the row at `from` hovers over `to`
export function rowShift(rows: RowLayout[], from: number, to: number, index: number): number {
  if (index === from || rows.length < 2) return 0;
  const gap =
    from < rows.length - 1
      ? rows[from + 1].y - rows[from].y - rows[from].height
      : rows[from].y - rows[from - 1].y - rows[from - 1].height;
  const space = rows[from].height + gap;
  if (index > from && index <= to) return -space;
  if (index < from && index >= to) return space;
  return 0;
}
