import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { Chess } from 'chess.js';
import { connectDB } from '../config/db';
import { User } from '../modules/user/user.model';
import { Match } from '../modules/match/match.model';
import { PuzzleModel } from '../modules/puzzle/puzzle.model';
import { PlayerProfile } from '../modules/ml/profile/player-profile.model';
import { INITIAL_PUZZLES } from '../modules/puzzle/puzzle.service';
import { ensureDemoAccountData, DEMO_EMAIL, DEMO_PASSWORD } from '../modules/auth/demo-seed.service';

dotenv.config();

const seedData = async () => {
  try {
    await connectDB();

    console.log('🧹 Cleaning existing collections...');
    await User.deleteMany({});
    await Match.deleteMany({});
    await PuzzleModel.deleteMany({});
    await PlayerProfile.deleteMany({});

    console.log('🌱 Seeding sample users, puzzles, and matches...');
    const defaultPasswordHash = await bcrypt.hash('admin123', 10);

    await User.create({
      email: 'admin@chess.online',
      username: 'chess_admin',
      name: 'Admin',
      passwordHash: defaultPasswordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=admin',
      eloRating: 2000,
      role: 'ADMIN',
    });

    const player1 = await User.create({
      email: 'magnus@chess.online',
      username: 'Magnus Carlsen',
      name: 'Magnus Carlsen',
      passwordHash: defaultPasswordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=magnus',
      eloRating: 2882,
      wins: 45,
      losses: 5,
      draws: 10,
      totalGames: 60,
    });

    const player2 = await User.create({
      email: 'hikaru@chess.online',
      username: 'Hikaru Nakamura',
      name: 'Hikaru Nakamura',
      passwordHash: defaultPasswordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=hikaru',
      eloRating: 2875,
      wins: 40,
      losses: 8,
      draws: 12,
      totalGames: 60,
    });

    const sampleMoves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'];
    const chess = new Chess();
    sampleMoves.forEach((m) => chess.move(m));

    await Match.create({
      whitePlayer: player1._id,
      blackPlayer: player2._id,
      whiteUserId: player1._id.toString(),
      blackUserId: player2._id.toString(),
      whiteUsername: player1.username,
      blackUsername: player2.username,
      gameMode: 'PVP_RATED',
      winnerColor: 'w',
      endReason: 'RESIGNED',
      isRated: true,
      moves: sampleMoves,
      pgn: chess.pgn(),
      finalFen: chess.fen(),
      movesCount: sampleMoves.length,
      startedAt: new Date(Date.now() - 10 * 60 * 1000),
      endedAt: new Date(),
    });

    await PuzzleModel.insertMany(INITIAL_PUZZLES);
    await ensureDemoAccountData();

    console.log('✅ Seed completed successfully!');
    console.log(`👤 Demo account ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed error:', error);
    process.exit(1);
  }
};

seedData();
