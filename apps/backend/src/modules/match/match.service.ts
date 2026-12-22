import mongoose from 'mongoose';
import { Match, IMatch, MoveTelemetry, PlayerFeatureVector } from './match.model';
import { User } from '../user/user.model';
import { PlayerProfileService } from '../ml/profile/player-profile.service';

export interface CreateMatchInput {
  whiteUserId: string;
  blackUserId: string;
  whiteUsername: string;
  blackUsername: string;
  roomId?: string;
  gameMode: 'PV_AI' | 'PVP_RATED' | 'PVP_CUSTOM' | 'TOURNAMENT';
  aiDifficulty?: number;
  winnerColor: 'w' | 'b' | 'draw';
  endReason: 'CHECKMATE' | 'TIMEOUT' | 'RESIGNED' | 'ABANDONED' | 'DRAW';
  isRated: boolean;
  isArmageddon?: boolean;
  tournamentWinnerId?: string;
  tournamentId?: string;
  tournamentRound?: number;
  tournamentMatchIndex?: number;
  whiteEloDelta?: number;
  blackEloDelta?: number;
  whiteOldElo?: number;
  blackOldElo?: number;
  moves: string[];
  moveTelemetry?: MoveTelemetry[];
  pgn: string;
  finalFen: string;
  movesCount: number;
  timeControl?: {
    initialSeconds: number;
    incrementSeconds: number;
  };
  startedAt: Date;
  endedAt?: Date;
}

