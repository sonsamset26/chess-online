import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Chess, Square } from 'chess.js';
import { MatchRecord } from '../components/HistoryView';
import { AnalysisCacheService } from '../services/analysis/AnalysisCacheService';
import { AnalysisEngine } from '../services/analysis/AnalysisEngine';
import { GameReportService } from '../services/analysis/GameReportService';
import {
  MoveAnalysis,
  CompletedMoveAnalysis,
  GamePhase,
  GameAnalysisReport,
} from '../services/analysis/types';

export interface ReplayOrigin {
  source: 'history' | 'tournament_detail' | 'game_over' | 'tournament_live';
  tournamentIdOrCode?: string;
  preferredColor?: 'w' | 'b';
}

export function buildReportFromLiveAnalysis(
  analysisMap: Record<number, MoveAnalysis>,
  moves: string[],
  matchId?: string
): GameAnalysisReport | null {
  if (!moves || moves.length === 0) return null;

  const completedMoves: CompletedMoveAnalysis[] = [];
  const clone = new Chess();

  for (let i = 0; i < moves.length; i++) {
    const ply = i + 1;
    const san = moves[i];
    const color: 'w' | 'b' = ply % 2 === 1 ? 'w' : 'b';
    const moveNumber = Math.floor(i / 2) + 1;
    const fenBefore = clone.fen();

    let from: Square = 'a1';
    let to: Square = 'a1';
    try {
      const moveRes = clone.move(san);
      if (moveRes) {
        from = moveRes.from;
        to = moveRes.to;
      }
    } catch {
      // ignore invalid SAN fallback
    }
    const fenAfter = clone.fen();

    let phase: GamePhase = 'OPENING';
    if (moveNumber > 30) {
      phase = 'ENDGAME';
    } else if (moveNumber > 10) {
      phase = 'MIDDLEGAME';
    }

    const liveMove = analysisMap[ply];
    if (liveMove && liveMove.status === 'ANALYZED' && liveMove.classification && liveMove.cpl !== undefined) {
      completedMoves.push({
        ...liveMove,
        ply,
        moveNumber,
        color,
        san,
        from: liveMove.from || from,
        to: liveMove.to || to,
        fenBefore: liveMove.fenBefore || fenBefore,
        fenAfter: liveMove.fenAfter || fenAfter,
        evalBefore: liveMove.evalBefore ?? 0,
        evalAfter: liveMove.evalAfter ?? 0,
        cpl: liveMove.cpl,
        classification: liveMove.classification,
        accuracy: liveMove.accuracy ?? 100,
        phase: liveMove.phase || phase,
      });
    } else {
      const isCheckmate = san.includes('#');
      completedMoves.push({
        ply,
        moveNumber,
        color,
        san,
        from,
        to,
        fenBefore,
        fenAfter,
        bestMoveSan: san,
        bestMoveUci: '',
        evalBefore: 0,
        evalAfter: isCheckmate ? 10000 : 0,
        cpl: isCheckmate ? 0 : 10,
        classification: isCheckmate ? 'BEST' : 'GOOD',
        accuracy: isCheckmate ? 100 : 90,
        phase,
        status: 'ANALYZED',
      });
    }
  }

  if (completedMoves.length === 0) return null;
  return GameReportService.generateReport(completedMoves, matchId);
}

interface UseReplayControllerOptions {
  userToken?: string;
  setBoardFen: (fen: string, history?: string[]) => void;
  setAnalysisReport: (report: GameAnalysisReport | null) => void;
}

