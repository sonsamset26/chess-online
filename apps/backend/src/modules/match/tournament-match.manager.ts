import { Server, Socket } from 'socket.io';
import { Chess } from 'chess.js';
import { GameState, PlayerState, TimeControlConfig } from './match.types';
import { verifySocketToken } from './match.utils';
import { TournamentService } from '../tournament/tournament.service';
import { Tournament, ITournament } from '../tournament/tournament.model';

const ROUND_BREAK_MS = 30_000;
const RECOVERY_RECONNECT_DELAY_MS = 15_000;

export class TournamentMatchManager {
  private activeTournamentTimers: Map<string, NodeJS.Timeout> = new Map(); // tournamentId -> Timer 30s

  constructor(
    private io: Server,
    private activeRooms: Map<string, GameState>,
    private socketToRoom: Map<string, string>,
    private userSockets: Map<string, Socket>,
    private scheduleTimeout: (room: GameState) => void,
    private handlePlayerResignation: (socketId: string, roomId: string, reason: 'RESIGNATION' | 'DISCONNECT', resignedColor?: 'w' | 'b') => void,
    private cleanupRoomResources: (room: GameState, roomId: string) => void
  ) {}

  // Đăng ký các socket event liên quan đến giải đấu
  public registerHandlers(socket: Socket): void {
    // 4b. THAM GIA GIẢI ĐẤU (BẢO MẬT ZERO-TRUST: XÁC THỰC JWT & TRUY VẤN DB)
    socket.on('join_tournament', async (data: { code: string; token?: string; userId?: string }) => {
      try {
        if (!data?.code) {
          return socket.emit('tournament_error', { message: 'Mã giải đấu không hợp lệ.' });
        }

        // 1. Xác thực định danh người dùng qua Socket Session hoặc JWT Token
        let verifiedUserId = (socket as any).authenticatedUserId;
        if (!verifiedUserId && data.token) {
          verifiedUserId = verifySocketToken(data.token);
        }

        if (!verifiedUserId || verifiedUserId.startsWith('guest_')) {
          return socket.emit('tournament_error', { message: 'Vui lòng đăng nhập tài khoản chính thức để tham gia giải đấu.' });
        }

        // 2. Truy vấn Database MongoDB để lấy thông tin thực tế (Chống làm giả Username/Elo)
        const mongoose = require('mongoose');
        const { User } = require('../user/user.model');
        let user = null;
        if (mongoose.isValidObjectId(verifiedUserId)) {
          user = await User.findById(verifiedUserId);
        } else {
          user = await User.findOne({ username: verifiedUserId });
        }

        if (!user) {
          return socket.emit('tournament_error', { message: 'Tài khoản không tồn tại trên hệ thống.' });
        }

        // Gán phiên socket chính thức
        (socket as any).authenticatedUserId = user._id.toString();
        this.userSockets.set(user._id.toString(), socket);

        const tournament = await TournamentService.joinTournament(data.code, {
          userId: user._id.toString(),
          username: user.name || user.username,
          eloRating: user.eloRating || 1200,
        });

        socket.join(`tournament_${tournament.tournamentId}`);
        this.io.to(`tournament_${tournament.tournamentId}`).emit('tournament_updated', { tournament });
      } catch (err: any) {
        socket.emit('tournament_error', { message: err?.message || 'Không thể tham gia giải đấu' });
      }
    });

    // 4b1. HỦY GIẢI ĐẤU (CHỈ CHỦ PHÒNG KHI ĐANG Ở SẢNH CHỜ WAITING)
    socket.on('cancel_tournament', async (data: { code: string; token?: string }) => {
      try {
        if (!data?.code) {
          return socket.emit('tournament_error', { message: 'Mã giải đấu không hợp lệ.' });
        }

        let verifiedUserId = (socket as any).authenticatedUserId;
        if (!verifiedUserId && data.token) {
          verifiedUserId = verifySocketToken(data.token);
        }

        if (!verifiedUserId || verifiedUserId.startsWith('guest_')) {
          return socket.emit('tournament_error', { message: 'Xác thực thất bại. Vui lòng đăng nhập lại.' });
        }

        const tournament = await TournamentService.cancelTournament(data.code, verifiedUserId);

        if (this.activeTournamentTimers.has(tournament.tournamentId)) {
          clearTimeout(this.activeTournamentTimers.get(tournament.tournamentId)!);
          this.activeTournamentTimers.delete(tournament.tournamentId);
        }

        console.log(`🏆 [Tournament] Chủ phòng ${verifiedUserId} đã hủy giải đấu ${tournament.code}`);
        this.io.to(`tournament_${tournament.tournamentId}`).emit('tournament_cancelled', {
          tournamentId: tournament.tournamentId,
          code: tournament.code,
          message: 'Chủ phòng đã hủy giải đấu',
        });
      } catch (err: any) {
        socket.emit('tournament_error', { message: err?.message || 'Không thể hủy giải đấu' });
      }
    });

    // 4b2. RỜI KHỎI GIẢI ĐẤU (KHI ĐANG Ở SẢNH CHỜ WAITING)
    socket.on('leave_tournament', async (data: { code: string; token?: string }) => {
      try {
        if (!data?.code) {
          return socket.emit('tournament_error', { message: 'Mã giải đấu không hợp lệ.' });
        }

        let verifiedUserId = (socket as any).authenticatedUserId;
        if (!verifiedUserId && data.token) {
          verifiedUserId = verifySocketToken(data.token);
        }

        if (!verifiedUserId || verifiedUserId.startsWith('guest_')) {
          return socket.emit('tournament_error', { message: 'Xác thực thất bại. Vui lòng đăng nhập lại.' });
        }

        const tournament = await TournamentService.leaveTournament(data.code, verifiedUserId);
        socket.leave(`tournament_${tournament.tournamentId}`);

        if (tournament.status === 'CANCELLED') {
          console.log(`🏆 [Tournament] Chủ phòng ${verifiedUserId} rời đi -> Hủy giải đấu ${tournament.code}`);
          this.io.to(`tournament_${tournament.tournamentId}`).emit('tournament_cancelled', {
            tournamentId: tournament.tournamentId,
            code: tournament.code,
            message: 'Chủ phòng đã rời đi, giải đấu đã bị hủy',
          });
        } else {
          console.log(`🏆 [Tournament] Người chơi ${verifiedUserId} đã rời phòng giải đấu ${tournament.code}`);
          this.io.to(`tournament_${tournament.tournamentId}`).emit('tournament_updated', { tournament });
        }
      } catch (err: any) {
        socket.emit('tournament_error', { message: err?.message || 'Không thể rời giải đấu' });
      }
    });

    // 4c. BẮT ĐẦU GIẢI ĐẤU (XÁC THỰC CHỦ PHÒNG SERVER-SIDE)
    socket.on('start_tournament', async (data: { code: string; token?: string }) => {
      try {
        if (!data?.code) {
          return socket.emit('tournament_error', { message: 'Mã giải đấu không hợp lệ.' });
        }

        let verifiedUserId = (socket as any).authenticatedUserId;
        if (!verifiedUserId && data.token) {
          verifiedUserId = verifySocketToken(data.token);
        }

        if (!verifiedUserId || verifiedUserId.startsWith('guest_')) {
          return socket.emit('tournament_error', { message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
        }

        this.userSockets.set(verifiedUserId, socket);
        const { tournament, round1Matches } = await TournamentService.startTournament(data.code, verifiedUserId);

        this.io.to(`tournament_${tournament.tournamentId}`).emit('tournament_started', {
          tournament,
          round1Matches,
        });

        // Bắt đầu đếm ngược thời gian chờ vào trận vòng 1 (30 giây để người chơi xem bảng đấu)
        const countdownSeconds = 30;
        const serverNow = Date.now();
        const targetTimestamp = serverNow + countdownSeconds * 1000;

        console.log(`⏳ [Tournament] Giải đấu ${tournament.tournamentId} bắt đầu! Đếm ngược ${countdownSeconds}s trước Vòng 1...`);
        this.io.to(`tournament_${tournament.tournamentId}`).emit('round_countdown', {
          nextRound: 1,
          countdownSeconds,
          targetTimestamp,
          serverTimestamp: serverNow,
        });

        // M-04 Fix: Lưu timer vào activeTournamentTimers để có thể clear nếu giải bị hủy
        this.scheduleTournamentTimer(tournament.tournamentId, countdownSeconds * 1000, async () => {
          const freshTour = await Tournament.findOne({ tournamentId: tournament.tournamentId });
          if (!freshTour || freshTour.status !== 'IN_PROGRESS') return;
          this.startPendingOrOrphanedMatches(freshTour, 1, false);
        });
      } catch (err: any) {
        socket.emit('tournament_error', { message: err?.message || 'Không thể bắt đầu giải đấu' });
      }
    });
  }

  private hasLiveTournamentRoom(tournamentId: string, roundNumber: number, matchIndex: number): boolean {
    for (const room of this.activeRooms.values()) {
      if (
        room.status !== 'FINISHED' &&
        room.tournamentContext?.tournamentId === tournamentId &&
        room.tournamentContext.roundNumber === roundNumber &&
        room.tournamentContext.matchIndex === matchIndex
      ) {
        return true;
      }
    }
    return false;
  }

  private scheduleTournamentTimer(
    tournamentId: string,
    delayMs: number,
    callback: () => void | Promise<void>
  ): void {
    if (this.activeTournamentTimers.has(tournamentId)) {
      clearTimeout(this.activeTournamentTimers.get(tournamentId)!);
    }
    const timer = setTimeout(async () => {
      this.activeTournamentTimers.delete(tournamentId);
      try {
        await callback();
      } catch (err) {
        console.error(`❌ [Tournament] Lỗi thực thi timer cho giải ${tournamentId}:`, err);
      }
    }, Math.max(0, delayMs));
    this.activeTournamentTimers.set(tournamentId, timer);
  }

  private startPendingOrOrphanedMatches(
    tournament: ITournament,
    roundNumber: number,
    includeOrphanedPlaying: boolean
  ): void {
    // Xóa mốc nghỉ giữa vòng khi bắt đầu mở các trận của vòng
    if (tournament.roundBreakUntil) {
      Tournament.updateOne(
        { tournamentId: tournament.tournamentId },
        { $set: { roundBreakUntil: null } }
      ).catch((e: any) => console.error('Lỗi xóa roundBreakUntil:', e));
    }

    const round = tournament.rounds.find((r) => r.roundNumber === roundNumber);
    if (!round) return;

    for (let mIdx = 0; mIdx < round.matches.length; mIdx++) {
      const m = round.matches[mIdx];
      if (m.status === 'DONE') continue;
      if (m.status === 'PLAYING' && !includeOrphanedPlaying) continue;
      if (this.hasLiveTournamentRoom(tournament.tournamentId, roundNumber, mIdx)) continue;

      if (!m.player1 || !m.player2) {
        // Trường hợp thiếu người chơi do dữ liệu bất thường -> xử thắng/double forfeit để không treo giải
        const winnerId = m.player1 || m.player2 || '';
        this.processMatchResult(
          { tournamentId: tournament.tournamentId, roundNumber, matchIndex: mIdx },
          winnerId,
          undefined,
          false
        ).catch((e) => console.error('❌ [Tournament] Lỗi xử lý trận thiếu kỳ thủ khi phục hồi:', e));
        continue;
      }

      const isArmageddon = m.status === 'PLAYING' && Boolean(m.matchId && !m.armageddonMatchId);
      if (m.status === 'PLAYING') {
        console.log(
          `🔄 [Tournament Recovery] Khôi phục trận ${isArmageddon ? 'Armageddon ' : ''}mất RAM: giải ${tournament.tournamentId}, vòng ${roundNumber}, trận #${mIdx}`
        );
      }
      this.startTournamentMatch(tournament, roundNumber, mIdx, m.player1, m.player2, isArmageddon);
    }
  }

  private async advanceAndScheduleNextRound(
    tournamentId: string,
    fallbackTournament: ITournament,
    delayMs: number = ROUND_BREAK_MS
  ): Promise<void> {
    // SINGLETON TIMER GUARD: Tránh tạo nhiều timer đếm ngược song song cho cùng 1 giải
    if (this.activeTournamentTimers.has(tournamentId)) {
      return;
    }

    // 1. TẠO NGAY VÒNG MỚI ĐỂ HIỂN THỊ CẶP ĐẤU TRÊN BRACKET TRONG KHI ĐỢI
    const adv = await TournamentService.advanceNextRound(tournamentId);
    const currentTournament = adv.tournament || fallbackTournament;

    if (currentTournament.status === 'FINISHED') {
      console.log(`🏆 [Tournament] Giải đấu ${tournamentId} kết thúc! Vô địch: ${currentTournament.championId}`);
      this.io.to(`tournament_${tournamentId}`).emit('tournament_finished', {
        tournament: currentTournament,
        championId: currentTournament.championId,
      });
      this.io.to(`tournament_${tournamentId}`).emit('tournament_updated', {
        tournament: currentTournament,
      });
      return;
    }

    if (!adv.nextRound) {
      return;
    }

    const serverNow = Date.now();
    const targetTimestamp = serverNow + delayMs;
    const countdownSeconds = Math.ceil(delayMs / 1000);

    // Lưu mốc roundBreakUntil để server restart giữa lúc đếm ngược vẫn khôi phục đúng thời gian còn lại
    await Tournament.updateOne(
      { tournamentId },
      { $set: { roundBreakUntil: new Date(targetTimestamp) } }
    ).catch((e: any) => console.error('Lỗi cập nhật roundBreakUntil:', e));

    // Emit bản cập nhật giải đấu có ngay vòng mới và cặp đấu mới!
    this.io.to(`tournament_${tournamentId}`).emit('tournament_updated', {
      tournament: currentTournament,
    });

    console.log(`⏳ [Tournament] Vòng hoàn thành và đã tạo vòng ${adv.nextRound.roundNumber}. Đếm ngược ${countdownSeconds}s trước khi vào bàn cờ...`);
    this.io.to(`tournament_${tournamentId}`).emit('round_countdown', {
      nextRound: adv.nextRound.roundNumber,
      countdownSeconds,
      targetTimestamp,
      serverTimestamp: serverNow,
    });

    const nextRoundNumber = adv.nextRound.roundNumber;
    this.scheduleTournamentTimer(tournamentId, delayMs, async () => {
      const freshTour = await Tournament.findOne({ tournamentId });
      if (!freshTour || freshTour.status !== 'IN_PROGRESS') return;
      this.startPendingOrOrphanedMatches(freshTour, nextRoundNumber, false);
    });
  }

  private async processMatchResult(
    tournamentContext: { tournamentId: string; roundNumber: number; matchIndex: number },
    winnerId: string,
    savedMatchId?: string,
    isArmageddon: boolean = false,
    roomId?: string
  ): Promise<void> {
    try {
      const result = await TournamentService.reportMatchResult(
        tournamentContext,
        winnerId,
        savedMatchId,
        isArmageddon
      );

      const tournamentId = tournamentContext.tournamentId;
      this.io.to(`tournament_${tournamentId}`).emit('tournament_updated', {
        tournament: result.tournament,
      });

      if (result.isRoundFinished) {
        if (result.isTournamentFinished) {
          console.log(`🏆 [Tournament] Giải đấu ${tournamentId} kết thúc! Vô địch: ${result.championId}`);
          this.io.to(`tournament_${tournamentId}`).emit('tournament_finished', {
            tournament: result.tournament,
            championId: result.championId,
          });
          if (roomId) {
            this.io.to(roomId).emit('tournament_finished', {
              tournament: result.tournament,
              championId: result.championId,
            });
          }
        } else {
          await this.advanceAndScheduleNextRound(tournamentId, result.tournament, ROUND_BREAK_MS);
        }
      }
    } catch (err) {
      console.error('❌ [Tournament] Lỗi báo cáo kết quả trận đấu:', err);
    }
  }

  // Báo cáo kết quả giải đấu và kích hoạt vòng mới hoặc Armageddon
  public async handleTournamentMatchEnd(
    room: GameState,
    winnerColor: 'w' | 'b' | 'draw' | 'double_forfeit',
    savedMatchId?: string
  ) {
    if (!room.tournamentContext) return;

    // Nếu ván chính hòa và không phải Armageddon -> Lưu ván chính vào bracket trước khi tổ chức ván Armageddon phân định
    if (winnerColor === 'draw' && !room.isArmageddon) {
      console.log(`⚔️ [Tournament] Trận đấu ${room.roomId} kết thúc HÒA. Lưu ván chính và bắt đầu ván phụ Armageddon!`);
      if (savedMatchId) {
        await TournamentService.linkMainMatch(room.tournamentContext, savedMatchId);
      }
      this.startArmageddonMatch(room);
      return;
    }

    const winnerId =
      winnerColor === 'double_forfeit'
        ? ''
        : (room.isArmageddon && winnerColor === 'draw')
          ? room.players.black.userId
          : (winnerColor === 'w' ? room.players.white.userId : room.players.black.userId);

    await this.processMatchResult(
      room.tournamentContext,
      winnerId,
      savedMatchId,
      Boolean(room.isArmageddon),
      room.roomId
    );
  }

  // Khởi tạo ván cờ Armageddon phân định khi hòa
  public startArmageddonMatch(prevRoom: GameState) {
    if (!prevRoom.tournamentContext) return;

    // Đảo màu quân: người cầm Trắng ván trước cầm Đen ván này
    const whitePlayerState: PlayerState = {
      ...prevRoom.players.black,
      isConnected: true,
    };
    const blackPlayerState: PlayerState = {
      ...prevRoom.players.white,
      isConnected: true,
    };

    const roomId = `room_armageddon_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const game = new Chess();
    const serverNow = Date.now();

    // Trắng 5 phút (300,000ms), Đen 4 phút (240,000ms), increment 0
    const timeControl: TimeControlConfig = {
      initialTimeMs: 300000,
      incrementMs: 0,
      whiteInitialTimeMs: 300000,
      blackInitialTimeMs: 240000,
    };

    const room: GameState = {
      roomId,
      gameStartedAt: serverNow,
      version: 1,
      status: 'PLAYING',
      isRated: false,
      game,
      players: {
        white: whitePlayerState,
        black: blackPlayerState,
      },
      clock: {
        whiteTimeMs: 300000,
        blackTimeMs: 240000,
        activeColor: 'w',
        turnStartedAt: serverNow,
        incrementMs: 0,
      },
      timeControl,
      moveTelemetry: [],
      liveAnalyses: {},
      tournamentContext: prevRoom.tournamentContext,
      isArmageddon: true,
    };

    // Hủy các bộ đếm thời gian của ván đấu chính trước đó
    if (prevRoom.timeoutTimer) {
      clearTimeout(prevRoom.timeoutTimer);
      prevRoom.timeoutTimer = undefined;
    }
    if (prevRoom.disconnectTimers?.white) {
      clearTimeout(prevRoom.disconnectTimers.white);
      prevRoom.disconnectTimers.white = undefined;
    }
    if (prevRoom.disconnectTimers?.black) {
      clearTimeout(prevRoom.disconnectTimers.black);
      prevRoom.disconnectTimers.black = undefined;
    }
    if (prevRoom.reconnectTimer) {
      clearTimeout(prevRoom.reconnectTimer);
      prevRoom.reconnectTimer = undefined;
    }

    this.activeRooms.set(roomId, room);
    this.socketToRoom.set(whitePlayerState.socketId, roomId);
    this.socketToRoom.set(blackPlayerState.socketId, roomId);

    const socketWhite = this.io.sockets.sockets.get(whitePlayerState.socketId);
    const socketBlack = this.io.sockets.sockets.get(blackPlayerState.socketId);

    if (socketWhite) {
      socketWhite.leave(prevRoom.roomId);
      socketWhite.join(roomId);
    }
    if (socketBlack) {
      socketBlack.leave(prevRoom.roomId);
      socketBlack.join(roomId);
    }

    const matchPayload = {
      roomId,
      whitePlayer: { userId: whitePlayerState.userId, username: whitePlayerState.username, eloRating: whitePlayerState.eloRating },
      blackPlayer: { userId: blackPlayerState.userId, username: blackPlayerState.username, eloRating: blackPlayerState.eloRating },
      fen: game.fen(),
      isRated: false,
      isArmageddon: true,
      drawOdds: 'b',
      isTournament: true,
      clock: {
        whiteTimeMs: 300000,
        blackTimeMs: 240000,
        activeColor: 'w',
        turnStartedAt: serverNow,
        incrementMs: 0,
        serverTimestamp: serverNow,
      },
    };

    if (socketWhite) socketWhite.emit('match_found', { ...matchPayload, yourColor: 'w' });
    if (socketBlack) socketBlack.emit('match_found', { ...matchPayload, yourColor: 'b' });

    this.scheduleTimeout(room);
  }

  // Khởi tạo phòng thi đấu cho 1 cặp đấu trong giải đấu (hỗ trợ cả mở lại trận Armageddon khi phục hồi)
  public startTournamentMatch(
    tournament: any,
    roundNumber: number,
    matchIndex: number,
    player1Id: string,
    player2Id: string,
    isArmageddon: boolean = false
  ) {
    const socket1 = this.userSockets.get(player1Id);
    const socket2 = this.userSockets.get(player2Id);

    const p1Info = tournament.players.find((p: any) => p.userId === player1Id) || { userId: player1Id, username: 'Player 1', eloRating: 1200 };
    const p2Info = tournament.players.find((p: any) => p.userId === player2Id) || { userId: player2Id, username: 'Player 2', eloRating: 1200 };

    // Khi là Armageddon, đảo màu so với ván chính: player2 cầm Trắng (5p), player1 cầm Đen (4p, hòa thắng)
    const whiteInfo = isArmageddon ? p2Info : p1Info;
    const blackInfo = isArmageddon ? p1Info : p2Info;
    const whiteSocket = isArmageddon ? socket2 : socket1;
    const blackSocket = isArmageddon ? socket1 : socket2;

    const roomId = isArmageddon
      ? `room_armageddon_tour_${tournament.tournamentId}_r${roundNumber}_m${matchIndex}`
      : `room_tour_${tournament.tournamentId}_r${roundNumber}_m${matchIndex}`;
    const game = new Chess();
    const serverNow = Date.now();
    const whiteTimeMs = isArmageddon ? 300000 : 600000;
    const blackTimeMs = isArmageddon ? 240000 : 600000;

    const isWhiteOnline = !!whiteSocket?.connected;
    const isBlackOnline = !!blackSocket?.connected;

    const room: GameState = {
      roomId,
      gameStartedAt: serverNow,
      version: 1,
      status: 'PLAYING',
      isRated: false,
      game,
      players: {
        white: {
          socketId: whiteSocket?.id || '',
          userId: whiteInfo.userId,
          username: whiteInfo.username,
          eloRating: whiteInfo.eloRating,
          isConnected: isWhiteOnline,
        },
        black: {
          socketId: blackSocket?.id || '',
          userId: blackInfo.userId,
          username: blackInfo.username,
          eloRating: blackInfo.eloRating,
          isConnected: isBlackOnline,
        },
      },
      clock: {
        whiteTimeMs,
        blackTimeMs,
        activeColor: 'w',
        turnStartedAt: serverNow,
        incrementMs: 0,
      },
      timeControl: isArmageddon
        ? {
            initialTimeMs: whiteTimeMs,
            incrementMs: 0,
            whiteInitialTimeMs: whiteTimeMs,
            blackInitialTimeMs: blackTimeMs,
          }
        : {
            initialTimeMs: whiteTimeMs,
            incrementMs: 0,
          },
      moveTelemetry: [],
      liveAnalyses: {},
      tournamentContext: {
        tournamentId: tournament.tournamentId,
        roundNumber,
        matchIndex,
      },
      isArmageddon,
    };

    // OFFLINE PLAYER HANDLING:
    // 1. Nếu CẢ HAI kỳ thủ đều offline -> Xử Double Forfeit qua handleTournamentMatchEnd để tiến vòng/kết giải an toàn
    if (!isWhiteOnline && !isBlackOnline) {
      console.log(`⚠️ [Tournament] Cả 2 kỳ thủ ${player1Id} và ${player2Id} đều offline -> Double Forfeit.`);
      room.status = 'FINISHED';
      this.handleTournamentMatchEnd(room, 'double_forfeit').catch((e) =>
        console.error('Lỗi handleTournamentMatchEnd khi double forfeit:', e)
      );
      return;
    }

    this.activeRooms.set(roomId, room);
    if (whiteSocket) {
      this.socketToRoom.set(whiteSocket.id, roomId);
      whiteSocket.join(roomId);
    }
    if (blackSocket) {
      this.socketToRoom.set(blackSocket.id, roomId);
      blackSocket.join(roomId);
    }

    const matchPayload = {
      roomId,
      whitePlayer: { userId: whiteInfo.userId, username: whiteInfo.username, eloRating: whiteInfo.eloRating },
      blackPlayer: { userId: blackInfo.userId, username: blackInfo.username, eloRating: blackInfo.eloRating },
      fen: game.fen(),
      isRated: false,
      isTournament: true,
      ...(isArmageddon ? { isArmageddon: true, drawOdds: 'b' } : {}),
      clock: {
        whiteTimeMs,
        blackTimeMs,
        activeColor: 'w',
        turnStartedAt: serverNow,
        incrementMs: 0,
        serverTimestamp: serverNow,
      },
    };

    // Cập nhật trạng thái trận đấu trong MongoDB sang PLAYING (chỉ khi đang PENDING để không ghi đè DONE)
    Tournament.updateOne(
      {
        tournamentId: tournament.tournamentId,
        rounds: {
          $elemMatch: {
            roundNumber,
            [`matches.${matchIndex}.status`]: 'PENDING',
          },
        },
      },
      { $set: { [`rounds.$[r].matches.${matchIndex}.status`]: 'PLAYING' } },
      { arrayFilters: [{ 'r.roundNumber': roundNumber }] }
    ).catch((e: any) => console.error('Lỗi cập nhật status PLAYING cho trận đấu:', e));

    if (whiteSocket) whiteSocket.emit('match_found', { ...matchPayload, yourColor: 'w' });
    if (blackSocket) blackSocket.emit('match_found', { ...matchPayload, yourColor: 'b' });

    // 2. Nếu có 1 kỳ thủ offline, chuyển sang RECONNECTING và kích hoạt Grace Period 45s để xử thua vắng mặt (Walkover)
    if (!isWhiteOnline || !isBlackOnline) {
      room.status = 'RECONNECTING';
      const offlinePlayer = !isWhiteOnline ? room.players.white : room.players.black;
      const onlineSocket = !isWhiteOnline ? blackSocket : whiteSocket;
      offlinePlayer.isConnected = false;
      offlinePlayer.disconnectedAt = serverNow;

      if (onlineSocket) {
        onlineSocket.emit('player_disconnected', {
          disconnectedPlayer: offlinePlayer.username,
          gracePeriodSeconds: 45,
          message: `Đối thủ (${offlinePlayer.username}) chưa có mặt. Đang chờ 45s để kết nối...`,
        });
      }

      if (!room.disconnectTimers) room.disconnectTimers = {};
      const offlineKey: 'white' | 'black' = !isWhiteOnline ? 'white' : 'black';
      room.disconnectTimers[offlineKey] = setTimeout(() => {
        console.log(`⏰ [Tournament Walkover] ${offlinePlayer.username} không vào bàn sau 45s -> Xử thua vắng mặt.`);
        this.handlePlayerResignation(
          offlinePlayer.socketId || '',
          roomId,
          'DISCONNECT',
          offlineKey === 'white' ? 'w' : 'b'
        );
      }, 45000);

      // Tuyệt đối không khởi động đồng hồ chính khi chưa đủ người
      return;
    }

    this.scheduleTimeout(room);
  }

  // Phục hồi các giải đấu dở dang khi Server/PM2 khởi động lại (B-03 / P1-6 Fix)
  public async recoverActiveTournaments(): Promise<void> {
    try {
      const inProgressTournaments = await Tournament.find({ status: 'IN_PROGRESS' });
      const now = Date.now();

      for (const tour of inProgressTournaments) {
        if (this.activeTournamentTimers.has(tour.tournamentId)) {
          continue;
        }

        const latestRound = tour.rounds[tour.rounds.length - 1];
        if (!latestRound || latestRound.matches.length === 0) {
          continue;
        }

        const breakUntilMs = tour.roundBreakUntil ? new Date(tour.roundBreakUntil).getTime() : 0;
        const allDone = latestRound.matches.every((m) => m.status === 'DONE');

        // Nhánh 1: Vòng gần nhất đã hoàn thành hết các trận nhưng chưa kịp tạo vòng mới
        if (allDone) {
          if (breakUntilMs > now) {
            // (a) Đang trong thời gian nghỉ giữa vòng -> lên lịch lại đếm ngược và mở vòng mới
            const delayMs = breakUntilMs - now;
            console.log(`🔄 [Tournament Recovery] Lên lịch lại đếm ngược ${Math.ceil(delayMs / 1000)}s để tạo vòng kế cho giải ${tour.tournamentId}.`);
            this.io.to(`tournament_${tour.tournamentId}`).emit('round_countdown', {
              nextRound: latestRound.roundNumber + 1,
              countdownSeconds: Math.ceil(delayMs / 1000),
              targetTimestamp: breakUntilMs,
              serverTimestamp: now,
            });
            this.scheduleTournamentTimer(tour.tournamentId, delayMs, async () => {
              const freshTour = await Tournament.findOne({ tournamentId: tour.tournamentId });
              if (!freshTour || freshTour.status !== 'IN_PROGRESS') return;
              const adv = await TournamentService.advanceNextRound(freshTour.tournamentId);
              const updatedTour = adv.tournament || freshTour;
              if (updatedTour.status === 'FINISHED') {
                this.io.to(`tournament_${freshTour.tournamentId}`).emit('tournament_finished', {
                  tournament: updatedTour,
                  championId: updatedTour.championId,
                });
                this.io.to(`tournament_${freshTour.tournamentId}`).emit('tournament_updated', {
                  tournament: updatedTour,
                });
                return;
              }
              if (adv.nextRound) {
                this.io.to(`tournament_${freshTour.tournamentId}`).emit('tournament_updated', {
                  tournament: updatedTour,
                });
                this.startPendingOrOrphanedMatches(updatedTour, adv.nextRound.roundNumber, false);
              }
            });
          } else {
            // Hết hạn nghỉ giữa vòng (hoặc không có mốc nghỉ) -> tạo vòng mới và cho thời gian ngắn để client kết nối lại
            console.log(`🔄 [Tournament Recovery] Tiến vòng cho giải ${tour.tournamentId} sau khi server khởi động lại.`);
            await this.advanceAndScheduleNextRound(tour.tournamentId, tour, RECOVERY_RECONNECT_DELAY_MS);
          }
          continue;
        }

        // Nhánh 2: Vòng hiện tại còn trận PENDING hoặc trận PLAYING/Armageddon bị mất RAM
        const hasPending = latestRound.matches.some((m) => m.status === 'PENDING');
        const hasOrphanedPlaying = latestRound.matches.some(
          (m, mIdx) => m.status === 'PLAYING' && !this.hasLiveTournamentRoom(tour.tournamentId, latestRound.roundNumber, mIdx)
        );

        if (!hasPending && !hasOrphanedPlaying) {
          continue;
        }

        // (a) Nếu chỉ có trận PENDING và roundBreakUntil > now -> tôn trọng thời gian đếm ngược còn lại
        // (b) & (c) Nếu đã hết hạn nghỉ / có trận PLAYING mất RAM -> chờ ngắn để socket reconnect rồi mở lại trận
        const delayMs = !hasOrphanedPlaying && hasPending && breakUntilMs > now
          ? breakUntilMs - now
          : RECOVERY_RECONNECT_DELAY_MS;

        console.log(
          `🔄 [Tournament Recovery] Khôi phục vòng ${latestRound.roundNumber} của giải ${tour.tournamentId} sau ${Math.ceil(delayMs / 1000)}s (pending=${hasPending}, orphanedPlaying=${hasOrphanedPlaying}).`
        );
        this.io.to(`tournament_${tour.tournamentId}`).emit('round_countdown', {
          nextRound: latestRound.roundNumber,
          countdownSeconds: Math.ceil(delayMs / 1000),
          targetTimestamp: now + delayMs,
          serverTimestamp: now,
        });

        const roundNumberToRecover = latestRound.roundNumber;
        this.scheduleTournamentTimer(tour.tournamentId, delayMs, async () => {
          const freshTour = await Tournament.findOne({ tournamentId: tour.tournamentId });
          if (!freshTour || freshTour.status !== 'IN_PROGRESS') return;
          this.startPendingOrOrphanedMatches(freshTour, roundNumberToRecover, true);
        });
      }
    } catch (e) {
      console.error('❌ Lỗi khi phục hồi các giải đấu dở dang:', e);
    }
  }

  // Dọn dẹp Tournament Timers khi ứng dụng tắt
  public destroy(): void {
    for (const timer of this.activeTournamentTimers.values()) {
      clearTimeout(timer);
    }
    this.activeTournamentTimers.clear();
  }
}
