import { useState, useEffect, useRef } from 'react';
import { ClockPayload } from './useSocket';

const DEFAULT_TIME_MS = 600000;

interface UseChessClockOptions {
  currentClock: ClockPayload | null;
  isBotGame: boolean;
  currentStatus: string;
  currentTurn: 'w' | 'b';
  fen: string;
  moveCount: number;
  isPlayTab: boolean;
  onBotTimeout: (winnerStatus: 'WHITE_WIN' | 'BLACK_WIN', message: string) => void;
}

export function useChessClock({
  currentClock,
  isBotGame,
  currentStatus,
  currentTurn,
  fen,
  moveCount,
  isPlayTab,
  onBotTimeout,
}: UseChessClockOptions) {
  const [whiteDisplayTimeMs, setWhiteDisplayTimeMs] = useState<number>(DEFAULT_TIME_MS);
  const [blackDisplayTimeMs, setBlackDisplayTimeMs] = useState<number>(DEFAULT_TIME_MS);

  const clockBaselineRef = useRef<{
    whiteBaseMs: number;
    blackBaseMs: number;
    activeColor: 'w' | 'b';
    turnStartedAt: number;
  }>({
    whiteBaseMs: DEFAULT_TIME_MS,
    blackBaseMs: DEFAULT_TIME_MS,
    activeColor: 'w',
    turnStartedAt: Date.now(),
  });

  const prevTurnRef = useRef<'w' | 'b'>('w');
  const onBotTimeoutRef = useRef(onBotTimeout);
  onBotTimeoutRef.current = onBotTimeout;

  // 1. Sync authoritative clock snapshot from Socket.IO server
  useEffect(() => {
    if (!currentClock) return;
    clockBaselineRef.current = {
      whiteBaseMs: currentClock.whiteTimeMs,
      blackBaseMs: currentClock.blackTimeMs,
      activeColor: currentClock.activeColor,
      turnStartedAt: currentClock.turnStartedAt || Date.now(),
    };
    setWhiteDisplayTimeMs(currentClock.whiteTimeMs);
    setBlackDisplayTimeMs(currentClock.blackTimeMs);
  }, [currentClock]);

  // 2. Track turn transitions for offline PvAI games
  useEffect(() => {
    if (isBotGame && currentStatus === 'IN_PROGRESS' && currentTurn !== prevTurnRef.current) {
      const now = Date.now();
      const elapsed = Math.max(0, now - clockBaselineRef.current.turnStartedAt);
      if (prevTurnRef.current === 'w') {
        clockBaselineRef.current.whiteBaseMs = Math.max(0, clockBaselineRef.current.whiteBaseMs - elapsed);
        setWhiteDisplayTimeMs(clockBaselineRef.current.whiteBaseMs);
      } else {
        clockBaselineRef.current.blackBaseMs = Math.max(0, clockBaselineRef.current.blackBaseMs - elapsed);
        setBlackDisplayTimeMs(clockBaselineRef.current.blackBaseMs);
      }
      clockBaselineRef.current.turnStartedAt = now;
      clockBaselineRef.current.activeColor = currentTurn;
      prevTurnRef.current = currentTurn;
    }
  }, [fen, isBotGame, currentStatus, currentTurn]);

  // 3. Reset clock when a new PvAI game begins
  useEffect(() => {
    if (moveCount === 0 && isBotGame && isPlayTab) {
      const startTurn = (fen ? fen.split(' ')[1] : 'w') as 'w' | 'b';
      clockBaselineRef.current = {
        whiteBaseMs: DEFAULT_TIME_MS,
        blackBaseMs: DEFAULT_TIME_MS,
        activeColor: startTurn,
        turnStartedAt: Date.now(),
      };
      setWhiteDisplayTimeMs(DEFAULT_TIME_MS);
      setBlackDisplayTimeMs(DEFAULT_TIME_MS);
      prevTurnRef.current = startTurn;
    }
  }, [moveCount, isBotGame, fen, isPlayTab]);

  // 4. Local 100ms countdown interpolation loop
  useEffect(() => {
    if (currentStatus !== 'IN_PROGRESS') return;

    const interval = setInterval(() => {
      const now = Date.now();
      const baseline = clockBaselineRef.current;
      const elapsed = Math.max(0, now - baseline.turnStartedAt);

      if (baseline.activeColor === 'w') {
        const remaining = Math.max(0, baseline.whiteBaseMs - elapsed);
        setWhiteDisplayTimeMs(remaining);
        if (isBotGame && remaining <= 0) {
          onBotTimeoutRef.current('BLACK_WIN', 'Hết thời gian! Bên Trắng đã thua do hết giờ.');
        }
      } else {
        const remaining = Math.max(0, baseline.blackBaseMs - elapsed);
        setBlackDisplayTimeMs(remaining);
        if (isBotGame && remaining <= 0) {
          onBotTimeoutRef.current('WHITE_WIN', 'Hết thời gian! Bên Đen đã thua do hết giờ.');
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, [currentStatus, isBotGame]);

  return {
    whiteDisplayTimeMs,
    blackDisplayTimeMs,
  };
}