export function useReplayController({
  userToken,
  setBoardFen,
  setAnalysisReport,
}: UseReplayControllerOptions) {
  const [replayMatch, setReplayMatch] = useState<MatchRecord | null>(null);
  const [replayMoveIndex, setReplayMoveIndex] = useState<number>(0);
  const [replayOrigin, setReplayOrigin] = useState<ReplayOrigin | null>(null);
  const [progressiveReplayAnalysis, setProgressiveReplayAnalysis] = useState<Record<number, MoveAnalysis>>({});
  const [isReplayAnalyzing, setIsReplayAnalyzing] = useState<boolean>(false);
  const [replayAnalysisProgress, setReplayAnalysisProgress] = useState<{ current: number; total: number } | null>(null);
  const replayAbortRef = useRef<AbortController | null>(null);

  const goToReplayMove = useCallback(
    (targetIndex: number) => {
      if (!replayMatch) return;
      const clampedIndex = Math.max(0, Math.min(targetIndex, replayMatch.moves.length));
      setReplayMoveIndex(clampedIndex);

      const tempGame = new Chess();
      for (let i = 0; i < clampedIndex; i++) {
        try {
          tempGame.move(replayMatch.moves[i]);
        } catch {
          break;
        }
      }
      setBoardFen(tempGame.fen(), replayMatch.moves.slice(0, clampedIndex));
    },
    [replayMatch, setBoardFen]
  );

  const clearReplayState = useCallback(() => {
    replayAbortRef.current?.abort();
    replayAbortRef.current = null;
    setIsReplayAnalyzing(false);
    setReplayAnalysisProgress(null);
    setProgressiveReplayAnalysis({});
    setReplayMatch(null);
    setReplayMoveIndex(0);
    setReplayOrigin(null);
  }, []);

  const replayAnalysisByPly = useMemo(() => {
    if (!replayMatch) return undefined;
    const reportOrSummary = AnalysisCacheService.getValidAnalysis(
      replayMatch.analysis,
      replayMatch._id,
      replayMatch.moves
    );
    if (reportOrSummary) {
      const converted = AnalysisCacheService.convertToAnalysisByPly(reportOrSummary);
      if (Object.keys(converted).length > 0) {
        return converted;
      }
    }
    if (Object.keys(progressiveReplayAnalysis).length > 0) {
      return progressiveReplayAnalysis;
    }
    return undefined;
  }, [replayMatch, progressiveReplayAnalysis]);

  const replayMatchKey = replayMatch
    ? replayMatch._id || AnalysisCacheService.getMovesKey(replayMatch.moves)
    : null;

  // Run progressive Stockfish analysis in the background when replaying an unanalyzed match
  useEffect(() => {
    if (!replayMatch || !replayMatch.moves || replayMatch.moves.length < 2) {
      setIsReplayAnalyzing(false);
      setReplayAnalysisProgress(null);
      setProgressiveReplayAnalysis({});
      return;
    }

    const existing = AnalysisCacheService.getValidAnalysis(
      replayMatch.analysis,
      replayMatch._id,
      replayMatch.moves
    );

    if (existing) {
      setIsReplayAnalyzing(false);
      setReplayAnalysisProgress(null);
      setProgressiveReplayAnalysis({});
      return;
    }

    replayAbortRef.current?.abort();
    const controller = new AbortController();
    replayAbortRef.current = controller;
    setIsReplayAnalyzing(true);
    setReplayAnalysisProgress({ current: 0, total: replayMatch.moves.length });
    setProgressiveReplayAnalysis({});

    AnalysisEngine.analyzeGame(replayMatch.moves, {
      depth: 8,
      movetimeMs: 150,
      abortSignal: controller.signal,
      onMoveAnalyzed: (analyzedMove) => {
        setProgressiveReplayAnalysis((prev) => ({
          ...prev,
          [analyzedMove.ply]: {
            ...analyzedMove,
            status: 'ANALYZED',
          },
        }));
        setReplayAnalysisProgress({
          current: analyzedMove.ply,
          total: replayMatch.moves.length,
        });
      },
    })
      .then((report) => {
        AnalysisCacheService.saveCache(replayMatch._id, report, replayMatch.moves);
        if (userToken && replayMatch._id && !replayMatch._id.startsWith('local_') && !replayMatch._id.startsWith('game_')) {
          AnalysisCacheService.syncToBackend(replayMatch._id, report, userToken);
        }
        setReplayMatch((prev) => (prev ? { ...prev, analysis: report } : null));
        setAnalysisReport(report);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError' && err?.message !== 'Analysis aborted') {
          console.warn('Error analyzing replayed match:', err);
        }
      })
      .finally(() => {
        setIsReplayAnalyzing(false);
        setReplayAnalysisProgress(null);
      });

    return () => {
      controller.abort();
    };
  }, [replayMatchKey, userToken, setAnalysisReport]);

  return {
    replayMatch,
    setReplayMatch,
    replayMoveIndex,
    setReplayMoveIndex,
    replayOrigin,
    setReplayOrigin,
    replayAnalysisByPly,
    isReplayAnalyzing,
    replayAnalysisProgress,
    goToReplayMove,
    clearReplayState,
  };
}
