import React, { useState, useEffect } from 'react';
import { Chess, Square } from 'chess.js';
import { LESSONS_DATA, LessonData, LessonStep } from '../data/lessons';
import { ChessBoardComponent } from './ChessBoard';
import { PlayerCard } from './PlayerCard';
import { sounds } from '../utils/soundEffects';
import { GraduationCap, Lightbulb, RotateCcw, ArrowRight, CheckCircle2, XCircle, BookOpen, Award } from 'lucide-react';

export const LearnView: React.FC = () => {
  const [lessonIndex, setLessonIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);

  const lesson: LessonData = LESSONS_DATA[lessonIndex] || LESSONS_DATA[0];
  const currentStep: LessonStep = lesson.steps[stepIndex] || lesson.steps[0];

  const [game, setGame] = useState(() => new Chess(currentStep.initialFen));
  const [fen, setFen] = useState(currentStep.initialFen);
  const [status, setStatus] = useState<'IDLE' | 'STEP_DONE' | 'FAILED'>('IDLE');
  const [showHint, setShowHint] = useState(false);

  // Khi chuyển Bài học hoặc chuyển Bước mới
  useEffect(() => {
    if (currentStep && currentStep.initialFen) {
      const newG = new Chess(currentStep.initialFen);
      setGame(newG);
      setFen(currentStep.initialFen);
      setStatus('IDLE');
      setShowHint(false);
    }
  }, [lessonIndex, stepIndex, currentStep]);

  // Xử lý khi người học thực hiện nước đi trên bàn cờ
  const handlePieceDrop = (from: Square, to: Square): boolean => {
    if (status === 'STEP_DONE') return false;

    const expected = currentStep.targetMove;
    const isCorrect = from === expected.from && to === expected.to;

    if (isCorrect) {
      try {
        const move = game.move({ from, to, promotion: expected.promotion || 'q' });
        if (move) {
          setFen(game.fen());
          setStatus('STEP_DONE');
          sounds.playGameEndWin();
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

  // Làm lại bước này
  const handleRetryStep = () => {
    const resetG = new Chess(currentStep.initialFen);
    setGame(resetG);
    setFen(currentStep.initialFen);
    setStatus('IDLE');
    setShowHint(false);
  };

  // Chuyển sang bước tiếp theo hoặc bài học tiếp theo
  const handleNextStep = () => {
    if (stepIndex < lesson.steps.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      // Đã xong toàn bộ bài học -> Sang bài mới
      if (lessonIndex < LESSONS_DATA.length - 1) {
        setLessonIndex((prev) => prev + 1);
        setStepIndex(0);
      } else {
        setLessonIndex(0);
        setStepIndex(0);
      }
    }
  };

  const isLastStepOfLesson = stepIndex === lesson.steps.length - 1;

  return (
    <div className="w-full h-full max-w-7xl mx-auto flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4 items-center justify-center select-none">
      
      {/* CỘT TRÁI (8/12 Cols): Bàn cờ Học tương tác chuẩn mực */}
      <div className="lg:col-span-8 flex flex-col items-center justify-between h-full py-1">
        {/* Card ĐỐI THỦ / TÌNH HUỐNG */}
        <PlayerCard
          isAi={true}
          name={`Bài giảng: ${lesson.title}`}
          subText={lesson.chapter}
          color={currentStep.playerColor === 'w' ? 'b' : 'w'}
          gameStatus="IN_PROGRESS"
        />

        {/* Bàn cờ Cờ vua */}
        <ChessBoardComponent
          game={game}
          fen={fen}
          playerColor={currentStep.playerColor}
          onPieceDrop={handlePieceDrop}
          disabled={status === 'STEP_DONE'}
        />

        {/* Card HỌC VIÊN */}
        <PlayerCard
          isAi={false}
          name="Học viên (Bạn)"
          subText={`Thực hành: Bước ${stepIndex + 1} / ${lesson.steps.length}`}
          color={currentStep.playerColor}
          gameStatus="IN_PROGRESS"
        />
      </div>

      {/* CỘT PHẢI (4/12 Cols): Giáo trình Bài giảng & Điều khiển */}
      <div className="lg:col-span-4 flex flex-col gap-3 h-full max-h-[calc(100vh-40px)] justify-between">
        <div className="flex flex-col gap-3 h-full justify-between">
          
          {/* Top Bar: Chọn Bài Học & Tiến độ */}
          <div className="p-3.5 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex items-center justify-between shadow-sm shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary)] flex items-center justify-center text-white shadow-sm">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] font-bold text-[var(--accent-soft-text)] uppercase tracking-wider block">
                  {lesson.chapter}
                </span>
                <h1 className="text-[21px] font-extrabold text-[var(--text-primary)] leading-tight tracking-tight mt-0.5">
                  {lesson.title}
                </h1>
              </div>
            </div>

            <span className="text-[11px] font-mono font-bold tabular-nums bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] px-2.5 py-0.5 rounded-full border border-[var(--accent-soft-border)]">
              Bước {stepIndex + 1}/{lesson.steps.length}
            </span>
          </div>

          {/* Khung Nội Dung Hướng Dẫn & Giải Thích Sư Phạm */}
          <div className="p-4 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex flex-col gap-3 shadow-sm shrink-0">
            <div>
              <h2 className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-soft-text)] mb-1.5">
                <BookOpen className="w-4 h-4" />
                <span>Nhiệm vụ: {currentStep.title}</span>
              </h2>
              <p className="text-xs text-[var(--text-primary)] leading-relaxed font-medium text-pretty">
                {currentStep.instruction}
              </p>
            </div>

            {/* Trạng thái Hoàn thành bước (flat inline strip, no nested card) */}
            <div>
              {status === 'IDLE' && (
                <p className="py-2 px-3 rounded-lg bg-[var(--bg-elevated)] text-center text-xs leading-relaxed font-medium text-[var(--text-secondary)]">
                  Hãy thực hiện nước cờ theo chỉ dẫn trên bàn cờ bên trái.
                </p>
              )}

              {status === 'STEP_DONE' && (
                <div className="py-2.5 px-3 rounded-lg bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] text-xs flex flex-col gap-1">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Chính xác!</span>
                  </div>
                  <p className="text-xs leading-relaxed text-pretty">
                    {currentStep.explanation}
                  </p>
                </div>
              )}

              {status === 'FAILED' && (
                <div className="py-2.5 px-3 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)] text-center text-xs leading-relaxed font-bold flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Nước đi chưa đúng! Hãy thử kéo lại theo hướng dẫn.</span>
                </div>
              )}
            </div>

            {/* Gợi Ý Nối Tiếp */}
            {showHint && (
              <div className="py-2.5 px-3 rounded-lg bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] text-xs leading-relaxed flex items-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                <span><strong>Gợi ý:</strong> {currentStep.hint}</span>
              </div>
            )}
          </div>

          {/* Menu Danh Sách Các Bài Học Nhập Môn */}
          <div className="p-3 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex flex-col gap-2 shadow-sm max-h-36 overflow-y-auto custom-scrollbar">
            <span className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-1">Danh mục bài học</span>
            <div className="grid grid-cols-2 gap-1.5">
              {LESSONS_DATA.map((l, idx) => (
                <button
                  key={l.id}
                  onClick={() => {
                    setLessonIndex(idx);
                    setStepIndex(0);
                  }}
                  className={`py-1.5 px-2.5 rounded-lg text-left text-xs font-bold truncate transition-colors ${
                    idx === lessonIndex
                      ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {l.title}
                </button>
              ))}
            </div>
          </div>

          {/* Bảng Điều Khiển Nút Thao Tác (Gợi ý, Làm lại, Tiếp tục) */}
          <div className="p-4 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] flex flex-col gap-2.5 shadow-sm shrink-0">
            {status === 'STEP_DONE' ? (
              <button
                onClick={handleNextStep}
                className="w-full py-3 px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-bold text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 active:scale-95 transition-colors"
              >
                <span>{isLastStepOfLesson ? 'Hoàn Thành & Sang Bài Mới' : 'Bước Tiếp Theo'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowHint(!showHint)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--accent-gold-bg)] hover:opacity-90 text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)] text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity"
                >
                  <Lightbulb className="w-4 h-4" />
                  <span>{showHint ? 'Ẩn gợi ý' : 'Gợi ý'}</span>
                </button>

                <button
                  onClick={handleRetryStep}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Làm lại</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
