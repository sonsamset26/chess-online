'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Sidebar, ActiveTab } from '../components/Sidebar';
import { MobileTopBar } from '../components/MobileTopBar';
import { GameModeSelection } from '../components/PlayMenu';
import { AuthModal } from '../components/AuthModal';
import { MatchmakingModal } from '../components/MatchmakingModal';
import { FriendRoomModal } from '../components/FriendRoomModal';
import { GameOverModal } from '../components/GameOverModal';
import { LeaveRoomModal } from '../components/LeaveRoomModal';
import { ResignModal } from '../components/ResignModal';
import { LogoutModal } from '../components/LogoutModal';
import { MoveHistoryModal } from '../components/MoveHistoryModal';
import { TournamentModal, TournamentData } from '../components/TournamentModal';
import { TournamentDetailModal } from '../components/TournamentDetailModal';
import { GameReportView } from '../components/GameReportView';
import { PromotionPiece } from '../components/PromotionModal';
import { MatchRecord } from '../components/HistoryView';

import { PlayTab } from '../components/tabs/PlayTab';
import { LearnTab } from '../components/tabs/LearnTab';
import { LeaderboardTab } from '../components/tabs/LeaderboardTab';
import { PuzzleTab } from '../components/tabs/PuzzleTab';
import { HistoryTab } from '../components/tabs/HistoryTab';
import { PlayerProfileTab } from '../components/PlayerProfileTab';

import { useAuthSession, clearSessionLocalStorage } from '../hooks/useAuthSession';
import { useTheme } from '../hooks/useTheme';
import { useChessClock } from '../hooks/useChessClock';
import {
  useReplayController,
  buildReportFromLiveAnalysis,
  ReplayOrigin,
} from '../hooks/useReplayController';
import { useModalState } from '../hooks/useModalState';
import { useGameOverFlow } from '../hooks/useGameOverFlow';
import { useChessEngine } from '../hooks/useChessEngine';
import { useSocket } from '../hooks/useSocket';
import { useLiveAnalysis } from '../hooks/useLiveAnalysis';

import { sounds } from '../utils/soundEffects';
import { getApiUrl } from '../utils/apiUrl';
import { AnalysisCacheService } from '../services/analysis/AnalysisCacheService';
import { Chess, Square } from 'chess.js';
import { AlertTriangle, X } from 'lucide-react';
import { calculateMaterialDetails } from '../utils/chessMaterial';

