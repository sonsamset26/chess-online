import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMoveClock,
  validateTimeControl,
  resolveReconnectSeat,
} from '../modules/match/match.utils';
import { MatchService } from '../modules/match/match.service';
import { AuthService } from '../modules/auth/auth.service';

test('applyMoveClock flags timeout before adding increment (FIDE rule)', () => {
  // Remaining 1000ms, elapsed 1500ms, +2000ms increment -> MUST time out, never rescued by increment
  const flagged = applyMoveClock(1000, 1500, 2000);
  assert.equal(flagged.timedOut, true);
  assert.equal(flagged.nextTimeMs, 0);

  // Remaining 1000ms, elapsed 1000ms -> exact zero is also a timeout
  const exactZero = applyMoveClock(1000, 1000, 5000);
  assert.equal(exactZero.timedOut, true);
  assert.equal(exactZero.nextTimeMs, 0);

  // Remaining 1000ms, elapsed 400ms, +2000ms increment -> 600 + 2000 = 2600ms
  const valid = applyMoveClock(1000, 400, 2000);
  assert.equal(valid.timedOut, false);
  assert.equal(valid.nextTimeMs, 2600);
});

test('validateTimeControl enforces safe bounds and rejects overflow/negative values', () => {
  const defaults = validateTimeControl(undefined);
  assert.equal(defaults.valid, true);
  if (defaults.valid) {
    assert.equal(defaults.config.initialTimeMs, 600_000);
    assert.equal(defaults.config.incrementMs, 0);
  }

  assert.equal(validateTimeControl({ initialTimeMs: -5000, incrementMs: 0 }).valid, false);
  assert.equal(validateTimeControl({ initialTimeMs: 0, incrementMs: 0 }).valid, false);
  assert.equal(validateTimeControl({ initialTimeMs: Number.NaN, incrementMs: 0 }).valid, false);
  assert.equal(validateTimeControl({ initialTimeMs: 2_500_000_000, incrementMs: 0 }).valid, false);
  assert.equal(validateTimeControl({ initialTimeMs: 300_000, incrementMs: -1000 }).valid, false);
  assert.equal(validateTimeControl({ initialTimeMs: 300_000, incrementMs: 120_000 }).valid, false);

  const blitz = validateTimeControl({ initialTimeMs: 180_000, incrementMs: 2_000 });
  assert.equal(blitz.valid, true);
});

test('resolveReconnectSeat requires verified JWT for rated/tournament rooms and logged-in seats', () => {
  const ratedRoom = {
    isRated: true,
    players: {
      white: { socketId: 's1', userId: 'user_w', username: 'Alice', eloRating: 1500, isConnected: false },
      black: { socketId: 's2', userId: 'user_b', username: 'Bob', eloRating: 1500, isConnected: true },
    },
  };

  // Unauthenticated hijack attempt using victim userId or username must fail
  assert.equal(resolveReconnectSeat(ratedRoom, null, 'user_w'), null);
  assert.equal(resolveReconnectSeat(ratedRoom, null, 'Alice'), null);
  // Different logged-in user passing victim fallbackUserId must fail
  assert.equal(resolveReconnectSeat(ratedRoom, 'attacker_id', 'user_w'), null);
  // Legitimate JWT owner succeeds
  assert.equal(resolveReconnectSeat(ratedRoom, 'user_w', 'user_b'), 'w');

  // Unrated friend room allows guest_* seat fallback only for matching guest_* seat
  const friendRoom = {
    isRated: false,
    players: {
      white: { socketId: 's1', userId: 'guest_abc12345', username: 'GuestW', eloRating: 1200, isConnected: false },
      black: { socketId: 's2', userId: 'real_user_id', username: 'RealUser', eloRating: 1400, isConnected: false },
    },
  };
  assert.equal(resolveReconnectSeat(friendRoom, null, 'guest_abc12345'), 'w');
  assert.equal(resolveReconnectSeat(friendRoom, null, 'real_user_id'), null);
  assert.equal(resolveReconnectSeat(friendRoom, 'real_user_id'), 'b');
});

test('MatchService.validateAnalysisPayload sanitizes valid input and rejects malformed/oversized payloads', () => {
  const ok = MatchService.validateAnalysisPayload({
    whiteAccuracy: 88.5,
    blackAccuracy: 79.2,
    whiteAvgCpl: 22,
    blackAvgCpl: 45,
    moveClassifications: [
      { ply: 1, san: 'e4', classification: 'BEST', eval: 25, bestMoveSan: 'e4' },
    ],
  });
  assert.equal(ok.whiteAccuracy, 88.5);
  assert.equal(ok.moveClassifications.length, 1);

  assert.throws(
    () => MatchService.validateAnalysisPayload({ whiteAccuracy: 150, blackAccuracy: 50 }),
    (err: any) => err?.statusCode === 400 && /whiteAccuracy/.test(err?.message || '')
  );
  assert.throws(
    () =>
      MatchService.validateAnalysisPayload(
        {
          whiteAccuracy: 80,
          blackAccuracy: 80,
          moveClassifications: Array.from({ length: 10 }, (_, i) => ({
            ply: i + 1,
            san: 'e4',
            classification: 'GOOD',
          })),
        },
        5
      ),
    (err: any) => err?.statusCode === 400 && /moveClassifications/.test(err?.message || '')
  );
});

test('AuthService.googleLogin rejects clearly when GOOGLE_CLIENT_ID is not configured', async () => {
  const prev = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    await assert.rejects(
      () => AuthService.googleLogin('ya29.fake-access-token'),
      (err: any) => err?.statusCode === 500 && /GOOGLE_CLIENT_ID/.test(err?.message || '')
    );
  } finally {
    if (prev !== undefined) process.env.GOOGLE_CLIENT_ID = prev;
  }
});
