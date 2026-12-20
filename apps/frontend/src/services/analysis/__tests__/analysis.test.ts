import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveClassificationService } from '../MoveClassificationService';
import { getPositionKey, toCanonicalUci, isStandardOpeningMove } from '../AnalysisEngine';

test('MoveClassificationService classifies all six CPL tiers accurately', () => {
  assert.equal(MoveClassificationService.classify(0), 'BEST');
  assert.equal(MoveClassificationService.classify(20), 'EXCELLENT');
  assert.equal(MoveClassificationService.classify(50), 'GOOD');
  assert.equal(MoveClassificationService.classify(100), 'INACCURACY');
  assert.equal(MoveClassificationService.classify(200), 'MISTAKE');
  assert.equal(MoveClassificationService.classify(201), 'BLUNDER');
});

test('MoveClassificationService calculates exponential decay accuracy cleanly', () => {
  assert.equal(MoveClassificationService.calculateMoveAccuracy(0), 100);
  assert.equal(MoveClassificationService.calculateMoveAccuracy(-15), 100);
  assert.equal(MoveClassificationService.calculateMoveAccuracy(20), 90.5);
  assert.equal(MoveClassificationService.calculateMoveAccuracy(100), 60.7);
});

test('getPositionKey strips halfmove and fullmove counters for transposition caching', () => {
  const fen1 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  const fen2 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 4 9';
  assert.equal(getPositionKey(fen1), getPositionKey(fen2));
  assert.equal(getPositionKey(fen1), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3');
});

test('toCanonicalUci normalizes case and promotion notation', () => {
  assert.equal(toCanonicalUci('E7', 'E8', '=Q'), 'e7e8q');
  assert.equal(toCanonicalUci('g1', 'f3'), 'g1f3');
});

test('isStandardOpeningMove recognizes opening plies and ignores late moves', () => {
  assert.equal(isStandardOpeningMove(1, 'e4'), true);
  assert.equal(isStandardOpeningMove(2, 'c5'), true);
  assert.equal(isStandardOpeningMove(6, 'O-O'), true);
  assert.equal(isStandardOpeningMove(12, 'e4'), false);
});