export interface HistoryResult {
  matches: IMatch[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class MatchService {
  /**
   * Lưu trữ ván cờ vào MongoDB Atlas khi kết thúc trận kèm dữ liệu viễn trắc MoveTelemetry
   */
  public static async saveMatch(data: CreateMatchInput): Promise<IMatch> {
    try {
      // Cố gắng liên kết với ObjectId của User trong MongoDB nếu tồn tại
      let whiteObjectId: mongoose.Types.ObjectId | undefined;
      let blackObjectId: mongoose.Types.ObjectId | undefined;

      if (mongoose.Types.ObjectId.isValid(data.whiteUserId)) {
        whiteObjectId = new mongoose.Types.ObjectId(data.whiteUserId);
      } else {
        const whiteUser = await User.findOne({ username: data.whiteUsername });
        if (whiteUser) whiteObjectId = whiteUser._id as mongoose.Types.ObjectId;
      }

      if (mongoose.Types.ObjectId.isValid(data.blackUserId)) {
        blackObjectId = new mongoose.Types.ObjectId(data.blackUserId);
      } else {
        const blackUser = await User.findOne({ username: data.blackUsername });
        if (blackUser) blackObjectId = blackUser._id as mongoose.Types.ObjectId;
      }

      const match = await Match.create({
        ...data,
        whitePlayer: whiteObjectId,
        blackPlayer: blackObjectId,
        moveTelemetry: data.moveTelemetry || [],
        analysis: {
          status: 'NOT_ANALYZED',
          featureVersion: 'feature-v1',
          source: 'SERVER',
        },
        timeControl: data.timeControl || { initialSeconds: 600, incrementSeconds: 0 },
        endedAt: data.endedAt || new Date(),
      });

      console.log(`💾 [MatchService] Đã lưu ván đấu ${match._id} (${data.gameMode}) kèm ${data.moveTelemetry?.length || 0} telemetry vào CSDL.`);
      return match;
    } catch (error) {
      console.error('❌ [MatchService] Lỗi lưu trữ ván đấu:', error);
      throw error;
    }
  }

  /**
   * Lấy danh sách lịch sử thi đấu của một kỳ thủ kèm phân trang
   */
  public static async getUserHistory(
    userIdOrUsername: string,
    page: number = 1,
    limit: number = 20
  ): Promise<HistoryResult> {
    const pageNum = Math.max(1, page);
    const limitNum = Math.min(100, Math.max(1, limit));
    const skip = (pageNum - 1) * limitNum;

    const userFilter: any[] = [
      { whiteUserId: userIdOrUsername },
      { blackUserId: userIdOrUsername },
      { whiteUsername: userIdOrUsername },
      { blackUsername: userIdOrUsername },
    ];

    if (mongoose.Types.ObjectId.isValid(userIdOrUsername)) {
      const objId = new mongoose.Types.ObjectId(userIdOrUsername);
      userFilter.push({ whitePlayer: objId }, { blackPlayer: objId });
    }

    const query = {
      $or: userFilter,
      gameMode: { $ne: 'TOURNAMENT' },
      tournamentId: { $in: [null, undefined] },
    };

    const [matches, total] = await Promise.all([
      Match.find(query)
        .sort({ endedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Match.countDocuments(query),
    ]);

    return {
      matches: matches as unknown as IMatch[],
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  }

  /**
   * Lấy chi tiết một ván đấu theo ID (kiểm tra quyền truy cập nếu cung cấp requestingUserId)
   */
  public static async getMatchById(
    matchId: string,
    requestingUserId?: string,
    requestingUserRole?: string
  ): Promise<IMatch | null> {
    if (!mongoose.Types.ObjectId.isValid(matchId)) return null;

    const match = await Match.findById(matchId).lean() as unknown as IMatch | null;
    if (!match) return null;

    // Quản trị viên (Admin) hoặc các ván đấu thuộc giải đấu (TOURNAMENT) có quyền xem công khai
    if (requestingUserRole === 'ADMIN' || match.gameMode === 'TOURNAMENT') {
      return match;
    }

    // Với các ván đấu riêng tư (PVP_RATED, PVP_CUSTOM, PV_AI): Bắt buộc phải đăng nhập
    if (!requestingUserId) {
      throw { statusCode: 401, message: 'Yêu cầu đăng nhập để xem ván đấu riêng tư này' };
    }

    const isParticipant =
      match.whiteUserId === requestingUserId ||
      match.blackUserId === requestingUserId ||
      match.whiteUsername === requestingUserId ||
      match.blackUsername === requestingUserId ||
      (match.whitePlayer && match.whitePlayer.toString() === requestingUserId) ||
      (match.blackPlayer && match.blackPlayer.toString() === requestingUserId);

    if (!isParticipant) {
      throw { statusCode: 403, message: 'Bạn không có quyền truy cập ván đấu này' };
    }

    return match;
  }

  /**
   * Lấy danh sách các ván đấu thuộc về một giải đấu cụ thể
   */
  public static async getMatchesByTournament(tournamentId: string): Promise<IMatch[]> {
    const matches = await Match.find({ tournamentId })
      .sort({ tournamentRound: 1, tournamentMatchIndex: 1, createdAt: 1 })
      .lean();
    return matches as unknown as IMatch[];
  }

  /**
   * Lấy các ván đấu của một người chơi trong một giải đấu cụ thể
   */
  public static async getTournamentMatchesByUser(
    tournamentId: string,
    userId: string
  ): Promise<IMatch[]> {
    const matches = await Match.find({
      tournamentId,
      $or: [{ whiteUserId: userId }, { blackUserId: userId }],
    })
      .sort({ tournamentRound: 1, createdAt: 1 })
      .lean();
    return matches as unknown as IMatch[];
  }

  /**
   * Kiểm tra và làm sạch dữ liệu phân tích gửi từ client trước khi lưu MongoDB
   */
  public static validateAnalysisPayload(
    analysisData: any,
    maxMoveClassifications: number = 400
  ): {
    featureVersion: string;
    whiteAccuracy: number;
    blackAccuracy: number;
    whiteAvgCpl: number;
    blackAvgCpl: number;
    whiteFeatures?: PlayerFeatureVector;
    blackFeatures?: PlayerFeatureVector;
    moveClassifications: Array<{
      ply: number;
      san: string;
      classification: string;
      eval?: number;
      bestMoveSan?: string;
    }>;
  } {
    if (!analysisData || typeof analysisData !== 'object' || Array.isArray(analysisData)) {
      throw { statusCode: 400, message: 'Dữ liệu phân tích không hợp lệ' };
    }

    const toFiniteInRange = (val: unknown, min: number, max: number, fieldName: string): number => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < min || num > max) {
        throw { statusCode: 400, message: `Trường ${fieldName} không hợp lệ` };
      }
      return num;
    };

    const sanitizeFeatures = (raw: any): PlayerFeatureVector | undefined => {
      if (raw === undefined || raw === null) return undefined;
      if (typeof raw !== 'object' || Array.isArray(raw)) {
        throw { statusCode: 400, message: 'Vector đặc trưng kỳ thủ không hợp lệ' };
      }
      return {
        openingCpl: toFiniteInRange(raw.openingCpl ?? 0, 0, 10000, 'openingCpl'),
        middlegameCpl: toFiniteInRange(raw.middlegameCpl ?? 0, 0, 10000, 'middlegameCpl'),
        endgameCpl: toFiniteInRange(raw.endgameCpl ?? 0, 0, 10000, 'endgameCpl'),
        openingBlunderRate: toFiniteInRange(raw.openingBlunderRate ?? 0, 0, 1, 'openingBlunderRate'),
        middlegameBlunderRate: toFiniteInRange(raw.middlegameBlunderRate ?? 0, 0, 1, 'middlegameBlunderRate'),
        endgameBlunderRate: toFiniteInRange(raw.endgameBlunderRate ?? 0, 0, 1, 'endgameBlunderRate'),
        timePressureBlunderRate: toFiniteInRange(raw.timePressureBlunderRate ?? 0, 0, 1, 'timePressureBlunderRate'),
        averageThinkingTimeMs: toFiniteInRange(raw.averageThinkingTimeMs ?? 0, 0, 3_600_000, 'averageThinkingTimeMs'),
      };
    };

    const whiteAccuracy = toFiniteInRange(analysisData.whiteAccuracy, 0, 100, 'whiteAccuracy');
    const blackAccuracy = toFiniteInRange(analysisData.blackAccuracy, 0, 100, 'blackAccuracy');
    const whiteAvgCpl = toFiniteInRange(analysisData.whiteAvgCpl ?? 0, 0, 10000, 'whiteAvgCpl');
    const blackAvgCpl = toFiniteInRange(analysisData.blackAvgCpl ?? 0, 0, 10000, 'blackAvgCpl');

    const allowedClassifications = new Set([
      'BEST',
      'EXCELLENT',
      'GOOD',
      'INACCURACY',
      'MISTAKE',
      'BLUNDER',
      'BOOK',
      'BRILLIANT',
      'GREAT',
      'FORCED',
      'MISS',
    ]);

    const rawMoves = analysisData.moveClassifications ?? [];
    if (!Array.isArray(rawMoves) || rawMoves.length > maxMoveClassifications) {
      throw {
        statusCode: 400,
        message: `Danh sách moveClassifications không hợp lệ (tối đa ${maxMoveClassifications} nước)`,
      };
    }

    const moveClassifications = rawMoves.map((item: any, idx: number) => {
      if (!item || typeof item !== 'object') {
        throw { statusCode: 400, message: `Phần tử moveClassifications[${idx}] không hợp lệ` };
      }
      const ply = Number(item.ply);
      if (!Number.isInteger(ply) || ply < 1 || ply > maxMoveClassifications) {
        throw { statusCode: 400, message: `Số thứ tự ply tại moveClassifications[${idx}] không hợp lệ` };
      }
      const san = typeof item.san === 'string' ? item.san.trim().slice(0, 16) : '';
      if (!san) {
        throw { statusCode: 400, message: `Ký hiệu SAN tại moveClassifications[${idx}] không hợp lệ` };
      }
      const classification =
        typeof item.classification === 'string' && allowedClassifications.has(item.classification)
          ? item.classification
          : 'GOOD';
      const evalScore =
        item.eval === undefined || item.eval === null
          ? undefined
          : toFiniteInRange(item.eval, -100000, 100000, `moveClassifications[${idx}].eval`);
      const bestMoveSan =
        typeof item.bestMoveSan === 'string' ? item.bestMoveSan.trim().slice(0, 16) : undefined;

      return { ply, san, classification, eval: evalScore, bestMoveSan };
    });

    const featureVersion =
      typeof analysisData.featureVersion === 'string'
        ? analysisData.featureVersion.trim().slice(0, 32) || 'feature-v1'
        : 'feature-v1';

    return {
      featureVersion,
      whiteAccuracy,
      blackAccuracy,
      whiteAvgCpl,
      blackAvgCpl,
      whiteFeatures: sanitizeFeatures(analysisData.whiteFeatures),
      blackFeatures: sanitizeFeatures(analysisData.blackFeatures),
      moveClassifications,
    };
  }

  /**
   * Lưu hoặc cập nhật kết quả phân tích ván đấu (Ownership Check + Validation + Atomic CAS)
   */
  public static async saveMatchAnalysis(
    matchIdOrRoomId: string,
    analysisData: any,
    requestingUserId?: string,
    requestingUserRole?: string
  ): Promise<IMatch | null> {
    if (!matchIdOrRoomId) return null;
    if (!requestingUserId) {
      throw { statusCode: 401, message: 'Yêu cầu đăng nhập để lưu phân tích ván đấu' };
    }

    let existing = null;
    if (mongoose.Types.ObjectId.isValid(matchIdOrRoomId)) {
      existing = await Match.findById(matchIdOrRoomId);
    }
    if (!existing) {
      existing = await Match.findOne({ roomId: matchIdOrRoomId });
    }
    if (!existing) return null;

    // Kiểm tra quyền sở hữu: chỉ 2 kỳ thủ trong trận (hoặc ADMIN) mới được lưu phân tích
    const isParticipant =
      existing.whiteUserId === requestingUserId ||
      existing.blackUserId === requestingUserId ||
      (existing.whitePlayer && existing.whitePlayer.toString() === requestingUserId) ||
      (existing.blackPlayer && existing.blackPlayer.toString() === requestingUserId);

    if (requestingUserRole !== 'ADMIN' && !isParticipant) {
      throw { statusCode: 403, message: 'Bạn không có quyền lưu phân tích cho ván đấu này' };
    }

    const maxMoves = Math.max((existing.movesCount || 0) + 2, 400);
    const sanitized = this.validateAnalysisPayload(analysisData, maxMoves);

    // Idempotent check nhanh trước khi ghi
    if (existing.analysis?.analyzedAt && existing.analysis.status === 'ANALYZED') {
      return existing;
    }

    // Atomic CAS: chỉ cập nhật khi analysis.status chưa phải ANALYZED để tránh race condition
    const updated = await Match.findOneAndUpdate(
      {
        _id: existing._id,
        'analysis.status': { $ne: 'ANALYZED' },
      },
      {
        $set: {
          analysis: {
            status: 'ANALYZED',
            featureVersion: sanitized.featureVersion,
            source: 'CLIENT_CACHE',
            whiteAccuracy: sanitized.whiteAccuracy,
            blackAccuracy: sanitized.blackAccuracy,
            whiteAvgCpl: sanitized.whiteAvgCpl,
            blackAvgCpl: sanitized.blackAvgCpl,
            whiteFeatures: sanitized.whiteFeatures,
            blackFeatures: sanitized.blackFeatures,
            moveClassifications: sanitized.moveClassifications,
            analyzedAt: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      // Request khác đã ghi ANALYZED trước đó -> trả về bản ghi hiện tại mà không trigger ML lặp lại
      return (await Match.findById(existing._id)) || existing;
    }

    // Kích hoạt cập nhật hồ sơ kỳ thủ ngầm không đồng bộ (Fire-and-forget background task)
    if (existing.whiteUserId && !existing.whiteUserId.startsWith('guest_')) {
      PlayerProfileService.aggregateAndSaveProfile(existing.whiteUserId).catch((e) =>
        console.warn('Lỗi cập nhật ngầm profile kỳ thủ Trắng:', e)
      );
    }
    if (existing.blackUserId && !existing.blackUserId.startsWith('guest_')) {
      PlayerProfileService.aggregateAndSaveProfile(existing.blackUserId).catch((e) =>
        console.warn('Lỗi cập nhật ngầm profile kỳ thủ Đen:', e)
      );
    }

    return updated;
  }
}
