import test from 'node:test';
import assert from 'node:assert/strict';
import { alignBoxes, distributeBoxes, snapMove } from '../src/ui/design/snap.js';

const box = (x0, x1, y0 = 0.4, y1 = 0.5) => ({ x0, x1, y0, y1 });
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('distribute keeps the ends and evens the gaps', () => {
  const bx = [box(0.1, 0.2), box(0.25, 0.3), box(0.7, 0.8)];
  const m = distributeBoxes(bx, 'x');
  assert.equal(m[0].dx, 0); assert.equal(m[2].dx, 0);
  const mid = { x0: 0.25 + m[1].dx, x1: 0.3 + m[1].dx };
  assert.ok(near(mid.x0 - 0.2, 0.7 - mid.x1));
});

test('align left lines up left edges', () => {
  const m = alignBoxes([box(0.1, 0.2), box(0.3, 0.5)], 'left');
  assert.ok(near(0.3 + m[1].dx, 0.1));
});

test('snaps to the same gap two items already have', () => {
  // a and b have a 0.1 gap; moving box sits just past b, should snap to b.x1 + 0.1.
  const others = [box(0.1, 0.2), box(0.3, 0.4)];
  const s = snapMove(box(0.505, 0.6), others, { thresholdX: 0.01, thresholdY: 0.001, items: true });
  assert.ok(near(0.505 + s.dx, 0.5));
  assert.ok(s.guides.some((g) => g.gap === 'x'));
});

test('snaps to ruler guides', () => {
  const s = snapMove(box(0.33, 0.4, 0.1, 0.2), [], { thresholdX: 0.01, thresholdY: 0.001, items: false, lines: { x: [0.335], y: [] } });
  assert.ok(near(0.33 + s.dx, 0.335));
});
