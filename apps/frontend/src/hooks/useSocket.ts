import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Square } from 'chess.js';
import { getApiUrl } from '../utils/apiUrl';

export interface PlayerInfo {
  userId: string;
  username: string;
  eloRating: number;
}

export interface ClockPayload {
  whiteTimeMs: number;
  blackTimeMs: number;
  activeColor: 'w' | 'b';
  turnStartedAt: number;
  incrementMs: number;
  serverTimestamp: number;
}

export interface ActiveMatch {
  roomId: string;
  matchId?: string;
  yourColor: 'w' | 'b';
  whitePlayer: PlayerInfo;
  blackPlayer: PlayerInfo;
  fen: string;
  history?: string[];
  isRated?: boolean;
  isArmageddon?: boolean;
  drawOdds?: 'w' | 'b';
  isTournament?: boolean;
  clock?: ClockPayload;
  liveAnalyses?: Record<number, any>;
}

export interface EloPlayerResult {
  oldElo: number;
  newElo: number;
  delta: number;
}

export interface EloCalculationResult {
  white: EloPlayerResult;
  black: EloPlayerResult;
}

export interface MoveData {
  roomId?: string;
  matchId?: string;
  from: Square;
  to: Square;
  fen: string;
  history: string[];
  isGameOver: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  turn: string;
  winnerColor?: 'w' | 'b' | null;
  isArmageddonDraw?: boolean;
  armageddonWinnerColor?: 'w' | 'b';
  eloResult?: EloCalculationResult | null;
  clock?: ClockPayload;
  moveTimeMs?: number;
  isTournament?: boolean;
}

export interface ResignationData {
  roomId: string;
  matchId?: string;
  winnerColor: 'w' | 'b' | 'draw';
  winnerName: string;
  loserName: string;
  reason: 'RESIGNATION' | 'DISCONNECT' | 'TIMEOUT' | 'DRAW';
  message: string;
  eloResult?: EloCalculationResult | null;
  isTournament?: boolean;
  isArmageddon?: boolean;
}

export interface DisconnectedOpponentInfo {
  disconnectedPlayer: string;
  gracePeriodSeconds: number;
  message: string;
}

export interface DrawOfferData {
  roomId: string;
  offeredBy: 'w' | 'b';
  username: string;
}

