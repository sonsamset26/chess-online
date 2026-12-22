import React, { useState, useEffect } from 'react';
import { History, Swords, Calendar, Eye, AlertCircle, RefreshCw, ChevronLeft, ChevronRight, Trophy, Crown, BarChart2 } from 'lucide-react';
import { AnalysisCacheService } from '../services/analysis/AnalysisCacheService';
import { getApiUrl } from '../utils/apiUrl';

export interface MatchRecord {
  _id: string;
  whiteUserId: string;
  blackUserId: string;
  whiteUsername: string;
  blackUsername: string;
  gameMode: 'PV_AI' | 'PVP_RATED' | 'PVP_CUSTOM' | 'TOURNAMENT';
  winnerColor: 'w' | 'b' | 'draw';
  endReason: 'CHECKMATE' | 'TIMEOUT' | 'RESIGNED' | 'ABANDONED' | 'DRAW';
  isRated: boolean;
  whiteEloDelta?: number;
  blackEloDelta?: number;
  whiteOldElo?: number;
  blackOldElo?: number;
  moves: string[];
  pgn: string;
  finalFen: string;
  movesCount: number;
  timeControl?: {
    initialSeconds: number;
    incrementSeconds: number;
  };
  analysis?: any;
  startedAt: string;
  endedAt?: string;
  createdAt: string;
}

export interface TournamentRecord {
  tournamentId: string;
  code: string;
  size: number;
  status: string;
  createdAt: string;
  championId: string | null;
  championName: string;
  myResult: {
    placement: number | null;
    roundReached: number;
    roundName: string;
    isChampion: boolean;
    wins: number;
    losses: number;
  };
  playersCount: number;
}

