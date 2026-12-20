import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateElo } from '../utils/elo';

test('calculateElo awards +16 / -16 for equal players when White wins', () => {
  const res = calculateElo(1200, 1200, 'w', 32);
  assert.equal(res.white.delta, 16);
  assert.equal(res.white.newElo, 1216);
  assert.equal(res.black.delta, -16);
  assert.equal(res.black.newElo, 1184);
});

test('calculateElo yields zero delta for a draw between equal players', () => {
  const res = calculateElo(1500, 1500, 'd', 32);
  assert.equal(res.white.delta, 0);
  assert.equal(res.black.delta, 0);
  assert.equal(res.white.newElo, 1500);
  assert.equal(res.black.newElo, 1500);
});

test('calculateElo gives a larger gain for an upset win than a favorite win', () => {
  const upset = calculateElo(1200, 1600, 'w', 32);
  const favorite = calculateElo(1600, 1200, 'w', 32);
  assert.ok(upset.white.delta > favorite.white.delta);
  assert.equal(upset.white.delta + upset.black.delta, 0);
});

test('calculateElo enforces minimum Elo floor of 100', () => {
  const res = calculateElo(105, 105, 'b', 32);
  assert.equal(res.white.newElo, 100);
  assert.ok(res.black.newElo > 105);
});
