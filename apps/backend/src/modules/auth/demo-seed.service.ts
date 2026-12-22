import bcrypt from 'bcryptjs';
import { Chess } from 'chess.js';
import { User, IUser } from '../user/user.model';
import { Match, IMatch, PlayerFeatureVector } from '../match/match.model';
import { PuzzleModel, IPuzzle } from '../puzzle/puzzle.model';
import { INITIAL_PUZZLES } from '../puzzle/puzzle.service';
import { PlayerProfile } from '../ml/profile/player-profile.model';
import { MLModelService } from '../ml/model/ml-model.service';
import { WeaknessAnalyzer } from '../ml/profile/weakness-analyzer';

export const DEMO_EMAIL = 'demo@chess-online.dev';
export const DEMO_PASSWORD = 'DemoChess2026!';

interface SampleGameSpec {
  opponentName: string;
  opponentElo: number;
  demoIsWhite: boolean;
  winnerColor: 'w' | 'b' | 'draw';
  endReason: 'CHECKMATE' | 'RESIGNED' | 'DRAW' | 'TIMEOUT';
  moves: string[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAvgCpl: number;
  blackAvgCpl: number;
  demoFeatures: PlayerFeatureVector;
  daysAgo: number;
}

const SAMPLE_GAMES: SampleGameSpec[] = [
  {
    opponentName: 'Alex_Tactician',
    opponentElo: 1510,
    demoIsWhite: true,
    winnerColor: 'w',
    endReason: 'CHECKMATE',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Bxd2+', 'Nbxd2', 'd5', 'exd5', 'Nxd5', 'Qb3', 'Nce7', 'O-O', 'O-O'],
    whiteAccuracy: 91.4,
    blackAccuracy: 78.2,
    whiteAvgCpl: 18,
    blackAvgCpl: 44,
    demoFeatures: {
      openingCpl: 14,
      middlegameCpl: 22,
      endgameCpl: 48,
      openingBlunderRate: 0.0,
      middlegameBlunderRate: 0.05,
      endgameBlunderRate: 0.14,
      timePressureBlunderRate: 0.16,
      averageThinkingTimeMs: 4200,
    },
    daysAgo: 6,
  },
  {
    opponentName: 'Minh_Endgame',
    opponentElo: 1565,
    demoIsWhite: false,
    winnerColor: 'w',
    endReason: 'RESIGNED',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O', 'Nc6', 'a3', 'Bxc3', 'bxc3', 'dxc4', 'Bxc4', 'Qc7'],
    whiteAccuracy: 88.6,
    blackAccuracy: 74.5,
    whiteAvgCpl: 24,
    blackAvgCpl: 52,
    demoFeatures: {
      openingCpl: 19,
      middlegameCpl: 38,
      endgameCpl: 82,
      openingBlunderRate: 0.02,
      middlegameBlunderRate: 0.08,
      endgameBlunderRate: 0.24,
      timePressureBlunderRate: 0.26,
      averageThinkingTimeMs: 3900,
    },
    daysAgo: 5,
  },
  {
    opponentName: 'Lina_Sicilian',
    opponentElo: 1495,
    demoIsWhite: true,
    winnerColor: 'w',
    endReason: 'RESIGNED',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7', 'Qd2', 'O-O', 'O-O-O', 'Nbd7'],
    whiteAccuracy: 89.2,
    blackAccuracy: 80.1,
    whiteAvgCpl: 21,
    blackAvgCpl: 39,
    demoFeatures: {
      openingCpl: 15,
      middlegameCpl: 27,
      endgameCpl: 66,
      openingBlunderRate: 0.01,
      middlegameBlunderRate: 0.06,
      endgameBlunderRate: 0.19,
      timePressureBlunderRate: 0.21,
      averageThinkingTimeMs: 4600,
    },
    daysAgo: 4,
  },
  {
    opponentName: 'Khang_Blitz',
    opponentElo: 1550,
    demoIsWhite: false,
    winnerColor: 'draw',
    endReason: 'DRAW',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5', 'Bc2', 'c5'],
    whiteAccuracy: 86.0,
    blackAccuracy: 85.4,
    whiteAvgCpl: 26,
    blackAvgCpl: 28,
    demoFeatures: {
      openingCpl: 16,
      middlegameCpl: 29,
      endgameCpl: 58,
      openingBlunderRate: 0.01,
      middlegameBlunderRate: 0.07,
      endgameBlunderRate: 0.17,
      timePressureBlunderRate: 0.18,
      averageThinkingTimeMs: 5100,
    },
    daysAgo: 3,
  },
  {
    opponentName: 'Sofia_QueensGambit',
    opponentElo: 1580,
    demoIsWhite: true,
    winnerColor: 'w',
    endReason: 'TIMEOUT',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6', 'cxd5', 'Nxd5', 'Bxe7', 'Qxe7', 'Nxd5', 'exd5'],
    whiteAccuracy: 90.1,
    blackAccuracy: 82.0,
    whiteAvgCpl: 19,
    blackAvgCpl: 35,
    demoFeatures: {
      openingCpl: 13,
      middlegameCpl: 25,
      endgameCpl: 72,
      openingBlunderRate: 0.0,
      middlegameBlunderRate: 0.05,
      endgameBlunderRate: 0.22,
      timePressureBlunderRate: 0.24,
      averageThinkingTimeMs: 4100,
    },
    daysAgo: 2,
  },
  {
    opponentName: 'David_CaroKann',
    opponentElo: 1525,
    demoIsWhite: false,
    winnerColor: 'b',
    endReason: 'RESIGNED',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3', 'e6'],
    whiteAccuracy: 79.4,
    blackAccuracy: 88.9,
    whiteAvgCpl: 41,
    blackAvgCpl: 22,
    demoFeatures: {
      openingCpl: 17,
      middlegameCpl: 31,
      endgameCpl: 69,
      openingBlunderRate: 0.02,
      middlegameBlunderRate: 0.06,
      endgameBlunderRate: 0.2,
      timePressureBlunderRate: 0.19,
      averageThinkingTimeMs: 4400,
    },
    daysAgo: 1,
  },
];

function buildValidPgnAndFen(moves: string[]): { pgn: string; finalFen: string } {
  const chess = new Chess();
  for (const san of moves) {
    chess.move(san);
  }
  return { pgn: chess.pgn(), finalFen: chess.fen() };
}

let demoSeedInFlight: Promise<IUser> | null = null;

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const mongoErr = err as { code?: number; writeErrors?: Array<{ code?: number }> };
  if (mongoErr.code === 11000) return true;
  return (
    Array.isArray(mongoErr.writeErrors) &&
    mongoErr.writeErrors.length > 0 &&
    mongoErr.writeErrors.every((e) => e?.code === 11000)
  );
}