function isTournamentRoomId(roomId?: string): boolean {
  return Boolean(roomId?.startsWith('tournament_') || roomId?.startsWith('room_armageddon_'));
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [activeMode, setActiveModeState] = useState<GameModeSelection | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const setActiveMode = useCallback((mode: GameModeSelection | null) => {
    setActiveModeState(mode);
    if (typeof window !== 'undefined') {
      if (mode) {
        localStorage.setItem('chess_active_mode', mode);
      } else {
        localStorage.removeItem('chess_active_mode');
      }
    }
  }, []);

  // Auth session (hydration + silent refresh on 401)
  const { user, setUser, updateUserElo } = useAuthSession();
  const { theme, toggleTheme } = useTheme();

  // Centralized modal states
  const {
    isAuthOpen,
    isLeaveModalOpen,
    isResignModalOpen,
    isFriendModalOpen,
    isTournamentModalOpen,
    isLogoutModalOpen,
    isGameOverModalOpen,
    isMoveHistoryModalOpen,
    setIsAuthOpen,
    setIsLeaveModalOpen,
    setIsResignModalOpen,
    setIsFriendModalOpen,
    setIsTournamentModalOpen,
    setIsLogoutModalOpen,
    setIsGameOverModalOpen,
    setIsMoveHistoryModalOpen,
  } = useModalState();

  // Game-over flow & Stockfish post-game analysis
  const {
    tournamentChampionId,
    setTournamentChampionId,
    analysisReport,
    setAnalysisReport,
    isReviewAnalyzing,
    analysisProgress,
    analysisStatusText,
    customGameOverMsg,
    setCustomGameOverMsg,
    currentEndReason,
    setCurrentEndReason,
    localGameOverStatus,
    setLocalGameOverStatus,
    currentMatchEloResult,
    setCurrentMatchEloResult,
    analysisOriginTournamentId,
    setAnalysisOriginTournamentId,
    handleStartAnalysis,
    handleAbortAnalysis,
    triggerAutoAnalysis,
    resetGameOverState,
  } = useGameOverFlow(() => setIsGameOverModalOpen(false));

  // Tournament & History sub-state
  const [tournamentData, setTournamentData] = useState<TournamentData | null>(null);
  const [selectedTournamentDetailId, setSelectedTournamentDetailId] = useState<string | null>(null);
  const [historySubTab, setHistorySubTab] = useState<'matches' | 'tournaments'>('matches');
  const [reconnectCountdown, setReconnectCountdown] = useState<number>(45);
  const [noticeToast, setNoticeToast] = useState<string | null>(null);
  const processedGameOverRef = useRef<string | null>(null);
  const prevStatusRef = useRef<string>('IN_PROGRESS');

  // Sound preference
  const [isMuted, setIsMuted] = useState(false);
  useEffect(() => {
    setIsMuted(sounds.getMuted());
  }, []);

  const toggleMute = () => {
    const next = !isMuted;
    sounds.setMuted(next);
    setIsMuted(next);
  };

  // Leaderboard data from MongoDB
  const [realLeaderboard, setRealLeaderboard] = useState<any[]>([]);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);

  useEffect(() => {
    if (activeTab !== 'leaderboard') return;
    setIsLeaderboardLoading(true);
    fetch(`${getApiUrl()}/api/v1/users/leaderboard?limit=20`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.data) && data.data.length > 0) {
          setRealLeaderboard(data.data);
        }
      })
      .catch((err) => console.error('Error loading leaderboard:', err))
      .finally(() => setIsLeaderboardLoading(false));
  }, [activeTab]);

  // Realtime Socket.IO hook
  const {
    socket,
    isConnected,
    isSearchingQueue,
    isReconnectingMatch,
    createdRoomCode,
    friendRoomError,
    queueError,
    activeMatch,
    latestMove,
    currentClock,
    resignationEvent,
    disconnectedOpponent,
    forceLogoutMessage,
    clearForceLogoutMessage,
    clearQueueError,
    registerUser,
    unregisterUser,
    joinQueue,
    leaveQueue,
    createFriendRoom,
    joinFriendRoom,
    cancelFriendRoom,
    reconnectMatch,
    resignMatch,
    sendMove,
    syncedAnalysis,
    clearActiveMatch,
  } = useSocket();

  // Chess board & offline Negamax engine hook
  const {
    game,
    fen,
    playerColor,
    difficulty,
    isAiThinking,
    gameStatus: engineStatus,
    moveHistory,
    setDifficulty,
    setPlayerColor,
    setBoardFen,
    makePlayerMove,
    resetGame,
    togglePlayerColor,
  } = useChessEngine();

  // Replay & progressive Stockfish analysis controller
  const {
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
  } = useReplayController({
    userToken: user?.token,
    setBoardFen,
    setAnalysisReport,
  });

  const materialDetails = useMemo(() => calculateMaterialDetails(fen || game.fen()), [fen, game]);
  const currentStatus = !activeMode ? 'IDLE' : (localGameOverStatus || engineStatus);
  const isBotGame = activeMode === 'bots';
  const currentTurn = (fen ? fen.split(' ')[1] : 'w') as 'w' | 'b';

  // Realtime chess clock (server-synced for PvP, local countdown for PvAI)
  const handleBotTimeout = useCallback(
    (winnerStatus: 'WHITE_WIN' | 'BLACK_WIN', message: string) => {
      setLocalGameOverStatus(winnerStatus);
      setCurrentEndReason('TIMEOUT');
      setCustomGameOverMsg(message);
      setIsGameOverModalOpen(true);
    },
    [setLocalGameOverStatus, setCurrentEndReason, setCustomGameOverMsg, setIsGameOverModalOpen]
  );

  const { whiteDisplayTimeMs, blackDisplayTimeMs } = useChessClock({
    currentClock,
    isBotGame,
    currentStatus,
    currentTurn,
    fen,
    moveCount: moveHistory.length,
    isPlayTab: activeTab === 'play',
    onBotTimeout: handleBotTimeout,
  });

  // Unified replay launcher used by History, Tournament Detail, and Game Over review
  const openReplayRecord = useCallback(
    (matchRecord: MatchRecord, origin: ReplayOrigin, customMessage: string) => {
      const cachedAnalysis = AnalysisCacheService.getValidAnalysis(
        matchRecord.analysis,
        matchRecord._id,
        matchRecord.moves
      );
      const matchToReplay = cachedAnalysis
        ? { ...matchRecord, analysis: cachedAnalysis as any }
        : matchRecord;

      setReplayOrigin(origin);
      setReplayMatch(matchToReplay);
      setActiveTab('play');
      setActiveMode(null);
      clearActiveMatch();
      setReplayMoveIndex(matchRecord.moves?.length || 0);
      setBoardFen(matchRecord.finalFen, matchRecord.moves);
      setLocalGameOverStatus(
        matchRecord.winnerColor === 'w'
          ? 'WHITE_WIN'
          : matchRecord.winnerColor === 'b'
          ? 'BLACK_WIN'
          : 'DRAW'
      );
      setCurrentEndReason(matchRecord.endReason);
      setCustomGameOverMsg(customMessage);
      setIsGameOverModalOpen(false);
    },
    [
      setReplayOrigin,
      setReplayMatch,
      setActiveMode,
      clearActiveMatch,
      setReplayMoveIndex,
      setBoardFen,
      setLocalGameOverStatus,
      setCurrentEndReason,
      setCustomGameOverMsg,
      setIsGameOverModalOpen,
    ]
  );

  const handleExitReplay = useCallback(() => {
    const origin = replayOrigin;
    clearReplayState();
    resetGameOverState();
    setIsGameOverModalOpen(false);

    if (origin?.source === 'tournament_detail' && origin.tournamentIdOrCode) {
      setSelectedTournamentDetailId(origin.tournamentIdOrCode);
      setHistorySubTab('tournaments');
      setActiveTab('history');
    } else if (origin?.source === 'tournament_live') {
      setActiveTab('play');
      setActiveMode('tournament');
      setIsTournamentModalOpen(true);
      clearActiveMatch();
    } else if (origin?.source === 'game_over') {
      setActiveTab('play');
      setActiveMode(null);
      clearActiveMatch();
    } else {
      setActiveTab('history');
      setHistorySubTab('matches');
    }
  }, [
    replayOrigin,
    clearReplayState,
    resetGameOverState,
    setIsGameOverModalOpen,
    setActiveMode,
    setIsTournamentModalOpen,
    clearActiveMatch,
  ]);

  // Live move analysis (enabled during offline Bot games only)
  const isLiveAnalysisEnabled = activeTab === 'play' && replayMatch === null && activeMode === 'bots';
  const handleMoveAnalyzed = useCallback(() => {}, []);

  const {
    analysisByPly,
    selectedPly,
    setSelectedPly,
    enqueueMove,
    resetAnalysis,
    syncRemoteAnalysis,
    syncAllRemoteAnalyses,
  } = useLiveAnalysis({
    enabled: isLiveAnalysisEnabled,
    onMoveAnalyzed: handleMoveAnalyzed,
  });

  // Keep latest analysisByPly in a ref so completing a ply does not trigger an O(N) Chess replay loop
  const analysisByPlyRef = useRef(analysisByPly);
  analysisByPlyRef.current = analysisByPly;
  const processedPlyRef = useRef<number>(0);

  useEffect(() => {
    if (!isLiveAnalysisEnabled) {
      processedPlyRef.current = 0;
      return;
    }

    const currentPlies = moveHistory.length;
    if (currentPlies === 0 || currentPlies < processedPlyRef.current) {
      processedPlyRef.current = currentPlies;
      resetAnalysis();
      return;
    }

    const clone = new Chess();
    for (let ply = 1; ply <= currentPlies; ply++) {
      const san = moveHistory[ply - 1];
      const moveColor: 'w' | 'b' = ply % 2 === 1 ? 'w' : 'b';
      const fenBefore = clone.fen();
      try {
        clone.move(san);
      } catch {
        break;
      }
      const fenAfter = clone.fen();

      const existing = analysisByPlyRef.current[ply];
      if (!existing || existing.status === 'FAILED') {
        enqueueMove({ ply, fenBefore, fenAfter, moveSan: san, playerColor: moveColor });
      }
    }

    processedPlyRef.current = currentPlies;
  }, [moveHistory, isLiveAnalysisEnabled, enqueueMove, resetAnalysis]);

  // Sync peer move analysis in custom rooms
  useEffect(() => {
    if (syncedAnalysis && activeMatch && syncedAnalysis.roomId === activeMatch.roomId) {
      syncRemoteAnalysis(syncedAnalysis.ply, syncedAnalysis.analysis);
    }
  }, [syncedAnalysis, activeMatch, syncRemoteAnalysis]);

  useEffect(() => {
    if (activeMatch?.liveAnalyses && Object.keys(activeMatch.liveAnalyses).length > 0) {
      syncAllRemoteAnalyses(activeMatch.liveAnalyses);
    }
  }, [activeMatch, syncAllRemoteAnalyses]);

  // Register / unregister socket user identity
  useEffect(() => {
    if (isConnected && user && user.token) {
      registerUser(user.token, user.id || user.username);
    }
  }, [isConnected, user, registerUser]);

  useEffect(() => {
    if (!user) {
      unregisterUser();
    }
  }, [user, unregisterUser]);

  // Auto-reconnect unfinished online match after page reload
  const isInitialReconnectAttempted = useRef(false);
  useEffect(() => {
    if (isConnected && !activeMatch && !isInitialReconnectAttempted.current) {
      try {
        const savedMatch = localStorage.getItem('chess_active_online_match');
        if (savedMatch) {
          const { roomId, userId } = JSON.parse(savedMatch);
          if (roomId) {
            isInitialReconnectAttempted.current = true;
            const token = user?.token || localStorage.getItem('chess_token');
            reconnectMatch(roomId, token || undefined, userId);
          }
        }
      } catch (err) {
        console.error('Error recovering active match:', err);
      }
    }
  }, [isConnected, user, activeMatch, reconnectMatch]);

  // Restore activeMode (or handle ?room=XXXXXX invite link) on client mount
  const isStateRestoredOnMountRef = useRef(false);
  const pendingInviteRoomCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (isStateRestoredOnMountRef.current) return;
    isStateRestoredOnMountRef.current = true;

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const roomParam = urlParams.get('room')?.trim();
      if (roomParam && /^\d{6}$/.test(roomParam)) {
        pendingInviteRoomCodeRef.current = roomParam;
        setIsFriendModalOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
        return;
      }

      const savedMode = localStorage.getItem('chess_active_mode');
      const savedMatch = localStorage.getItem('chess_active_online_match');
      const savedTournamentId = localStorage.getItem('chess_active_tournament_id');

      if (savedMatch) {
        try {
          const parsed = JSON.parse(savedMatch);
          const isTourney = Boolean(
            parsed.isTournament ||
            isTournamentRoomId(parsed.roomId) ||
            savedTournamentId ||
            savedMode === 'tournament'
          );
          setActiveModeState(isTourney ? 'tournament' : savedMode === 'friend' ? 'friend' : 'online');
        } catch {
          setActiveModeState(savedTournamentId ? 'tournament' : 'online');
        }
      } else if (savedTournamentId) {
        setActiveModeState('tournament');
        setIsTournamentModalOpen(true);
      } else if (savedMode === 'bots' || savedMode === 'online' || savedMode === 'friend' || savedMode === 'tournament') {
        setActiveModeState(savedMode);
      }
    } catch (err) {
      console.error('Error restoring saved mode:', err);
    }
  }, [setIsFriendModalOpen, setIsTournamentModalOpen]);

  // Auto-join friend room if opened via shared ?room=XXXXXX invite link
  useEffect(() => {
    if (isConnected && pendingInviteRoomCodeRef.current) {
      const code = pendingInviteRoomCodeRef.current;
      pendingInviteRoomCodeRef.current = null;
      joinFriendRoom(code, {
        userId: user ? (user.id || user.username) : `guest_join_${Math.floor(Math.random() * 1000)}`,
        username: user ? user.username : 'Khách',
        eloRating: user ? user.eloRating : 1200,
      });
    }
  }, [isConnected, user, joinFriendRoom]);

  // Surface socket queue errors in non-blocking toast banner
  useEffect(() => {
    if (!queueError) return;
    setNoticeToast(queueError);
    clearQueueError();
  }, [queueError, clearQueueError]);

  useEffect(() => {
    if (!noticeToast) return;
    const timer = setTimeout(() => setNoticeToast(null), 5000);
    return () => clearTimeout(timer);
  }, [noticeToast]);

  // Socket tournament listeners
  useEffect(() => {
    if (!socket) return;

    const handleTournamentUpdated = (data: { tournament: TournamentData }) => {
      setTournamentData(data.tournament);
    };
    const handleTournamentCancelled = (data: { tournamentId: string; message: string }) => {
      setNoticeToast(data.message || 'Giải đấu đã bị hủy bởi chủ phòng.');
      setTournamentData(null);
      setIsTournamentModalOpen(false);
    };
    const handleTournamentFinished = (data: { tournament: TournamentData; championId: string }) => {
      setTournamentData(data.tournament);
      setTournamentChampionId(data.championId);
      if (activeMode !== 'tournament') return;
      setIsGameOverModalOpen(false);
      setIsTournamentModalOpen(true);
    };

    socket.on('tournament_updated', handleTournamentUpdated);
    socket.on('tournament_cancelled', handleTournamentCancelled);
    socket.on('tournament_finished', handleTournamentFinished);

    return () => {
      socket.off('tournament_updated', handleTournamentUpdated);
      socket.off('tournament_cancelled', handleTournamentCancelled);
      socket.off('tournament_finished', handleTournamentFinished);
    };
  }, [socket, activeMode, setIsTournamentModalOpen, setIsGameOverModalOpen, setTournamentChampionId]);

  // Enter matched online room
  const currentActiveRoomIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeMatch) {
      currentActiveRoomIdRef.current = null;
      return;
    }
    if (currentActiveRoomIdRef.current === activeMatch.roomId) return;
    currentActiveRoomIdRef.current = activeMatch.roomId;

    setReplayMatch(null);
    setReplayOrigin(null);
    setIsFriendModalOpen(false);
    setIsTournamentModalOpen(false);

    const isTourneyMatch = Boolean(
      activeMatch.isTournament ||
      isTournamentRoomId(activeMatch.roomId) ||
      activeMode === 'tournament' ||
      tournamentData ||
      (typeof window !== 'undefined' && localStorage.getItem('chess_active_tournament_id'))
    );
    setActiveMode(isTourneyMatch ? 'tournament' : activeMatch.isRated === false ? 'friend' : 'online');

    processedGameOverRef.current = null;
    resetGameOverState();

    const initialHistory =
      activeMatch.history && activeMatch.history.length > 0
        ? activeMatch.history
        : latestMove?.history && latestMove.history.length > 0
        ? latestMove.history
        : moveHistory.length > 0
        ? moveHistory
        : [];

    if (initialHistory.length === 0) {
      resetAnalysis();
      processedPlyRef.current = 0;
    }

    const myColor = activeMatch.yourColor || 'w';
    setPlayerColor(myColor);
    const initialFen =
      latestMove && latestMove.history?.length === initialHistory.length
        ? latestMove.fen
        : activeMatch.fen;
    setBoardFen(initialFen, initialHistory);
    sounds.playGameStart();

    try {
      const myUserId = myColor === 'w' ? activeMatch.whitePlayer.userId : activeMatch.blackPlayer.userId;
      localStorage.setItem(
        'chess_active_online_match',
        JSON.stringify({ roomId: activeMatch.roomId, userId: myUserId, isTournament: isTourneyMatch })
      );
    } catch (err) {
      console.error('Error saving active online match:', err);
    }
  }, [
    activeMatch,
    activeMode,
    tournamentData,
    latestMove,
    moveHistory,
    setActiveMode,
    setReplayMatch,
    setReplayOrigin,
    setIsFriendModalOpen,
    setIsTournamentModalOpen,
    resetGameOverState,
    setPlayerColor,
    setBoardFen,
    resetAnalysis,
  ]);

  // Handle resignation / timeout / abandon game-over events
  useEffect(() => {
    if (replayMatch || !resignationEvent) return;
    const eventKey = `${resignationEvent.roomId}_${resignationEvent.reason}_${resignationEvent.winnerColor}`;
    if (processedGameOverRef.current === eventKey) return;
    processedGameOverRef.current = eventKey;

    localStorage.removeItem('chess_active_online_match');
    setIsResignModalOpen(false);
    setIsLeaveModalOpen(false);
    setIsLogoutModalOpen(false);
    setIsGameOverModalOpen(true);

    const isDrawResult =
      resignationEvent.winnerColor === 'draw' || resignationEvent.reason === 'DRAW';

    if (isDrawResult) {
      setLocalGameOverStatus('DRAW');
      setCurrentEndReason('DRAW');
      setCustomGameOverMsg(
        resignationEvent.message ||
          'Hết thời gian nhưng đối phương không đủ quân để chiếu hết (luật FIDE 6.9). Ván cờ hòa.'
      );
    } else {
      const isMeWin = resignationEvent.winnerColor === playerColor;
      setLocalGameOverStatus(resignationEvent.winnerColor === 'w' ? 'WHITE_WIN' : 'BLACK_WIN');

      if (resignationEvent.reason === 'TIMEOUT') {
        setCurrentEndReason('TIMEOUT');
        setCustomGameOverMsg(
          isMeWin
            ? (resignationEvent.message || 'Đối thủ đã hết thời gian thi đấu. Bạn thắng!')
            : 'Bạn đã hết thời gian thi đấu. Bạn thua!'
        );
      } else {
        setCurrentEndReason(resignationEvent.reason === 'DISCONNECT' ? 'ABANDONED' : 'RESIGNED');
        setCustomGameOverMsg(
          isMeWin
            ? (resignationEvent.message || 'Đối thủ đã rời trận hoặc đầu hàng. Bạn thắng!')
            : resignationEvent.reason === 'DISCONNECT'
            ? 'Bạn đã ngắt kết nối quá lâu và bị xử thua.'
            : 'Bạn đã đầu hàng.'
        );
      }
    }

    if (resignationEvent.eloResult) {
      const myElo = playerColor === 'w' ? resignationEvent.eloResult.white : resignationEvent.eloResult.black;
      setCurrentMatchEloResult(myElo);
      updateUserElo(myElo.newElo);
    }

    if (moveHistory.length >= 2) {
      triggerAutoAnalysis(resignationEvent.matchId || resignationEvent.roomId, moveHistory, user?.token);
    }
  }, [
    replayMatch,
    resignationEvent,
    playerColor,
    moveHistory,
    user?.token,
    updateUserElo,
    triggerAutoAnalysis,
    setIsResignModalOpen,
    setIsLeaveModalOpen,
    setIsLogoutModalOpen,
    setIsGameOverModalOpen,
    setCurrentEndReason,
    setLocalGameOverStatus,
    setCustomGameOverMsg,
    setCurrentMatchEloResult,
  ]);

  // 45-second opponent disconnect countdown
  useEffect(() => {
    if (!disconnectedOpponent) {
      setReconnectCountdown(45);
      return;
    }
    setReconnectCountdown(disconnectedOpponent.gracePeriodSeconds || 45);
    const timer = setInterval(() => {
      setReconnectCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [disconnectedOpponent]);

  // Game-end sound & offline bot report caching
  useEffect(() => {
    if (replayMatch) return;
    if (prevStatusRef.current === 'IN_PROGRESS' && currentStatus !== 'IN_PROGRESS' && currentStatus !== 'IDLE') {
      if (currentStatus === 'DRAW') {
        sounds.playGameEndDraw();
      } else {
        const isMeWin =
          (currentStatus === 'WHITE_WIN' && playerColor === 'w') ||
          (currentStatus === 'BLACK_WIN' && playerColor === 'b');
        if (isMeWin) sounds.playGameEndWin();
        else sounds.playGameEndLose();
      }

      if (activeMode === 'bots' && moveHistory.length >= 2) {
        const botReport = buildReportFromLiveAnalysis(analysisByPlyRef.current, moveHistory);
        if (botReport) {
          AnalysisCacheService.saveCache(null, botReport, moveHistory);
        } else {
          triggerAutoAnalysis('local_bot_' + Date.now(), moveHistory);
        }
      }
    }
    prevStatusRef.current = currentStatus;
  }, [currentStatus, playerColor, replayMatch, activeMode, moveHistory, triggerAutoAnalysis]);

  // Sync incoming online move & handle checkmate/draw end states
  useEffect(() => {
    if (replayMatch || !latestMove) return;
    if (!(activeMode === 'online' || activeMode === 'tournament' || activeMode === 'friend' || Boolean(activeMatch))) {
      return;
    }

    if (latestMove.fen !== fen || latestMove.history?.length !== moveHistory.length) {
      setBoardFen(latestMove.fen, latestMove.history);
    }

    if (!latestMove.isGameOver) return;
    const moveEndKey = `${activeMatch?.roomId || 'game'}_${latestMove.fen}_${latestMove.winnerColor || 'draw'}`;
    if (processedGameOverRef.current === moveEndKey) return;
    processedGameOverRef.current = moveEndKey;

    localStorage.removeItem('chess_active_online_match');
    setIsResignModalOpen(false);
    setIsLeaveModalOpen(false);
    setIsLogoutModalOpen(false);
    setIsGameOverModalOpen(true);

    if (latestMove.isCheckmate) {
      setCurrentEndReason('CHECKMATE');
      setLocalGameOverStatus(latestMove.winnerColor === 'w' ? 'WHITE_WIN' : 'BLACK_WIN');
      setCustomGameOverMsg(
        latestMove.winnerColor === playerColor
          ? 'Bạn đã chiếu hết Vua của đối thủ. Bạn thắng!'
          : 'Bạn đã bị đối thủ chiếu hết. Bạn thua!'
      );
    } else if (latestMove.isDraw) {
      setCurrentEndReason('DRAW');
      if (latestMove.isArmageddonDraw || latestMove.armageddonWinnerColor === 'b') {
        setLocalGameOverStatus('BLACK_WIN');
        setCustomGameOverMsg(
          playerColor === 'b'
            ? 'Ván cờ kết thúc hòa. Bạn (quân Đen) giành chiến thắng theo luật Armageddon!'
            : 'Ván cờ kết thúc hòa. Đối thủ (quân Đen) giành chiến thắng theo luật Armageddon.'
        );
      } else {
        setLocalGameOverStatus('DRAW');
        setCustomGameOverMsg('Ván cờ kết thúc với kết quả hòa.');
      }
    }

    if (latestMove.eloResult) {
      const myElo = playerColor === 'w' ? latestMove.eloResult.white : latestMove.eloResult.black;
      setCurrentMatchEloResult(myElo);
      updateUserElo(myElo.newElo);
    }

    const fullHistory = latestMove.history || moveHistory;
    if (fullHistory && fullHistory.length >= 2) {
      triggerAutoAnalysis(
        latestMove.matchId || activeMatch?.matchId || activeMatch?.roomId || 'game_' + Date.now(),
        fullHistory,
        user?.token
      );
    }
  }, [
    replayMatch,
    latestMove,
    activeMode,
    activeMatch,
    playerColor,
    fen,
    moveHistory,
    user?.token,
    updateUserElo,
    triggerAutoAnalysis,
    setBoardFen,
    setIsResignModalOpen,
    setIsLeaveModalOpen,
    setIsLogoutModalOpen,
    setIsGameOverModalOpen,
    setCurrentEndReason,
    setLocalGameOverStatus,
    setCustomGameOverMsg,
    setCurrentMatchEloResult,
  ]);

  // Mode selection handlers
  const handleSelectMode = (mode: GameModeSelection) => {
    resetGameOverState();
    setIsGameOverModalOpen(false);

    if (mode === 'online') {
      if (!user) {
        setIsAuthOpen(true);
        return;
      }
      if (user.token) registerUser(user.token, user.id || user.username);
      joinQueue({
        userId: user.id || user.username,
        username: user.username,
        eloRating: user.eloRating || 1200,
      });
      return;
    }

    if (mode === 'friend') {
      setIsFriendModalOpen(true);
      return;
    }

    if (mode === 'tournament') {
      if (!user) {
        setIsAuthOpen(true);
        return;
      }
      if (tournamentData?.status === 'FINISHED') {
        setTournamentData(null);
        setTournamentChampionId(null);
      }
      setIsTournamentModalOpen(true);
      return;
    }

    clearActiveMatch();
    localStorage.removeItem('chess_active_online_match');
    setActiveMode(mode);
    resetGame({ autoTriggerAi: mode === 'bots' });
    sounds.playGameStart();
  };

  const handleCreateFriendRoom = () => {
    createFriendRoom({
      userId: user ? (user.id || user.username) : `guest_host_${Math.floor(Math.random() * 1000)}`,
      username: user ? user.username : 'Chủ phòng',
      eloRating: user ? user.eloRating : 1200,
    });
  };

  const handleJoinFriendRoom = (code: string) => {
    joinFriendRoom(code, {
      userId: user ? (user.id || user.username) : `guest_join_${Math.floor(Math.random() * 1000)}`,
      username: user ? user.username : 'Khách',
      eloRating: user ? user.eloRating : 1200,
    });
  };

  const handlePieceDrop = (from: Square, to: Square, promotion: PromotionPiece = 'q'): boolean => {
    if (activeMatch) {
      if (!isConnected) return false;
      if (game.turn() !== playerColor || game.isGameOver() || currentStatus !== 'IN_PROGRESS') {
        return false;
      }
      try {
        const testGame = new Chess(game.fen());
        const move = testGame.move({ from, to, promotion });
        if (move) {
          setBoardFen(testGame.fen(), [...moveHistory, move.san]);
          sendMove(activeMatch.roomId, from, to, promotion);
          return true;
        }
      } catch {
        return false;
      }
      return false;
    }

    if (activeMode === 'friend' && !activeMatch) return false;
    return makePlayerMove(from, to, promotion);
  };

  const leaveActiveSession = (includeAuth: boolean) => {
    if (activeMatch && currentStatus === 'IN_PROGRESS') resignMatch(activeMatch.roomId);
    if (isSearchingQueue) leaveQueue();
    if (createdRoomCode) cancelFriendRoom();
    clearSessionLocalStorage(includeAuth);
    if (includeAuth) setUser(null);
    setActiveMode(null);
    clearActiveMatch();
    resetGame();
    resetGameOverState();
    setIsGameOverModalOpen(false);
  };

  const handleConfirmLogout = async () => {
    leaveActiveSession(true);
    setIsLogoutModalOpen(false);
    try {
      await fetch(`${getApiUrl()}/api/v1/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
      });
    } catch (err) {
      console.warn('Best-effort logout cookie cleanup failed:', err);
    }
  };

  const handleConfirmLeaveRoom = () => {
    leaveActiveSession(false);
    setIsLeaveModalOpen(false);
  };

  const handleConfirmResign = () => {
    if (activeMatch && currentStatus === 'IN_PROGRESS') {
      resignMatch(activeMatch.roomId);
    }
    setIsResignModalOpen(false);
    if (activeMode === 'bots') {
      setLocalGameOverStatus(playerColor === 'w' ? 'BLACK_WIN' : 'WHITE_WIN');
      setCurrentEndReason('RESIGNED');
      setCustomGameOverMsg('Bạn đã chấp nhận đầu hàng trước máy tính.');
      setIsGameOverModalOpen(true);
    }
  };

  const handlePlayAgain = () => {
    resetGameOverState();
    setIsGameOverModalOpen(false);
    processedGameOverRef.current = null;

    if (activeMode === 'bots') {
      resetAnalysis();
      resetGame({ autoTriggerAi: true });
    } else if (activeMode === 'friend' || (activeMatch && !activeMatch.isRated && !activeMatch.isTournament)) {
      clearActiveMatch();
      setActiveMode('friend');
      setIsFriendModalOpen(true);
      resetGame();
    } else if (activeMode === 'online') {
      clearActiveMatch();
      if (user) {
        if (user.token) registerUser(user.token, user.id || user.username);
        joinQueue({
          userId: user.id || user.username,
          username: user.username,
          eloRating: user.eloRating || 1200,
        });
      }
    }
  };

  const handleToggleBotColor = () => {
    resetGameOverState();
    setIsGameOverModalOpen(false);
    processedGameOverRef.current = null;
    togglePlayerColor();
  };

  const handleBackToMenu = () => {
    resetGameOverState();
    setActiveMode(null);
    clearActiveMatch();
    resetGame();
    setIsGameOverModalOpen(false);
    processedGameOverRef.current = null;
    clearSessionLocalStorage(false);
    if (tournamentData?.status === 'FINISHED') {
      setTournamentData(null);
      setTournamentChampionId(null);
      localStorage.removeItem('chess_active_tournament_id');
    }
  };

  const opponentInfo = activeMatch
    ? playerColor === 'w'
      ? activeMatch.blackPlayer
      : activeMatch.whitePlayer
    : null;

  const myInfo = activeMatch
    ? playerColor === 'w'
      ? activeMatch.whitePlayer
      : activeMatch.blackPlayer
    : null;

  const isCurrentTournamentMatch = Boolean(
    activeMode === 'tournament' ||
    activeMatch?.isTournament ||
    isTournamentRoomId(activeMatch?.roomId) ||
    resignationEvent?.isTournament ||
    isTournamentRoomId(resignationEvent?.roomId) ||
    latestMove?.isTournament ||
    isTournamentRoomId(latestMove?.roomId) ||
    tournamentData ||
    (typeof window !== 'undefined' && localStorage.getItem('chess_active_tournament_id'))
  );

  const isTournamentChampion =
    (activeMode === 'tournament' || Boolean(activeMatch?.isTournament)) &&
    (tournamentChampionId !== null || tournamentData?.status === 'FINISHED') &&
    (tournamentChampionId === user?.id ||
      tournamentChampionId === user?.username ||
      tournamentData?.championId === user?.id ||
      tournamentData?.championId === user?.username ||
      (Boolean(user?.username) &&
        tournamentData?.players?.find((p) => p.userId === (tournamentChampionId || tournamentData?.championId))
          ?.username === user?.username));

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)] flex select-none">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab: ActiveTab) => {
          if (activeMatch && currentStatus === 'IN_PROGRESS') {
            setIsLeaveModalOpen(true);
            return;
          }
          setActiveTab(tab);
        }}
        user={user}
        onOpenAuthModal={() => setIsAuthOpen(true)}
        onLogout={() => setIsLogoutModalOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <main
        className={`flex-1 h-full flex flex-col p-1.5 sm:p-2 md:p-4 bg-[var(--bg-app)] ${
          replayMatch ? 'overflow-y-auto' : 'overflow-y-auto md:overflow-hidden'
        }`}
      >
        <MobileTopBar
          activeTab={activeTab}
          activeMode={activeMode}
          activeMatch={activeMatch}
          replayMatch={replayMatch}
          replayOrigin={replayOrigin}
          moveCount={moveHistory.length}
          isMuted={isMuted}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenSidebar={() => setIsMobileSidebarOpen(true)}
          onExitReplay={handleExitReplay}
          onToggleMute={toggleMute}
          onOpenMoveHistory={() => setIsMoveHistoryModalOpen(true)}
          onOpenResign={() => setIsResignModalOpen(true)}
          onOpenLeave={() => setIsLeaveModalOpen(true)}
        />

        {activeTab === 'play' && (
          <PlayTab
            activeMode={activeMode}
            activeMatch={activeMatch}
            isReconnectingMatch={isReconnectingMatch}
            replayMatch={replayMatch}
            replayMoveIndex={replayMoveIndex}
            replayOrigin={replayOrigin}
            disconnectedOpponent={disconnectedOpponent}
            reconnectCountdown={reconnectCountdown}
            opponentInfo={opponentInfo}
            myInfo={myInfo}
            user={user}
            game={game}
            fen={fen}
            playerColor={playerColor}
            materialDetails={materialDetails}
            currentStatus={currentStatus}
            currentTurn={currentTurn}
            whiteDisplayTimeMs={whiteDisplayTimeMs}
            blackDisplayTimeMs={blackDisplayTimeMs}
            difficulty={difficulty}
            isAiThinking={isAiThinking}
            isMuted={isMuted}
            moveHistory={moveHistory}
            analysisByPly={replayMatch || !isLiveAnalysisEnabled ? undefined : analysisByPly}
            selectedPly={replayMatch || !isLiveAnalysisEnabled ? null : selectedPly}
            isLiveAnalysisEnabled={isLiveAnalysisEnabled}
            isGameOverModalOpen={isGameOverModalOpen}
            onSelectMode={handleSelectMode}
            handlePieceDrop={handlePieceDrop}
            handleExitReplay={handleExitReplay}
            goToReplayMove={goToReplayMove}
            handlePlayAgain={handlePlayAgain}
            handleBackToMenu={handleBackToMenu}
            tournamentData={tournamentData}
            onExitTournament={handleBackToMenu}
            setDifficulty={setDifficulty}
            resetGame={resetGame}
            togglePlayerColor={handleToggleBotColor}
            toggleMute={toggleMute}
            setIsGameOverModalOpen={setIsGameOverModalOpen}
            setIsTournamentModalOpen={setIsTournamentModalOpen}
            setIsFriendModalOpen={setIsFriendModalOpen}
            setIsLeaveModalOpen={setIsLeaveModalOpen}
            setIsResignModalOpen={setIsResignModalOpen}
            setSelectedPly={setSelectedPly}
            replayAnalysisByPly={replayAnalysisByPly}
            isReplayAnalyzing={isReplayAnalyzing}
            replayAnalysisProgress={replayAnalysisProgress}
            analysisReport={
              replayMatch
                ? AnalysisCacheService.getCache(replayMatch._id, replayMatch.moves) || analysisReport
                : analysisReport
            }
            onOpenAnalysisReport={() => {
              if (!replayMatch) return;
              const cached = AnalysisCacheService.getCache(replayMatch._id, replayMatch.moves);
              if (cached) {
                setAnalysisReport(cached);
              } else {
                handleStartAnalysis(replayMatch.moves, replayMatch._id, user?.token);
              }
            }}
          />
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardTab user={user} realLeaderboard={realLeaderboard} isLoading={isLeaderboardLoading} />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            currentUser={user}
            initialSubTab={historySubTab}
            onSelectReplay={(matchRecord: MatchRecord) => {
              const isMyBlack =
                (user?.id && matchRecord.blackUserId === user.id) ||
                (user?.username && matchRecord.blackUsername === user.username);
              setHistorySubTab('matches');
              openReplayRecord(
                matchRecord,
                { source: 'history', preferredColor: isMyBlack ? 'b' : 'w' },
                `Đang xem lại ván cờ: ${matchRecord.whiteUsername} vs ${matchRecord.blackUsername} (${matchRecord.movesCount} nước)`
              );
            }}
            onOpenAnalysis={(matchRecord: MatchRecord) =>
              handleStartAnalysis(matchRecord.moves, matchRecord._id, user?.token)
            }
            onOpenTournamentDetail={(idOrCode: string) => setSelectedTournamentDetailId(idOrCode)}
            onOpenTournamentModal={() => setIsTournamentModalOpen(true)}
            onOpenAuthModal={() => setIsAuthOpen(true)}
          />
        )}

        {activeTab === 'puzzles' && <PuzzleTab />}
        {activeTab === 'learn' && <LearnTab />}
        {activeTab === 'profile' && (
          <PlayerProfileTab
            user={user}
            onOpenAuthModal={() => setIsAuthOpen(true)}
            onSelectTab={setActiveTab}
          />
        )}
      </main>

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccessLogin={(userData) => setUser(userData)}
      />

      <MatchmakingModal
        isOpen={isSearchingQueue}
        onCancel={leaveQueue}
        userElo={user?.eloRating || 1200}
        timeControlLabel="10+0 Rapid"
      />

      <FriendRoomModal
        isOpen={isFriendModalOpen}
        onClose={() => setIsFriendModalOpen(false)}
        createdRoomCode={createdRoomCode}
        friendRoomError={friendRoomError}
        onCreateRoom={handleCreateFriendRoom}
        onJoinRoom={handleJoinFriendRoom}
        onCancelRoom={cancelFriendRoom}
      />

      <TournamentModal
        isOpen={isTournamentModalOpen}
        onClose={() => {
          setIsTournamentModalOpen(false);
          if (tournamentData?.status === 'FINISHED') {
            setTournamentData(null);
            setTournamentChampionId(null);
            localStorage.removeItem('chess_active_tournament_id');
            setActiveMode(null);
          }
        }}
        currentUserId={user?.id || user?.username}
        currentUsername={user?.username}
        currentUserElo={user?.eloRating}
        socket={socket}
        tournamentData={tournamentData}
        onTournamentUpdated={(t) => setTournamentData(t)}
      />

      <TournamentDetailModal
        isOpen={Boolean(selectedTournamentDetailId)}
        onClose={() => setSelectedTournamentDetailId(null)}
        tournamentIdOrCode={selectedTournamentDetailId}
        currentUserId={user?.id}
        token={user?.token}
        onSelectReplayMatch={(matchRecord) => {
          const originId = selectedTournamentDetailId || undefined;
          setSelectedTournamentDetailId(null);
          const isMyBlack =
            (user?.id && matchRecord.blackUserId === user.id) ||
            (user?.username && matchRecord.blackUsername === user.username);
          openReplayRecord(
            matchRecord,
            { source: 'tournament_detail', tournamentIdOrCode: originId, preferredColor: isMyBlack ? 'b' : 'w' },
            `Đang xem lại ván cờ giải: ${matchRecord.whiteUsername} vs ${matchRecord.blackUsername}`
          );
        }}
        onAnalyzeMatch={(moves) => {
          setAnalysisOriginTournamentId(selectedTournamentDetailId);
          setSelectedTournamentDetailId(null);
          handleStartAnalysis(moves);
        }}
      />

      <MoveHistoryModal
        isOpen={isMoveHistoryModalOpen}
        onClose={() => setIsMoveHistoryModalOpen(false)}
        moveHistory={replayMatch ? replayMatch.moves : moveHistory}
        analysisByPly={replayMatch ? replayAnalysisByPly : isLiveAnalysisEnabled ? analysisByPly : undefined}
        selectedPly={replayMatch ? replayMoveIndex : selectedPly}
        onSelectPly={replayMatch ? (ply) => { if (ply !== null) goToReplayMove(ply); } : setSelectedPly}
        showLiveAnalysis={isLiveAnalysisEnabled}
      />

      <GameOverModal
        isOpen={isGameOverModalOpen && !replayMatch}
        gameStatus={currentStatus}
        playerColor={playerColor}
        isOnlineMatch={Boolean(activeMatch)}
        isRated={isCurrentTournamentMatch ? false : (activeMatch?.isRated ?? false)}
        endReason={currentEndReason}
        customMessage={customGameOverMsg}
        myEloResult={currentMatchEloResult}
        moveHistory={moveHistory}
        isTournamentMatch={isCurrentTournamentMatch}
        isChampion={isTournamentChampion}
        onOpenAnalysis={() =>
          handleStartAnalysis(moveHistory, activeMatch?.roomId || 'local_' + Date.now(), user?.token)
        }
        onViewBracket={() => {
          setIsGameOverModalOpen(false);
          if (isCurrentTournamentMatch) {
            clearActiveMatch();
            currentActiveRoomIdRef.current = null;
            localStorage.removeItem('chess_active_online_match');
          }
          setIsTournamentModalOpen(true);
        }}
        onPlayAgain={handlePlayAgain}
        onCloseToReview={() => {
          setIsGameOverModalOpen(false);
          if (!moveHistory || moveHistory.length === 0) return;

          const matchId = activeMatch?.roomId || resignationEvent?.roomId || latestMove?.roomId || 'local_' + Date.now();
          let cachedAnalysis = AnalysisCacheService.getValidAnalysis(undefined, matchId, moveHistory);
          if (!cachedAnalysis && Object.keys(analysisByPly).length > 0) {
            cachedAnalysis = buildReportFromLiveAnalysis(analysisByPly, moveHistory, matchId);
            if (cachedAnalysis) AnalysisCacheService.saveCache(matchId, cachedAnalysis, moveHistory);
          }

          const isWhite = playerColor === 'w';
          const userElo = user?.eloRating || myInfo?.eloRating || 1200;
          const oppElo =
            opponentInfo?.eloRating ||
            (activeMode === 'bots' ? (difficulty === 1 ? 800 : difficulty === 2 ? 1300 : 2000) : 1200);

          const record: MatchRecord = {
            _id: matchId,
            whiteUserId: isWhite ? (user?.id || 'me') : (opponentInfo?.userId || 'opp'),
            blackUserId: !isWhite ? (user?.id || 'me') : (opponentInfo?.userId || 'opp'),
            whiteUsername: isWhite ? (user?.username || 'Bạn') : (opponentInfo?.username || 'Đối thủ'),
            blackUsername: !isWhite ? (user?.username || 'Bạn') : (opponentInfo?.username || 'Đối thủ'),
            whiteOldElo: isWhite ? userElo : oppElo,
            blackOldElo: !isWhite ? userElo : oppElo,
            gameMode: isCurrentTournamentMatch
              ? 'TOURNAMENT'
              : activeMatch?.isRated
              ? 'PVP_RATED'
              : activeMode === 'friend'
              ? 'PVP_CUSTOM'
              : 'PV_AI',
            winnerColor: currentStatus === 'WHITE_WIN' ? 'w' : currentStatus === 'BLACK_WIN' ? 'b' : 'draw',
            endReason: (currentEndReason as any) || 'CHECKMATE',
            isRated: isCurrentTournamentMatch ? false : Boolean(activeMatch?.isRated),
            moves: [...moveHistory],
            pgn: '',
            finalFen: fen,
            movesCount: moveHistory.length,
            timeControl: { initialSeconds: 600, incrementSeconds: 0 },
            analysis: cachedAnalysis || undefined,
            startedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          };

          openReplayRecord(
            record,
            { source: isCurrentTournamentMatch ? 'tournament_live' : 'game_over', preferredColor: playerColor },
            customGameOverMsg || ''
          );
        }}
        onBackToMenu={handleBackToMenu}
      />

      {analysisReport && !replayMatch && (
        <GameReportView
          report={analysisReport}
          onClose={() => {
            setAnalysisReport(null);
            if (analysisOriginTournamentId) {
              setHistorySubTab('tournaments');
              setSelectedTournamentDetailId(analysisOriginTournamentId);
              setAnalysisOriginTournamentId(null);
            }
          }}
          isTournament={activeMode === 'tournament' || Boolean(analysisOriginTournamentId)}
          onViewBracket={() => {
            setAnalysisReport(null);
            if (analysisOriginTournamentId) {
              setHistorySubTab('tournaments');
              setSelectedTournamentDetailId(analysisOriginTournamentId);
              setAnalysisOriginTournamentId(null);
            } else {
              setIsTournamentModalOpen(true);
            }
          }}
        />
      )}

      {isReviewAnalyzing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in select-none">
          <div className="w-full max-w-sm bg-[#16202E] border border-[#334155] rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center">
            <div className="w-12 h-12 rounded-full border-4 border-pink-500/20 border-t-pink-500 animate-spin mb-4" />
            <h3 className="text-base font-black text-white mb-1">Đang Phân Tích Ván Đấu</h3>
            <p className="text-xs text-[#94A3B8] mb-4">{analysisStatusText || 'Đang đánh giá các nước đi...'}</p>
            <div className="w-full bg-[#0F172A] rounded-full h-2.5 overflow-hidden border border-[#334155] mb-3">
              <div
                className="bg-gradient-to-r from-pink-500 to-amber-400 h-2.5 transition-all duration-300"
                style={{ width: `${analysisProgress}%` }}
              />
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-pink-300 mb-4">{analysisProgress}%</span>
            <button
              onClick={handleAbortAnalysis}
              className="py-2 px-4 rounded-xl bg-[#2A374A] hover:bg-[#3B3835] text-xs font-bold text-[#CBD5E1] transition-colors"
            >
              Hủy phân tích
            </button>
          </div>
        </div>
      )}

      <LeaveRoomModal
        isOpen={isLeaveModalOpen}
        onConfirm={handleConfirmLeaveRoom}
        onCancel={() => setIsLeaveModalOpen(false)}
      />

      <ResignModal
        isOpen={isResignModalOpen}
        onConfirm={handleConfirmResign}
        onCancel={() => setIsResignModalOpen(false)}
      />

      <LogoutModal
        isOpen={isLogoutModalOpen}
        isInGame={Boolean(activeMatch && currentStatus === 'IN_PROGRESS')}
        onConfirm={handleConfirmLogout}
        onCancel={() => setIsLogoutModalOpen(false)}
      />

      {noticeToast && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 max-w-sm bg-[var(--bg-card)] border border-[var(--danger-border)] text-[var(--text-primary)] rounded-2xl px-4 py-3 shadow-xl flex items-start gap-3 animate-in fade-in duration-200"
        >
          <AlertTriangle className="w-4 h-4 text-[var(--danger-text)] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed flex-1">{noticeToast}</p>
          <button
            type="button"
            onClick={() => setNoticeToast(null)}
            aria-label="Đóng thông báo"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {forceLogoutMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 select-none">
          <div className="w-full max-w-sm bg-[#16202E] border border-amber-500/40 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3 shadow-lg shadow-amber-500/10">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-white mb-2">Phiên làm việc đã kết thúc</h3>
            <p className="text-xs text-[#CBD5E1] mb-5 leading-relaxed">{forceLogoutMessage}</p>
            <button
              onClick={clearForceLogoutMessage}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs shadow-lg shadow-amber-500/20 transition-all active:scale-95"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
