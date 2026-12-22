import React, { useState, useEffect } from 'react';
import { Chess, Square } from 'chess.js';
import { PUZZLES_DATA, PuzzleData } from '../data/puzzles';
import { ChessBoardComponent } from './ChessBoard';
import { PlayerCard } from './PlayerCard';
import { sounds } from '../utils/soundEffects';
import { Puzzle, Lightbulb, RotateCcw, ArrowRight, CheckCircle2, XCircle, Cloud } from 'lucide-react';
import { getApiUrl } from '../utils/apiUrl';

const API_BASE_URL = getApiUrl();

export const PuzzleView: React.FC = () => {
  const [puzzlesList, setPuzzlesList] = useState<PuzzleData[]>(PUZZLES_DATA);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isCloudLoaded, setIsCloudLoaded] = useState(false);

  const puzzle: PuzzleData = puzzlesList[currentIndex] || PUZZLES_DATA[0];

  const [game, setGame] = useState(() => new Chess(puzzle.fen));
  const [fen, setFen] = useState(puzzle.fen);
  const [status, setStatus] = useState<'IDLE' | 'SOLVED' | 'FAILED'>('IDLE');
  const [showHint, setShowHint] = useState(false);
  const [moveStep, setMoveStep] = useState(0);

  // 1. Tải dữ liệu Cờ Thế từ CSDL Cloud MongoDB Atlas qua REST API
  useEffect(() => {
    const fetchPuzzlesFromMongoDB = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/puzzles`);
        const json = await res.json();

        if (json.success && json.data && json.data.length > 0) {
          console.log('🍃 [MongoDB Atlas Cloud] Đã tải thành công bộ Cờ thế từ MongoDB:', json.data.length, 'bài tập');
          setPuzzlesList(json.data);
          setIsCloudLoaded(true);
        }
      } catch (err) {
        console.warn('⚠️ Không thể kết nối API Backend MongoDB. Sử dụng bộ nhớ đệm Frontend.');
      }
    };

    fetchPuzzlesFromMongoDB();
  }, []);

  // 2. Khi chuyển bài tập mới
  useEffect(() => {
    if (puzzle && puzzle.fen) {
      const newGame = new Chess(puzzle.fen);
      setGame(newGame);
      setFen(puzzle.fen);
      setStatus('IDLE');
      setShowHint(false);
      setMoveStep(0);
    }
  }, [currentIndex, puzzle]);

  // Xử lý khi người chơi thả quân cờ giải đố
  const handlePieceDrop = (from: Square, to: Square): boolean => {
    if (status !== 'IDLE' || !puzzle) return false;

    const expectedMove = puzzle.solution[moveStep];
    const isCorrect = expectedMove && from === expectedMove.from && to === expectedMove.to;

    if (isCorrect) {
      try {
        const move = game.move({ from, to, promotion: expectedMove.promotion || 'q' });
        if (move) {
          const newFen = game.fen();
          setFen(newFen);

          const nextStep = moveStep + 1;
          setMoveStep(nextStep);

          if (nextStep >= puzzle.solution.length) {
            setStatus('SOLVED');
            sounds.playGameEndWin();
          } else {
            sounds.playMove();
          }
          return true;
        }
      } catch (err) {
        return false;
      }
    } else {
      setStatus('FAILED');
      sounds.playInvalid();
      return false;
    }

    return false;
  };

  // Reset bài tập hiện tại
  const handleRetry = () => {
    if (puzzle && puzzle.fen) {
      const resetG = new Chess(puzzle.fen);
      setGame(resetG);
      setFen(puzzle.fen);
      setStatus('IDLE');
      setShowHint(false);
      setMoveStep(0);
    }
  };

  // Sang bài tiếp theo
  const handleNextPuzzle = () => {
    if (currentIndex < puzzlesList.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  if (!puzzle) return null;

  return (
    <div className="w-full h-full max-w-7xl mx-auto flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 items-center justify-center select-none">
      
      {/* CỘT TRÁI (8/12 Cols): Bàn cờ & Player Cards Chuẩn Giao diện */}
      <div className="lg:col-span-8 flex flex-col items-center justify-between h-full py-1">
        {/* Card ĐỐI THỦ */}
        <PlayerCard
          isAi={true}
          name={puzzle.turn === 'w' ? 'Quân Đen (Đối thủ)' : 'Quân Trắng (Đối thủ)'}
          subText={`Thế cờ Puzzle #${currentIndex + 1}`}
          color={puzzle.turn === 'w' ? 'b' : 'w'}
          gameStatus="IN_PROGRESS"
        />

        {/* Bàn cờ Cờ vua */}
        <ChessBoardComponent
          game={game}
          fen={fen}
          playerColor={puzzle.turn}
          onPieceDrop={handlePieceDrop}
          disabled={status !== 'IDLE'}
        />

        {/* Card BẢN THÂN */}
        <PlayerCard
          isAi={false}
          name={puzzle.turn === 'w' ? 'Bạn (Cầm quân Trắng)' : 'Bạn (Cầm quân Đen)'}
          subText={`Lượt tìm nước cờ giải đố`}
          color={puzzle.turn}
          gameStatus="IN_PROGRESS"
        />
      </div>

      {/* CỘT PHẢI (4/12 Cols): Bảng Điều Khiển & Thông Tin Bài Tập */}
      <div className="lg:col-span-4 flex flex-col gap-3 h-full max-h-[calc(100vh-40px)] justify-between">
        <div className="flex flex-col gap-3 h-full justify-between">
          
          {/* Top Bar: Thẻ Tiêu đề & Cấp độ */}
          <div className="p-3.5 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex items-center justify-between shadow-sm shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft-bg)] border border-[var(--accent-soft-border)] flex items-center justify-center text-[var(--accent-soft-text)]">
                <Puzzle className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] font-bold text-[var(--accent-soft-text)] uppercase tracking-wider flex items-center gap-1.5">
                  <span>Bài tập #{currentIndex + 1} / {puzzlesList.length}</span>
                  {isCloudLoaded && (
                    <span className="text-[10px] text-[var(--accent-primary)] flex items-center gap-0.5">
                      <Cloud className="w-3 h-3" /> MongoDB
                    </span>
                  )}
                </span>
                <h1 className="text-[21px] font-extrabold text-[var(--text-primary)] leading-tight tracking-tight mt-0.5">
                  {puzzle.title}
                </h1>
              </div>
            </div>

            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
              puzzle.difficulty === 'Dễ'
                ? 'bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] border-[var(--accent-soft-border)]'
                : puzzle.difficulty === 'Trung bình'
                ? 'bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border-[var(--accent-gold-border)]'
                : 'bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger-border)]'
            }`}>
              {puzzle.rating} Elo
            </span>
          </div>

          {/* Khung Thông Tin & Mô Tả Bài Tập */}
          <div className="p-4 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex flex-col gap-3 shadow-sm shrink-0">
            <div className="border-b border-[var(--border-subtle)] pb-2.5">
              <h2 className="font-bold text-xs text-[var(--text-primary)] mb-1">Mô tả nhiệm vụ</h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{puzzle.description}</p>
            </div>

            {/* Trạng thái Giải Đố (flat inline banner, no nested card) */}
            <div>
              {status === 'IDLE' && (
                <p className="py-2 px-3 rounded-lg bg-[var(--bg-elevated)] text-center text-xs leading-relaxed font-medium text-[var(--text-secondary)]">
                  Lượt đi của quân <strong className="text-[var(--text-primary)]">{puzzle.turn === 'w' ? 'Trắng' : 'Đen'}</strong>. Hãy tìm nước đi tối ưu!
                </p>
              )}

              {status === 'SOLVED' && (
                <div className="py-2.5 px-3 rounded-lg bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] text-center text-xs leading-relaxed font-bold flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Nước đi chính xác! Bạn đã tìm ra lời giải.</span>
                </div>
              )}

              {status === 'FAILED' && (
                <div className="py-2.5 px-3 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)] text-center text-xs leading-relaxed font-bold flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Chưa chính xác. Bạn hãy bấm &ldquo;Thử lại&rdquo; để tìm phương án khác.</span>
                </div>
              )}
            </div>

            {/* Gợi Ý Nối Tiếp */}
            {showHint && (
              <div className="py-2.5 px-3 rounded-lg bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] text-xs leading-relaxed flex items-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                <span><strong>Gợi ý:</strong> {puzzle.hint}</span>
              </div>
            )}
          </div>

          {/* Bảng Điều Khiển Nút Thao Tác */}
          <div className="p-4 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex flex-col gap-2.5 shadow-sm shrink-0">
            <button
              onClick={handleNextPuzzle}
              className="w-full py-3 px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-bold text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 active:scale-95 transition-colors"
            >
              <span>Bài Tiếp Theo</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex gap-2">
              <button
                onClick={() => setShowHint(!showHint)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--accent-gold-bg)] hover:opacity-90 text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)] text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity"
              >
                <Lightbulb className="w-4 h-4" />
                <span>{showHint ? 'Ẩn gợi ý' : 'Gợi ý'}</span>
              </button>

              <button
                onClick={handleRetry}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Thử lại</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