export function ensureDemoAccountData(): Promise<IUser> {
  if (!demoSeedInFlight) {
    demoSeedInFlight = runEnsureDemoAccountData().finally(() => {
      demoSeedInFlight = null;
    });
  }
  return demoSeedInFlight;
}

async function runEnsureDemoAccountData(): Promise<IUser> {
  // Ensure tactical puzzles exist so adaptive recommendations work on a fresh database
  const puzzleCount = await PuzzleModel.countDocuments();
  if (puzzleCount < INITIAL_PUZZLES.length) {
    try {
      await PuzzleModel.bulkWrite(
        INITIAL_PUZZLES.map((puzzle) => ({
          updateOne: {
            filter: { puzzleId: puzzle.puzzleId },
            update: {
              $setOnInsert: {
                ...puzzle,
                difficulty: puzzle.difficulty as IPuzzle['difficulty'],
                turn: puzzle.turn as IPuzzle['turn'],
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
    }
  }

  const normalizedDemoEmail = DEMO_EMAIL.trim().toLowerCase();
  let demoUser = await User.findOne({ email: normalizedDemoEmail });
  if (!demoUser) {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    try {
      demoUser = await User.findOneAndUpdate(
        { email: normalizedDemoEmail },
        {
          $setOnInsert: {
            email: normalizedDemoEmail,
            name: 'Demo Grandmaster',
            username: 'Demo Grandmaster',
            passwordHash,
            avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=demo-grandmaster',
            eloRating: 1540,
            wins: 8,
            losses: 3,
            draws: 1,
            totalGames: 12,
            role: 'USER',
          },
        },
        { upsert: true, new: true }
      );
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      demoUser = await User.findOne({ email: normalizedDemoEmail });
    }
  }

  if (!demoUser) {
    throw new Error('Không thể khởi tạo tài khoản Demo');
  }

  const resolvedDemoUser: IUser = demoUser;
  const demoUserId = resolvedDemoUser._id.toString();
  const existingMatches = await Match.countDocuments({
    $or: [{ whiteUserId: demoUserId }, { blackUserId: demoUserId }],
  });

  if (existingMatches === 0) {
    const ops = SAMPLE_GAMES.map((g, idx) => {
      const { pgn, finalFen } = buildValidPgnAndFen(g.moves);
      const startedAt = new Date(Date.now() - g.daysAgo * 24 * 60 * 60 * 1000);
      const endedAt = new Date(startedAt.getTime() + 9 * 60 * 1000);
      const oppFeatures: PlayerFeatureVector = {
        openingCpl: 26,
        middlegameCpl: 41,
        endgameCpl: 49,
        openingBlunderRate: 0.04,
        middlegameBlunderRate: 0.11,
        endgameBlunderRate: 0.13,
        timePressureBlunderRate: 0.15,
        averageThinkingTimeMs: 5300,
      };

      const moveClassifications = g.moves.map((san, moveIdx) => ({
        ply: moveIdx + 1,
        san,
        classification: moveIdx % 7 === 6 ? 'INACCURACY' : moveIdx % 3 === 0 ? 'BEST' : 'GOOD',
        eval: (moveIdx % 2 === 0 ? 1 : -1) * (20 + (idx + 1) * 10),
        bestMoveSan: san,
      }));

      const roomId = `demo_sample_${demoUserId}_${idx}`;
      const matchDoc: Partial<IMatch> = {
        roomId,
        whiteUserId: g.demoIsWhite ? demoUserId : `demo_opp_${idx}`,
        blackUserId: !g.demoIsWhite ? demoUserId : `demo_opp_${idx}`,
        whiteUsername: g.demoIsWhite ? resolvedDemoUser.username : g.opponentName,
        blackUsername: !g.demoIsWhite ? resolvedDemoUser.username : g.opponentName,
        gameMode: 'PVP_RATED',
        winnerColor: g.winnerColor,
        endReason: g.endReason,
        isRated: true,
        whiteOldElo: g.demoIsWhite ? 1525 + idx * 3 : g.opponentElo,
        blackOldElo: !g.demoIsWhite ? 1525 + idx * 3 : g.opponentElo,
        whiteEloDelta: g.winnerColor === 'w' ? 14 : g.winnerColor === 'b' ? -14 : 0,
        blackEloDelta: g.winnerColor === 'b' ? 14 : g.winnerColor === 'w' ? -14 : 0,
        moves: g.moves,
        pgn,
        finalFen,
        movesCount: g.moves.length,
        timeControl: { initialSeconds: 600, incrementSeconds: 0 },
        analysis: {
          status: 'ANALYZED',
          featureVersion: 'feature-v1',
          source: 'SERVER',
          whiteAccuracy: g.whiteAccuracy,
          blackAccuracy: g.blackAccuracy,
          whiteAvgCpl: g.whiteAvgCpl,
          blackAvgCpl: g.blackAvgCpl,
          whiteFeatures: g.demoIsWhite ? g.demoFeatures : oppFeatures,
          blackFeatures: !g.demoIsWhite ? g.demoFeatures : oppFeatures,
          moveClassifications,
          analyzedAt: endedAt,
        },
        startedAt,
        endedAt,
      };
      if (g.demoIsWhite) {
        matchDoc.whitePlayer = resolvedDemoUser._id;
      } else {
        matchDoc.blackPlayer = resolvedDemoUser._id;
      }

      return {
        updateOne: {
          filter: { roomId },
          update: { $setOnInsert: matchDoc },
          upsert: true,
        },
      };
    });

    // shortcut: demo match idempotency uses deterministic roomId + in-flight singleton lock; add sparse unique index on roomId if scaling multi-instance on empty DB
    await Match.bulkWrite(ops, { ordered: false });
  }

  // Ensure a STABLE ML PlayerProfile exists for immediate 8-axis radar showcase
  const existingProfile = await PlayerProfile.findOne({ userId: demoUserId });
  if (!existingProfile) {
    const avgVector: PlayerFeatureVector = {
      openingCpl: 15.7,
      middlegameCpl: 28.7,
      endgameCpl: 65.8,
      openingBlunderRate: 0.01,
      middlegameBlunderRate: 0.06,
      endgameBlunderRate: 0.19,
      timePressureBlunderRate: 0.21,
      averageThinkingTimeMs: 4380,
    };

    const prediction = await MLModelService.predictPlayerStyle(avgVector);
    const weakness = WeaknessAnalyzer.analyzeWeakness(avgVector);

    try {
      await PlayerProfile.findOneAndUpdate(
        { userId: demoUserId },
        {
          $setOnInsert: {
            userId: demoUserId,
            user: resolvedDemoUser._id,
            username: resolvedDemoUser.username,
            gamesAnalyzed: SAMPLE_GAMES.length,
            movesAnalyzed: SAMPLE_GAMES.reduce((acc, g) => acc + Math.ceil(g.moves.length / 2), 0),
            featureVector: avgVector,
            reliabilityStatus: 'STABLE',
            profileWindow: {
              games: SAMPLE_GAMES.length,
              from: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
              to: new Date(),
            },
            clusterId: prediction.clusterId,
            clusterLabel: prediction.clusterLabel,
            similarityScore: prediction.similarityScore,
            weakestPhase: weakness.weakestPhase,
            weaknessScore: weakness.weaknessScore,
            modelVersion: 'kmeans-v1',
            featureVersion: 'feature-v1',
          },
        },
        { upsert: true, new: true }
      );
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
    }
  }

  return resolvedDemoUser;
}
