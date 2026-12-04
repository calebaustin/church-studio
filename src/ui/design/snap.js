// Alignment snapping for the design canvas. Works in page fractions.
// Snaps a moving box's left/center/right (and top/middle/bottom) to the page edges and center,
// to other items, to ruler guides and optionally to a grid. It also snaps to even spacing: the same gap
// as two other items already have, or the middle of the space between two items.
// Returns the adjusted move and the guides to draw (lines, and gap markers for even spacing).

const overlaps = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0;

/** Even-spacing targets along one axis, for items that share a row (x) or a column (y) with the box. */
function gapTargets(box, others, axis) {
  const [lo, hi, cLo, cHi] = axis === 'x' ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'];
  const size = box[hi] - box[lo];
  const row = others.filter((o) => overlaps(o[cLo], o[cHi], box[cLo], box[cHi])).sort((a, b) => a[lo] - b[lo]);
  const out = []; // { at: where box[lo] should go, marks: [[from, to], ...] gap spans to show }
  const gaps = [];
  for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
    const g = row[j][lo] - row[i][hi];
    if (g > 0.002) gaps.push({ a: row[i], b: row[j], g });
  }
  for (const o of row) {
    for (const { a, b, g } of gaps) {
      // Same gap as a and b, after the last of them or before the first.
      if (o === b) out.push({ at: o[hi] + g, marks: [[a[hi], b[lo]], [o[hi], o[hi] + g]] });
      if (o === a) out.push({ at: o[lo] - g - size, marks: [[a[hi], b[lo]], [o[lo] - g, o[lo]]] });
    }
  }
  // Centered in the space between two neighbors.
  for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
    const space = row[j][lo] - row[i][hi] - size;
    if (space > 0.004) { const g = space / 2; out.push({ at: row[i][hi] + g, marks: [[row[i][hi], row[i][hi] + g], [row[j][lo] - g, row[j][lo]]] }); }
  }
  return out;
}

export function snapMove(box, others, { thresholdX, thresholdY, grid = 0, aspect = 1, items = true, lines = null } = {}) {
  const xs = [0, 0.5, 1]; const ys = [0, 0.5, 1];
  if (items) for (const o of others) { xs.push(o.x0, (o.x0 + o.x1) / 2, o.x1); ys.push(o.y0, (o.y0 + o.y1) / 2, o.y1); }
  if (lines) { xs.push(...(lines.x || [])); ys.push(...(lines.y || [])); }
  if (grid) {
    for (let g = grid; g < 1; g += grid) xs.push(g);
    const gy = grid * aspect; // square cells: aspect = W / H
    for (let g = gy; g < 1; g += gy) ys.push(g);
  }
  const best = (edges, targets, th) => {
    let hit = null;
    for (const e of edges) for (const t of targets) {
      const d = t - e;
      if (Math.abs(d) <= th && (!hit || Math.abs(d) < Math.abs(hit.d))) hit = { d, at: t };
    }
    return hit;
  };
  let sx = best([box.x0, (box.x0 + box.x1) / 2, box.x1], xs, thresholdX);
  let sy = best([box.y0, (box.y0 + box.y1) / 2, box.y1], ys, thresholdY);
  // Even spacing wins only when it is closer than any line.
  let gx = null; let gy = null;
  if (items) {
    for (const t of gapTargets(box, others, 'x')) { const d = t.at - box.x0; if (Math.abs(d) <= thresholdX && (!gx || Math.abs(d) < Math.abs(gx.d))) gx = { d, marks: t.marks }; }
    for (const t of gapTargets(box, others, 'y')) { const d = t.at - box.y0; if (Math.abs(d) <= thresholdY && (!gy || Math.abs(d) < Math.abs(gy.d))) gy = { d, marks: t.marks }; }
    // When a line and an even gap land in the same place, both show.
    const pick = (line, gap) => (!gap || !line ? [line, gap] : Math.abs(gap.d) < Math.abs(line.d) - 1e-6 ? [null, gap] : Math.abs(gap.d - line.d) < 1e-6 ? [line, gap] : [line, null]);
    [sx, gx] = pick(sx, gx); [sy, gy] = pick(sy, gy);
  }
  const dx = sx ? sx.d : gx ? gx.d : 0; const dy = sy ? sy.d : gy ? gy.d : 0;
  // Draw every guide line that the snapped box now touches (center lines get their own look).
  const moved = { x0: box.x0 + dx, x1: box.x1 + dx, y0: box.y0 + dy, y1: box.y1 + dy };
  const guides = [];
  const near = (a, b) => Math.abs(a - b) < 1e-4;
  if (sx) for (const e of [moved.x0, (moved.x0 + moved.x1) / 2, moved.x1]) if (xs.some((t) => near(t, e))) guides.push({ axis: 'x', at: e, center: near(e, 0.5) });
  if (sy) for (const e of [moved.y0, (moved.y0 + moved.y1) / 2, moved.y1]) if (ys.some((t) => near(t, e))) guides.push({ axis: 'y', at: e, center: near(e, 0.5) });
  // Gap markers: short bars across each equal gap, at the middle of the moved box.
  if (gx) for (const [a, b] of gx.marks) guides.push({ gap: 'x', from: a, to: b, at: (moved.y0 + moved.y1) / 2 });
  if (gy) for (const [a, b] of gy.marks) guides.push({ gap: 'y', from: a, to: b, at: (moved.x0 + moved.x1) / 2 });
  return { dx, dy, guides };
}

/** Line items up along their edges or centers, within the box around all of them. */
export function alignBoxes(boxes, where) {
  const x0 = Math.min(...boxes.map((b) => b.x0)); const x1 = Math.max(...boxes.map((b) => b.x1));
  const y0 = Math.min(...boxes.map((b) => b.y0)); const y1 = Math.max(...boxes.map((b) => b.y1));
  return boxes.map((b) => ({
    dx: where === 'left' ? x0 - b.x0 : where === 'right' ? x1 - b.x1 : where === 'hcenter' ? (x0 + x1) / 2 - (b.x0 + b.x1) / 2 : 0,
    dy: where === 'top' ? y0 - b.y0 : where === 'bottom' ? y1 - b.y1 : where === 'vcenter' ? (y0 + y1) / 2 - (b.y0 + b.y1) / 2 : 0,
  }));
}

/** Even gaps between three or more items, keeping the first and last where they are. Returns a move for each. */
export function distributeBoxes(boxes, axis) {
  const [lo, hi] = axis === 'x' ? ['x0', 'x1'] : ['y0', 'y1'];
  const order = boxes.map((b, i) => ({ b, i })).sort((a, c) => a.b[lo] - c.b[lo]);
  const span = order[order.length - 1].b[hi] - order[0].b[lo];
  const total = order.reduce((s, { b }) => s + (b[hi] - b[lo]), 0);
  const gap = (span - total) / (order.length - 1);
  const moves = boxes.map(() => ({ dx: 0, dy: 0 }));
  let at = order[0].b[lo];
  for (const { b, i } of order) {
    const d = at - b[lo];
    moves[i] = axis === 'x' ? { dx: d, dy: 0 } : { dx: 0, dy: d };
    at += b[hi] - b[lo] + gap;
  }
  return moves;
}