interface HistoryViewProps {
  currentUser: { id?: string; username: string; eloRating: number; token?: string } | null;
  onSelectReplay: (match: MatchRecord) => void;
  onOpenAnalysis?: (match: MatchRecord) => void;
  onOpenTournamentDetail?: (tournamentIdOrCode: string) => void;
  onOpenTournamentModal?: () => void;
  onOpenAuthModal?: () => void;
  initialSubTab?: 'matches' | 'tournaments';
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  currentUser,
  onSelectReplay,
  onOpenAnalysis,
  onOpenTournamentDetail,
  onOpenTournamentModal,
  onOpenAuthModal,
  initialSubTab = 'matches',
}) => {
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Trạng thái phân trang
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalMatches, setTotalMatches] = useState(0);

  const fetchHistory = async (targetPage: number = page) => {
    if (!currentUser?.username) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      let token = currentUser.token || (typeof window !== 'undefined' ? localStorage.getItem('chess_token') : null);
      const apiUrl = getApiUrl();

      if (!token) {
        setMatches([]);
        setError('Vui lòng đăng nhập để xem lịch sử ván đấu cá nhân.');
        setLoading(false);
        return;
      }

      // 1. Gọi trực tiếp API bảo mật /matches/me qua JWT
      let res = await fetch(`${apiUrl}/api/v1/matches/me?page=${targetPage}&limit=10`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      // 2. Nếu accessToken hết hạn (401), tự động thực hiện Silent Refresh Token
      if (res.status === 401) {
        try {
          const refreshRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include', // Gửi httpOnly cookie refreshToken
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            if (refreshData.success && refreshData.data?.accessToken) {
              token = refreshData.data.accessToken;
              if (typeof window !== 'undefined') {
                localStorage.setItem('chess_token', token as string);
              }
              // Thử lại request lấy lịch sử với token mới
              res = await fetch(`${apiUrl}/api/v1/matches/me?page=${targetPage}&limit=10`, {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              });
            }
          }
        } catch (refreshErr) {
          console.warn('Làm mới phiên đăng nhập thất bại:', refreshErr);
        }
      }

      if (res.status === 401) {
        setMatches([]);
        setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại tài khoản.');
        return;
      }

      const data = await res.json();

      if (data && data.success && data.data) {
        if (Array.isArray(data.data)) {
          setMatches(data.data);
          setTotalPages(1);
          setTotalMatches(data.data.length);
        } else if (data.data.matches && Array.isArray(data.data.matches)) {
          setMatches(data.data.matches);
          if (data.data.pagination) {
            setTotalPages(data.data.pagination.totalPages || 1);
            setTotalMatches(data.data.pagination.total || 0);
          }
        }
      } else {
        setMatches([]);
        if (data?.message) {
          setError(data.message);
        }
      }
    } catch (err: any) {
      console.error('Lỗi tải lịch sử trận đấu:', err);
      setError('Không thể kết nối máy chủ để tải lịch sử thi đấu.');
    } finally {
      setLoading(false);
    }
  };

  const [activeSubTab, setActiveSubTab] = useState<'matches' | 'tournaments'>(initialSubTab);

  // Trạng thái Lịch sử giải đấu
  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [tournamentsError, setTournamentsError] = useState<string | null>(null);
  const [tournamentsPage, setTournamentsPage] = useState(1);
  const [tournamentsTotalPages, setTournamentsTotalPages] = useState(1);
  const [tournamentsTotal, setTournamentsTotal] = useState(0);
  const [tournamentsFetched, setTournamentsFetched] = useState(false);

  const fetchTournaments = async (targetPage: number = tournamentsPage) => {
    if (!currentUser?.username) return;
    try {
      setTournamentsLoading(true);
      setTournamentsError(null);

      const token = currentUser.token || (typeof window !== 'undefined' ? localStorage.getItem('chess_token') : null);
      const apiUrl = getApiUrl();

      if (!token) {
        setTournamentsError('Vui lòng đăng nhập để xem lịch sử giải đấu.');
        setTournamentsLoading(false);
        return;
      }

      const res = await fetch(`${apiUrl}/api/v1/tournaments/me?page=${targetPage}&limit=10`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (res.ok && data.success && data.data) {
        setTournaments(data.data.tournaments || []);
        if (data.data.pagination) {
          setTournamentsPage(data.data.pagination.page);
          setTournamentsTotalPages(data.data.pagination.totalPages);
          setTournamentsTotal(data.data.pagination.total);
        }
        setTournamentsFetched(true);
      } else {
        setTournamentsError(data.message || 'Không thể tải lịch sử giải đấu');
      }
    } catch (err: any) {
      setTournamentsError(err?.message || 'Lỗi kết nối khi tải lịch sử giải đấu');
    } finally {
      setTournamentsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'matches') {
      fetchHistory(page);
    } else {
      fetchTournaments(tournamentsPage);
    }
  }, [currentUser?.username, page, tournamentsPage, activeSubTab]);

  if (!currentUser) {
    return (
      <div className="w-full max-w-4xl mx-auto h-full flex items-center justify-center p-4">
        <div className="bg-[#16202E] rounded-2xl border border-[#2A374A] p-8 text-center max-w-md shadow-2xl flex flex-col items-center">
          <History className="w-12 h-12 text-[#94A3B8] mx-auto mb-3" />
          <h3 className="text-lg font-bold text-white mb-2">Vui lòng đăng nhập</h3>
          <p className="text-xs text-[#94A3B8] mb-4">
            Bạn cần đăng nhập tài khoản để lưu trữ và xem lại toàn bộ lịch sử các ván đấu đã tham gia.
          </p>
          {onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-pink-600/30 transition-all active:scale-95"
            >
              Đăng nhập ngay
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto h-full overflow-hidden flex flex-col p-2 md:p-4">
      <div className="bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] p-4 md:p-6 flex flex-col h-full shadow-sm justify-between">
        <div className="flex flex-col min-h-0 flex-1">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5 mb-3.5 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft-bg)] border border-[var(--accent-soft-border)] flex items-center justify-center text-[var(--accent-soft-text)] shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">Lịch Sử Thi Đấu</h1>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Danh sách các ván cờ và giải đấu của kỳ thủ <span className="text-[var(--accent-soft-text)] font-bold">{currentUser.username}</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                if (activeSubTab === 'matches') {
                  fetchHistory(page);
                } else {
                  fetchTournaments(tournamentsPage);
                }
              }}
              disabled={activeSubTab === 'matches' ? loading : tournamentsLoading}
              className="p-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              title="Làm mới danh sách"
              aria-label="Làm mới danh sách"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  (activeSubTab === 'matches' ? loading : tournamentsLoading)
                    ? 'animate-spin text-[var(--accent-primary)]'
                    : ''
                }`}
              />
            </button>
          </div>

          {/* TAB ĐIỀU HƯỚNG: VÁN ĐẤU CÁ NHÂN vs GIẢI ĐẤU */}
          <div className="flex items-center gap-2 mb-3 bg-[var(--bg-elevated)] p-1 rounded-xl border border-[var(--border-subtle)] w-fit shrink-0">
            <button
              onClick={() => setActiveSubTab('matches')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                activeSubTab === 'matches'
                  ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Ván Đấu Cá Nhân</span>
            </button>
            <button
              onClick={() => setActiveSubTab('tournaments')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                activeSubTab === 'tournaments'
                  ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Giải Đấu Đã Tham Gia</span>
            </button>
          </div>

          {/* Content */}
          <div className="overflow-y-auto flex-1 custom-scrollbar pr-1">
            {activeSubTab === 'matches' ? (
              // TAB 1: VÁN ĐẤU CÁ NHÂN
              loading ? (
                <div className="flex flex-col items-center justify-center h-48 gap-2 text-[#94A3B8]">
                  <RefreshCw className="w-6 h-6 animate-spin text-pink-500" />
                  <span className="text-xs">Đang tải lịch sử ván cờ từ máy chủ...</span>
                </div>
              ) : error ? (
                <div className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenAuthModal && error.toLowerCase().includes('đăng nhập') && (
                      <button
                        onClick={onOpenAuthModal}
                        className="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-bold text-xs transition-colors shadow"
                      >
                        Đăng nhập lại
                      </button>
                    )}
                    <button
                      onClick={() => fetchHistory(page)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold text-xs transition-colors"
                    >
                      Thử lại
                    </button>
                  </div>
                </div>
              ) : matches.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-56 text-center text-[#94A3B8] gap-3">
                  <div className="p-4 rounded-full bg-[#0F172A] border border-[#2A374A]">
                    <Swords className="w-8 h-8 text-[#73716E]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Chưa có ván đấu nào được ghi nhận</p>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      Hãy tham gia thi đấu Đấu xếp hạng hoặc Đấu bạn bè để bắt đầu lưu lại lịch sử!
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {matches.map((m) => {
                    const isWhite = m.whiteUsername === currentUser.username;
                    const myColor = isWhite ? 'w' : 'b';
                    const oppName = isWhite ? m.blackUsername : m.whiteUsername;

                    const isWin = m.winnerColor === myColor;
                    const isLose = m.winnerColor !== 'draw' && m.winnerColor !== myColor;

                    const eloDelta = isWhite ? m.whiteEloDelta : m.blackEloDelta;

                    const dateStr = new Date(m.createdAt).toLocaleString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    });

                    const gameModeLabel =
                      m.gameMode === 'PV_AI'
                        ? 'Đấu với Bot AI'
                        : m.gameMode === 'PVP_RATED'
                        ? 'Đấu Xếp Hạng'
                        : m.gameMode === 'TOURNAMENT'
                        ? 'Đấu Giải Đấu'
                        : 'Đấu Bạn Bè';

                    const endReasonLabel =
                      m.endReason === 'CHECKMATE'
                        ? 'Chiếu hết'
                        : m.endReason === 'TIMEOUT'
                        ? 'Hết giờ'
                        : m.endReason === 'RESIGNED'
                        ? 'Đầu hàng'
                        : m.endReason === 'ABANDONED'
                        ? 'Rời trận'
                        : 'Hòa cờ';

                    const cachedAnalysis: any = AnalysisCacheService.getValidAnalysis(m.analysis, m._id, m.moves);
                    const userAccuracy = cachedAnalysis
                      ? (isWhite
                        ? (cachedAnalysis.whiteAccuracy ?? cachedAnalysis.summary?.white?.accuracy)
                        : (cachedAnalysis.blackAccuracy ?? cachedAnalysis.summary?.black?.accuracy))
                      : null;

                    return (
                      <li
                        key={m._id}
                        className="py-3 px-2 hover:bg-[var(--bg-elevated)] transition-colors flex items-center justify-between gap-3"
                      >
                        {/* Cột trái: Kết quả & Đối thủ */}
                        <div className="flex items-center gap-3 md:gap-4 overflow-hidden">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-xs shrink-0 uppercase tracking-wide border ${
                              isWin
                                ? 'bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] border-[var(--accent-soft-border)]'
                                : isLose
                                ? 'bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger-border)]'
                                : 'bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border-[var(--accent-gold-border)]'
                            }`}
                          >
                            {isWin ? 'Thắng' : isLose ? 'Thua' : 'Hòa'}
                          </div>

                          <div className="overflow-hidden">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-sm md:text-base text-[var(--text-primary)] truncate max-w-[160px] md:max-w-[220px]">
                                vs {oppName}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                                  m.isRated
                                    ? 'bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border-[var(--accent-gold-border)]'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                                }`}
                              >
                                {gameModeLabel}
                              </span>

                              {userAccuracy !== null && userAccuracy !== undefined && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] border border-[var(--accent-soft-border)]">
                                  {Math.round(userAccuracy)}% chính xác
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-[var(--text-muted)] flex items-center gap-2 mt-0.5 leading-snug">
                              <span>{endReasonLabel} ({m.movesCount} nước)</span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {dateStr}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Biến động Elo và nút xem lại */}
                        <div className="flex items-center gap-2.5 shrink-0">
                          {m.isRated && eloDelta !== undefined && (
                            <div className="text-right hidden sm:block">
                              <p
                                className={`font-mono font-black tabular-nums text-xs md:text-sm ${
                                  eloDelta > 0
                                    ? 'text-[var(--accent-soft-text)]'
                                    : eloDelta < 0
                                    ? 'text-[var(--danger-text)]'
                                    : 'text-[var(--accent-gold-text)]'
                                }`}
                              >
                                {eloDelta > 0 ? `+${eloDelta}` : eloDelta} Elo
                              </p>
                            </div>
                          )}

                          <button
                            onClick={() => {
                              const matchToReplay = cachedAnalysis ? { ...m, analysis: cachedAnalysis } : m;
                              onSelectReplay(matchToReplay);
                            }}
                            className="px-2.5 py-1.5 md:px-3 md:py-1.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)] text-[var(--text-primary)] hover:text-white border border-[var(--border-subtle)] font-bold text-xs flex items-center gap-1.5 transition-colors active:scale-95"
                            title="Xem lại ván cờ trên bàn"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Xem lại</span>
                          </button>

                          {onOpenAnalysis && m.moves && m.moves.length > 0 && (
                            <button
                              onClick={() => {
                                const matchToAnalyze = cachedAnalysis ? { ...m, analysis: cachedAnalysis } : m;
                                onOpenAnalysis(matchToAnalyze);
                              }}
                              className="px-2.5 py-1.5 md:px-3 md:py-1.5 rounded-xl bg-[var(--accent-soft-bg)] hover:bg-[var(--accent-primary)] text-[var(--accent-soft-text)] hover:text-white border border-[var(--accent-soft-border)] text-xs font-bold flex items-center gap-1.5 transition-colors active:scale-95"
                              title={cachedAnalysis ? 'Xem báo cáo phân tích sẵn có (0s)' : 'Phân tích ván cờ với Stockfish Engine'}
                            >
                              <span>{cachedAnalysis ? 'Báo cáo' : 'Phân tích'}</span>
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              // TAB 2: GIẢI ĐẤU ĐÃ THAM GIA
              tournamentsLoading ? (
                <div className="flex flex-col items-center justify-center h-48 gap-2 text-[#94A3B8]">
                  <RefreshCw className="w-6 h-6 animate-spin text-amber-500" />
                  <span className="text-xs">Đang tải danh sách giải đấu...</span>
                </div>
              ) : tournamentsError ? (
                <div className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{tournamentsError}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenAuthModal && tournamentsError.toLowerCase().includes('đăng nhập') && (
                      <button
                        onClick={onOpenAuthModal}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition-colors shadow"
                      >
                        Đăng nhập lại
                      </button>
                    )}
                    <button
                      onClick={() => fetchTournaments(tournamentsPage)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold text-xs transition-colors"
                    >
                      Thử lại
                    </button>
                  </div>
                </div>
              ) : tournaments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-56 text-center text-[#94A3B8] gap-3">
                  <div className="p-4 rounded-full bg-[#0F172A] border border-[#2A374A]">
                    <Trophy className="w-8 h-8 text-amber-500/40" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Chưa tham gia giải đấu nào</p>
                    <p className="text-xs text-[#94A3B8] mt-1 mb-3">
                      Hãy tạo hoặc nhập mã tham gia Giải đấu loại trực tiếp để tranh cúp Quán quân!
                    </p>
                    {onOpenTournamentModal && (
                      <button
                        onClick={onOpenTournamentModal}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs shadow-lg shadow-amber-900/30 transition-all flex items-center gap-1.5 mx-auto"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>🏆 Tham Gia Giải Đấu Ngay</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {tournaments.map((t) => {
                    const dateStr = new Date(t.createdAt).toLocaleString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    });

                    const res = t.myResult;

                    return (
                      <li
                        key={t.tournamentId}
                        className="py-3 px-2 hover:bg-[var(--bg-elevated)] transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[var(--accent-gold-bg)] border border-[var(--accent-gold-border)] flex items-center justify-center text-[var(--accent-gold-text)] shrink-0">
                            <Trophy className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-extrabold text-[var(--text-primary)]">
                                Giải Đấu #{t.code}
                              </span>
                              {t.status === 'IN_PROGRESS' ? (
                                res.losses > 0 ? (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)]">
                                    Dừng bước ({res.roundName || 'Vòng bảng'})
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] border border-[var(--accent-soft-border)]">
                                    Đang thi đấu
                                  </span>
                                )
                              ) : res.isChampion ? (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)] flex items-center gap-1">
                                  <Crown className="w-3 h-3" />
                                  <span>Vô địch</span>
                                </span>
                              ) : res.placement === 2 ? (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                                  Á quân
                                </span>
                              ) : res.placement === 3 ? (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)]">
                                  Bán kết
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                                  {res.roundName || 'Vòng bảng'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-medium mt-1 leading-snug">
                              <span>Quy mô: {t.size} kỳ thủ</span>
                              <span>•</span>
                              <span>Thắng {res.wins} / Thua {res.losses}</span>
                              <span>•</span>
                              <span>{dateStr}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => onOpenTournamentDetail && onOpenTournamentDetail(t.tournamentId || t.code)}
                          className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-[var(--accent-gold-bg)] hover:opacity-90 text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)] font-bold text-xs flex items-center justify-center gap-1.5 transition-opacity active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem Nhánh Đấu</span>
                          <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            )}
          </div>
        </div>

        {/* Thanh phân trang Pagination */}
        {activeSubTab === 'matches' ? (
          matches.length > 0 && (
            <div className="pt-3 mt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)] shrink-0">
              <span>Tổng số {totalMatches} ván đấu</span>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    disabled={loading || page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trang trước</span>
                  </button>
                  <span className="font-mono font-bold tabular-nums text-[var(--text-primary)] px-1">
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={loading || page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1"
                  >
                    <span>Trang sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )
        ) : (
          tournaments.length > 0 && (
            <div className="pt-3 mt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)] shrink-0">
              <span>Tổng số {tournamentsTotal} giải đấu</span>
              {tournamentsTotalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    disabled={tournamentsLoading || tournamentsPage <= 1}
                    onClick={() => setTournamentsPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trang trước</span>
                  </button>
                  <span className="font-mono font-bold tabular-nums text-[var(--text-primary)] px-1">
                    {tournamentsPage} / {tournamentsTotalPages}
                  </span>
                  <button
                    disabled={tournamentsLoading || tournamentsPage >= tournamentsTotalPages}
                    onClick={() => setTournamentsPage((p) => Math.min(tournamentsTotalPages, p + 1))}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1"
                  >
                    <span>Trang sau</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};
