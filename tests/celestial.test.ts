import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNightFactor, computeMoonDirection } from '../src/env/celestial.ts';

test('computeNightFactor hides stars and moon during morning and afternoon', () => {
  for (const time of [0, 0.5, 1]) {
    const res = computeNightFactor(time, 0);
    assert.equal(res.nightMix, 0);
    assert.equal(res.starVisibility, 0);
    assert.equal(res.moonVisibility, 0);
    assert.equal(res.milkyWayVisibility, 0);
    assert.equal(res.sunVisibility, 1);
  }
});

test('computeNightFactor maximizes stars, milky way, and moon at clear night', () => {
  const res = computeNightFactor(2, 0);
  assert.equal(res.nightMix, 1);
  assert.equal(res.starVisibility, 1);
  assert.equal(res.moonVisibility, 1);
  assert.equal(res.milkyWayVisibility, 1);
  assert.equal(res.skyDeepness, 1);
  assert.equal(res.sunVisibility, 0);
});

test('computeNightFactor transitions monotonically from twilight to night', () => {
  const dusk = computeNightFactor(1.4, 0);
  const lateDusk = computeNightFactor(1.7, 0);
  assert.ok(dusk.starVisibility > 0 && dusk.starVisibility < lateDusk.starVisibility);
  assert.ok(dusk.moonVisibility > 0 && dusk.moonVisibility < lateDusk.moonVisibility);
  assert.ok(lateDusk.sunVisibility < dusk.sunVisibility);
});

test('computeNightFactor attenuates stars and moon during rain at night', () => {
  const clear = computeNightFactor(2, 0);
  const rainy = computeNightFactor(2, 1);
  assert.ok(rainy.starVisibility < clear.starVisibility * 0.25);
  assert.ok(rainy.moonVisibility < clear.moonVisibility * 0.35);
  assert.ok(rainy.milkyWayVisibility < clear.milkyWayVisibility * 0.15);
  assert.ok(rainy.starVisibility > 0);
  assert.ok(rainy.moonVisibility > 0);
});

test('computeMoonDirection returns a normalized vector elevated above the horizon', () => {
  const dir = computeMoonDirection();
  const len = Math.hypot(dir.x, dir.y, dir.z);
  assert.ok(Math.abs(len - 1) < 1e-6);
  assert.ok(dir.y > 0.35 && dir.y < 0.65);
  assert.ok(dir.x < 0 && dir.z > 0);
});
