import assert from 'node:assert/strict';
import test from 'node:test';
import {
  QH_PALETTE,
  computeBayLayout,
  computeGateLayout,
  computeMottoParapetSpec,
} from '../../src/landmarks/quochoc-details.ts';

test('computeBayLayout produces evenly spaced bays and interior dividers', () => {
  const layout = computeBayLayout(21.0, 3.5, 0.3);
  assert.equal(layout.count, 6);
  assert.ok(Math.abs(layout.bayWidth - 3.4) < 1e-6);
  assert.equal(layout.centers.length, 6);
  assert.equal(layout.dividers.length, 5);
  assert.ok(Math.abs(layout.centers[0] + layout.centers[5]) < 1e-6);
});

test('computeGateLayout preserves historical 9.1m x 7.3m envelope and places sign on lower arch lintel', () => {
  const spec = computeGateLayout(9.1, 2.2);
  assert.equal(spec.colUs.length, 4);
  assert.equal(spec.colVs.length, 2);
  assert.ok(spec.signCenterY > spec.yPlinthTop && spec.signCenterY < spec.yBalc);
  assert.ok(spec.maxTopAboveGround >= 7.1 && spec.maxTopAboveGround <= 7.6);
});

test('computeMottoParapetSpec keeps motto parapet below the main roof ridge to preserve building height checks', () => {
  const eaveY = 11.4;
  const roofH = 4.18;
  const spec = computeMottoParapetSpec(32.6, eaveY, roofH);
  assert.equal(spec.withinRidge, true);
  assert.ok(spec.topY < eaveY + roofH - 0.6);
  assert.ok(spec.plaqueWidth > 12);
});

test('QH_PALETTE hex codes are valid 6-digit colors', () => {
  for (const val of Object.values(QH_PALETTE)) {
    assert.match(val, /^#[0-9a-f]{6}$/i);
  }
});