export function useSocket() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isSearchingQueue, setIsSearchingQueue] = useState(false);
  const [isReconnectingMatch, setIsReconnectingMatch] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return Boolean(localStorage.getItem('chess_active_online_match'));
    }
    return false;
  });
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(null);
  const [latestMove, setLatestMove] = useState<MoveData | null>(null);
  const [currentClock, setCurrentClock] = useState<ClockPayload | null>(null);

  // States cho phòng bạn bè & sự kiện đối thủ đầu hàng/F5/Hết giờ
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const [friendRoomError, setFriendRoomError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [resignationEvent, setResignationEvent] = useState<ResignationData | null>(null);

  // States cho sự kiện Cầu hòa (Mutual Draw Offer - FIDE 9.1)
  const [drawOffer, setDrawOffer] = useState<DrawOfferData | null>(null);
  const [drawDeclinedMsg, setDrawDeclinedMsg] = useState<string | null>(null);

  // States cho sự kiện Mất kết nối & Kết nối lại (Reconnect 45s Grace Period)
  const [disconnectedOpponent, setDisconnectedOpponent] = useState<DisconnectedOpponentInfo | null>(null);

  // State cho sự kiện Bị đá phiên do đăng nhập ở nơi khác (Single Session Enforcement)
  const [forceLogoutMessage, setForceLogoutMessage] = useState<string | null>(null);

  // State cho sự kiện Đồng bộ phân tích nước đi Realtime (Friend Match live analysis sync)
  const [syncedAnalysis, setSyncedAnalysis] = useState<{ roomId: string; ply: number; analysis: any } | null>(null);

  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || getApiUrl();
    const socketInstance = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socketInstance;

    socketInstance.on('connect', () => {
      console.log('🔌 [Socket.io Client] Đã kết nối thành công:', socketInstance.id);
      setIsConnected(true);

      // Auto-reconnect tức thì ngay khi Socket kết nối (Bỏ qua React closure delay và chống kẹt F5)
      if (typeof window !== 'undefined') {
        try {
          const savedMatch = localStorage.getItem('chess_active_online_match');
          if (savedMatch) {
            const { roomId, userId } = JSON.parse(savedMatch);
            if (roomId) {
              setIsReconnectingMatch(true);
              const token = localStorage.getItem('chess_token');
              socketInstance.emit('reconnect_match', {
                roomId,
                token: token || undefined,
                userId: userId || undefined,
              });
            }
          }
        } catch (e) {
          console.warn('Lỗi đọc dữ liệu reconnect từ localStorage:', e);
        }
      }
    });

    socketInstance.on('disconnect', () => {
      console.log('🔌 [Socket.io Client] Mất kết nối tới Server');
      setIsConnected(false);
    });

    socketInstance.on('queue_joined', () => {
      setQueueError(null);
      setIsSearchingQueue(true);
    });

    socketInstance.on('queue_left', () => {
      setIsSearchingQueue(false);
    });

    socketInstance.on('queue_error', (data: { message: string }) => {
      console.warn('⚠️ [Socket.io Client] Queue Error:', data.message);
      setIsSearchingQueue(false);
      setQueueError(data.message || 'Không thể tham gia hàng chờ xếp hạng.');
    });

    socketInstance.on('friend_room_created', (data: { roomCode: string; roomId: string }) => {
      setCreatedRoomCode(data.roomCode);
      setFriendRoomError(null);
    });

    socketInstance.on('friend_room_error', (data: { message: string }) => {
      setFriendRoomError(data.message);
    });

    socketInstance.on('match_found', (data: ActiveMatch) => {
      console.log('⚔️ [Socket.io Client] Match found. Color:', data.yourColor);
      setIsSearchingQueue(false);
      setCreatedRoomCode(null);
      setFriendRoomError(null);
      setResignationEvent(null);
      setDisconnectedOpponent(null);
      setActiveMatch(data);
      setLatestMove(null);

      if (data.clock) {
        setCurrentClock(data.clock);
      }
    });

    // Nhận lại trạng thái ván đấu khi vừa Reconnect / F5
    socketInstance.on('match_reconnected', (data: ActiveMatch) => {
      console.log('🔄 [Socket.io Client] Khôi phục ván đấu sau Reconnect / F5:', data);
      setIsReconnectingMatch(false);
      setIsSearchingQueue(false);
      setResignationEvent(null);
      setDisconnectedOpponent(null);
      setActiveMatch(data);
      if (data.clock) {
        setCurrentClock(data.clock);
      }
    });

    socketInstance.on('reconnect_error', (data: { message: string }) => {
      console.warn('⚠️ [Socket.io Client] Reconnect Error:', data?.message);
      setIsReconnectingMatch(false);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('chess_active_online_match');
        localStorage.removeItem('chess_active_mode');
      }
      setActiveMatch(null);
    });

    // Đối thủ bị mất kết nối (bắt đầu đếm lùi 45s)
    socketInstance.on('player_disconnected', (data: DisconnectedOpponentInfo) => {
      console.log('⚠️ [Socket.io Client] Đối thủ mất kết nối:', data);
      setDisconnectedOpponent(data);
    });

    // Đối thủ đã kết nối lại thành công
    socketInstance.on('player_reconnected', () => {
      console.log('✅ [Socket.io Client] Đối thủ đã kết nối lại!');
      setDisconnectedOpponent(null);
    });

    socketInstance.on('receive_move', (moveData: MoveData) => {
      setLatestMove(moveData);
      if (moveData.clock) {
        setCurrentClock(moveData.clock);
      }
    });

    // Lắng nghe thông báo Đối thủ Đầu hàng hoặc F5 / Thoát web hoặc Hết giờ
    socketInstance.on('opponent_resigned', (data: ResignationData) => {
      console.log('🏳️ [Match Ended Event]:', data);
      setDisconnectedOpponent(null);
      setResignationEvent(data);
    });

    // Lắng nghe sự kiện Bị đá phiên do đăng nhập ở thiết bị khác (Single Session)
    socketInstance.on('force_logout', (data: { message: string }) => {
      console.log('🚨 [Socket.io Client] Bị Server đá phiên (Force Logout):', data.message);
      setForceLogoutMessage(data.message || 'Tài khoản của bạn vừa đăng nhập ở một thiết bị khác.');
      setActiveMatch(null);
      setIsSearchingQueue(false);
      setCreatedRoomCode(null);
    });

    // Lắng nghe các sự kiện Cầu hòa (Mutual Draw Offer - FIDE 9.1)
    socketInstance.on('draw_offered', (data: DrawOfferData) => {
      console.log('🤝 [Draw Offer]:', data);
      setDrawOffer(data);
    });

    socketInstance.on('draw_declined', (data: { message: string }) => {
      console.log('❌ [Draw Declined]:', data.message);
      setDrawOffer(null);
      setDrawDeclinedMsg(data.message || 'Đối thủ đã từ chối lời mời hòa.');
      setTimeout(() => setDrawDeclinedMsg(null), 3500);
    });

    socketInstance.on('draw_cancelled', () => {
      setDrawOffer(null);
    });

    socketInstance.on('game_draw', () => {
      setDrawOffer(null);
    });

    // Lắng nghe sự kiện đồng bộ phân tích nước đi Realtime giữa 2 kỳ thủ
    socketInstance.on('sync_move_analysis', (data: { roomId: string; ply: number; analysis: any }) => {
      setSyncedAnalysis(data);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  const joinQueue = (userData: { userId: string; username: string; eloRating?: number; timeControl?: { initialTimeMs?: number; incrementMs?: number } }) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      const token = typeof window !== 'undefined' ? localStorage.getItem('chess_token') || undefined : undefined;
      s.emit('join_queue', { ...userData, token });
    }
  };

  const leaveQueue = () => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('leave_queue');
      setIsSearchingQueue(false);
    }
  };

  const createFriendRoom = (userData: { userId: string; username: string; eloRating?: number }) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      setFriendRoomError(null);
      const token = typeof window !== 'undefined' ? localStorage.getItem('chess_token') || undefined : undefined;
      s.emit('create_friend_room', { ...userData, token });
    }
  };

  const joinFriendRoom = (roomCode: string, userData: { userId: string; username: string; eloRating?: number }) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      setFriendRoomError(null);
      const token = typeof window !== 'undefined' ? localStorage.getItem('chess_token') || undefined : undefined;
      s.emit('join_friend_room', { roomCode, ...userData, token });
    }
  };

  const cancelFriendRoom = () => {
    const s = socketRef.current || socket;
    if (s && isConnected && createdRoomCode) {
      s.emit('cancel_friend_room', { roomCode: createdRoomCode });
      setCreatedRoomCode(null);
      setFriendRoomError(null);
    }
  };

  // Reconnect lại phòng đấu khi F5 web (chống kẹt stale closure)
  const reconnectMatch = (roomId: string, tokenOrUserId?: string, fallbackUserId?: string) => {
    const s = socketRef.current || socket;
    if (s) {
      setIsReconnectingMatch(true);
      const isJwt = typeof tokenOrUserId === 'string' && tokenOrUserId.split('.').length === 3;
      s.emit('reconnect_match', {
        roomId,
        token: isJwt ? tokenOrUserId : undefined,
        userId: isJwt ? fallbackUserId : (tokenOrUserId || fallbackUserId),
      });
    }
  };

  // Đầu hàng trận đấu
  const resignMatch = (roomId: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('resign_match', { roomId });
    }
  };

  // Cầu hòa trận đấu (Mutual Draw Offer)
  const offerDraw = (roomId: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('offer_draw', { roomId });
    }
  };

  const acceptDraw = (roomId: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('accept_draw', { roomId });
      setDrawOffer(null);
    }
  };

  const declineDraw = (roomId: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('decline_draw', { roomId });
      setDrawOffer(null);
    }
  };

  const sendMove = (roomId: string, from: Square, to: Square, promotion?: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('send_move', { roomId, from, to, promotion });
    }
  };

  const clearActiveMatch = () => {
    setIsReconnectingMatch(false);
    setActiveMatch(null);
    setLatestMove(null);
    setCurrentClock(null);
    setCreatedRoomCode(null);
    setFriendRoomError(null);
    setResignationEvent(null);
    setDisconnectedOpponent(null);
    setDrawOffer(null);
    setDrawDeclinedMsg(null);
    setSyncedAnalysis(null);
  };

  const shareMoveAnalysis = (roomId: string, ply: number, analysis: any) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('share_move_analysis', { roomId, ply, analysis });
    }
  };

  const registerUser = (arg1?: string, arg2?: string) => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      const isJwt = (str?: string) => typeof str === 'string' && str.split('.').length === 3;
      const token = isJwt(arg1) ? arg1 : (isJwt(arg2) ? arg2 : undefined);
      const userId = !isJwt(arg1) ? arg1 : (!isJwt(arg2) ? arg2 : undefined);
      s.emit('register_user', { token, userId });
    }
  };

  const unregisterUser = () => {
    const s = socketRef.current || socket;
    if (s && isConnected) {
      s.emit('unregister_user');
    }
  };

  const clearForceLogoutMessage = useCallback(() => {
    setForceLogoutMessage(null);
  }, []);

  const clearQueueError = useCallback(() => {
    setQueueError(null);
  }, []);

  return {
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
    drawOffer,
    drawDeclinedMsg,
    forceLogoutMessage,
    syncedAnalysis,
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
    offerDraw,
    acceptDraw,
    declineDraw,
    sendMove,
    shareMoveAnalysis,
    clearActiveMatch,
  };
}
