import React, { useState, useEffect } from 'react';
import { 
  Crown, 
  BrainCircuit, 
  Sparkles, 
  RotateCcw, 
  Target, 
  TrendingUp, 
  AlertTriangle, 
  Lightbulb, 
  Puzzle, 
  Clock, 
  ShieldCheck, 
  ChevronRight,
  Info,
  CheckCircle2
} from 'lucide-react';
import { getApiUrl } from '../utils/apiUrl';

interface FeatureVector {
  openingCpl: number;
  middlegameCpl: number;
  endgameCpl: number;
  openingBlunderRate: number;
  middlegameBlunderRate: number;
  endgameBlunderRate: number;
  timePressureBlunderRate: number;
  averageThinkingTimeMs: number;
}

interface WeaknessAnalysis {
  weakestPhase: 'OPENING' | 'MIDDLEGAME' | 'ENDGAME';
  weaknessScore: number;
  phaseScores: {
    opening: number;
    middlegame: number;
    endgame: number;
    timeManagement: number;
  };
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
}

interface PlayerProfileData {
  userId: string;
  username: string;
  gamesAnalyzed: number;
  movesAnalyzed: number;
  featureVector: FeatureVector;
  reliabilityStatus: 'INSUFFICIENT_DATA' | 'PRELIMINARY' | 'USABLE' | 'STABLE';
  clusterId?: number;
  clusterLabel?: string;
  similarityScore?: number;
  weakestPhase?: 'OPENING' | 'MIDDLEGAME' | 'ENDGAME';
  weaknessScore?: number;
  weaknessAnalysis?: WeaknessAnalysis;
  updatedAt?: string;
}

interface RecommendedPuzzle {
  puzzleId: string;
  title: string;
  description: string;
  difficulty: string;
  rating: number;
  fen: string;
  turn: 'w' | 'b';
  hint: string;
  matchReason: string;
}

interface PlayerProfileTabProps {
  user: { username: string; eloRating: number; avatarUrl?: string } | null;
  onOpenAuthModal: () => void;
  onSelectTab?: (tab: any) => void;
}

export const PlayerProfileTab: React.FC<PlayerProfileTabProps> = ({
  user,
  onOpenAuthModal,
  onSelectTab,
}) => {
  const [profile, setProfile] = useState<PlayerProfileData | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendedPuzzle[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRecomputing, setIsRecomputing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProfileData = async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      let token = typeof window !== 'undefined' ? localStorage.getItem('chess_token') : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const apiUrl = getApiUrl();

      // 1. Lấy dữ liệu hồ sơ ML
      let profileRes = await fetch(`${apiUrl}/api/v1/ml/profile/me`, { headers });

      // Silent refresh token nếu accessToken hết hạn (401)
      if (profileRes.status === 401) {
        try {
          const refreshRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            if (refreshData.success && refreshData.data?.accessToken) {
              token = refreshData.data.accessToken;
              if (typeof window !== 'undefined') {
                localStorage.setItem('chess_token', token as string);
              }
              headers['Authorization'] = `Bearer ${token}`;
              profileRes = await fetch(`${apiUrl}/api/v1/ml/profile/me`, { headers });
            }
          }
        } catch (refreshErr) {
          console.warn('Làm mới phiên đăng nhập thất bại:', refreshErr);
        }
      }

      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData.data) {
          setProfile(profileData.data);
        }
      }

      // 2. Lấy danh sách câu đố được gợi ý
      const recRes = await fetch(`${apiUrl}/api/v1/ml/recommendations/puzzles?limit=4`, { headers });
      if (recRes.ok) {
        const recData = await recRes.json();
        if (recData.data?.puzzles) {
          setRecommendations(recData.data.puzzles);
        }
      }
    } catch (err: any) {
      console.warn('Lỗi kết nối API ML:', err);
      setError('Không thể kết nối đến máy chủ phân tích ML');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileData();
  }, [user]);

  const handleRecompute = async () => {
    if (isRecomputing) return;
    setIsRecomputing(true);
    try {
      let token = typeof window !== 'undefined' ? localStorage.getItem('chess_token') : null;
      const apiUrl = getApiUrl();
      let res = await fetch(`${apiUrl}/api/v1/ml/profile/recompute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        try {
          const refreshRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            if (refreshData.success && refreshData.data?.accessToken) {
              token = refreshData.data.accessToken;
              if (typeof window !== 'undefined') {
                localStorage.setItem('chess_token', token as string);
              }
              res = await fetch(`${apiUrl}/api/v1/ml/profile/recompute`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
              });
            }
          }
        } catch (refreshErr) {
          console.warn('Làm mới phiên đăng nhập thất bại:', refreshErr);
        }
      }

      if (res.ok) {
        await fetchProfileData();
      }
    } catch (err) {
      console.warn('Lỗi tính toán lại hồ sơ:', err);
    } finally {
      setIsRecomputing(false);
    }
  };

  // Trạng thái chưa đăng nhập
  if (!user) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 rounded-3xl bg-[#16202E] border border-[#2A374A] flex items-center justify-center text-pink-400 mb-6 shadow-xl shadow-pink-500/10">
          <BrainCircuit className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-black text-white mb-2">Hồ Sơ Kỳ Thủ</h2>
        <p className="text-sm text-[#94A3B8] max-w-md mb-6 leading-relaxed">
          Đăng nhập để hệ thống trí tuệ nhân tạo phân tích lịch sử thi đấu, nhận diện phong cách cờ vua độc bản và chỉ dẫn bài tập cải thiện điểm yếu riêng của bạn.
        </p>
        <button
          onClick={onOpenAuthModal}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 hover:from-pink-500 hover:to-rose-400 text-white font-bold text-sm shadow-lg shadow-pink-500/25 active:scale-95 transition-all"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  // Trạng thái đang tải
  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="w-12 h-12 rounded-full border-4 border-pink-500/20 border-t-pink-500 animate-spin mb-4" />
        <p className="text-sm text-[#94A3B8] font-medium">Đang nạp hồ sơ phong cách thi đấu...</p>
      </div>
    );
  }

  const reliabilityMap = {
    INSUFFICIENT_DATA: { label: 'Chưa đủ ván', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
    PRELIMINARY: { label: 'Dữ liệu sơ bộ', color: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
    USABLE: { label: 'Độ tin cậy tốt', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
    STABLE: { label: 'Độ tin cậy cao', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  };

  const currentReliability = reliabilityMap[profile?.reliabilityStatus || 'INSUFFICIENT_DATA'];

  // Tính toán tọa độ Radar Chart SVG (8 chiều)
  const renderRadarChart = () => {
    const size = 260;
    const center = size / 2;
    const radius = 95;
    const axes = [
      { label: 'Khai trận', score: profile?.weaknessAnalysis?.phaseScores?.opening || 50, description: 'Độ chính xác và khả năng triển khai thế trận đầu ván' },
      { label: 'Tính toán', score: profile?.weaknessAnalysis?.phaseScores?.middlegame || 50, description: 'Khả năng tính toán các đòn phối hợp ở giữa trận' },
      { label: 'Dứt điểm', score: profile?.weaknessAnalysis?.phaseScores?.endgame || 50, description: 'Kỹ thuật xử lý và chuyển hóa lợi thế ở cuối trận' },
      { label: 'Bảo toàn', score: Math.max(20, Math.min(100, Math.round(100 - (profile?.featureVector?.endgameBlunderRate || 0) * 350))), description: 'Khả năng giữ vững lợi thế và tránh sai lầm ở cuối trận' },
      { label: 'Vững thế', score: Math.max(20, Math.min(100, Math.round(100 - (profile?.featureVector?.middlegameBlunderRate || 0) * 350))), description: 'Duy trì thế trận chặt chẽ và hạn chế sai lầm ở giữa trận' },
      { label: 'Cẩn trọng', score: Math.max(20, Math.min(100, Math.round(100 - (profile?.featureVector?.openingBlunderRate || 0) * 400))), description: 'Hạn chế sai sót và tránh cạm bẫy ở đầu trận' },
      { label: 'Bản lĩnh', score: Math.max(20, Math.min(100, Math.round(100 - (profile?.featureVector?.timePressureBlunderRate || 0) * 300))), description: 'Giữ được sự điềm tĩnh và chính xác khi cạn thời gian' },
      { label: 'Linh hoạt', score: profile?.weaknessAnalysis?.phaseScores?.timeManagement || 50, description: 'Tốc độ tư duy và điều phối thời gian hợp lý' },
    ];

    const numAxes = axes.length;
    const points: string[] = [];
    const webCircles = [0.25, 0.5, 0.75, 1.0];

    axes.forEach((axis, i) => {
      const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
      const normalizedScore = (axis.score / 100) * radius;
      const x = center + normalizedScore * Math.cos(angle);
      const y = center + normalizedScore * Math.sin(angle);
      points.push(`${x},${y}`);
    });

    const polygonPoints = points.join(' ');

    return (
      <div className="relative flex flex-col items-center justify-center p-4">
        <svg width={size} height={size} className="overflow-visible">
          {/* Lưới mạng nhện đồng tâm */}
          {webCircles.map((factor, idx) => (
            <circle
              key={idx}
              cx={center}
              cy={center}
              r={radius * factor}
              fill="none"
              stroke="var(--border-strong)"
              strokeDasharray={idx < 3 ? '2 2' : undefined}
              strokeWidth="1"
            />
          ))}

          {/* Các nan hoa trục */}
          {axes.map((_, i) => {
            const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
            const x = center + radius * Math.cos(angle);
            const y = center + radius * Math.sin(angle);
            return (
              <line
                key={i}
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
            );
          })}

          {/* Đa giác diện tích biểu thị năng lực */}
          <polygon
            points={polygonPoints}
            fill="var(--accent-primary)"
            fillOpacity="0.24"
            stroke="var(--accent-primary)"
            strokeWidth="2.5"
          />

          {/* Điểm nút */}
          {axes.map((axis, i) => {
            const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
            const normalizedScore = (axis.score / 100) * radius;
            const x = center + normalizedScore * Math.cos(angle);
            const y = center + normalizedScore * Math.sin(angle);
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="3.5"
                fill="var(--accent-primary)"
                stroke="var(--bg-card)"
                strokeWidth="1.5"
                className="cursor-pointer transition-all"
              >
                <title>{`${axis.label}: ${axis.score}/100 — ${axis.description}`}</title>
              </circle>
            );
          })}

          {/* Nhãn văn bản xung quanh */}
          {axes.map((axis, i) => {
            const angle = (Math.PI * 2 * i) / numAxes - Math.PI / 2;
            const labelRadius = radius + 24;
            const x = center + labelRadius * Math.cos(angle);
            const y = center + labelRadius * Math.sin(angle);
            return (
              <text
                key={i}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--text-secondary)"
                fontSize="10.5"
                fontWeight="700"
                className="cursor-pointer select-none"
              >
                <title>{`${axis.label}: ${axis.score}/100 — ${axis.description}`}</title>
                {axis.label}
              </text>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-8 space-y-6 max-w-5xl mx-auto">
      {/* 1. Header: Thẻ hồ sơ phong cách */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={user.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.username)}`}
                alt="Avatar"
                className="w-16 h-16 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] object-cover"
              />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[var(--accent-primary)] flex items-center justify-center text-white shadow-sm">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">{user.username}</h1>
                <span className="px-2.5 py-0.5 rounded-md bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] text-xs font-mono font-bold tabular-nums border border-[var(--accent-gold-border)]">
                  Elo: {user.eloRating}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] text-xs font-bold border border-[var(--accent-soft-border)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {profile?.clusterLabel || 'Phòng thủ'}
                </span>
                <span
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] flex items-center gap-1.5"
                  title={`${currentReliability.label} — Dữ liệu phân tích từ ${profile?.gamesAnalyzed || 0} ván gần nhất`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  {profile?.gamesAnalyzed && profile.gamesAnalyzed > 0
                    ? `Dựa trên ${profile.gamesAnalyzed} ván gần nhất`
                    : 'Chưa có dữ liệu ván đấu'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleRecompute}
            disabled={isRecomputing}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-xs font-bold border border-[var(--border-subtle)] active:scale-95 transition-colors self-start md:self-auto"
          >
            <RotateCcw className={`w-3.5 h-3.5 text-[var(--accent-primary)] ${isRecomputing ? 'animate-spin' : ''}`} />
            <span>{isRecomputing ? 'Đang phân tích...' : 'Cập nhật lại hồ sơ'}</span>
          </button>
        </div>
      </div>

      {/* 2. Hàng 2: Biểu đồ Radar và Thống kê 3 giai đoạn */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Radar Chart */}
        <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-sm flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-[var(--accent-primary)]" />
              Biểu Đồ Năng Lực Toàn Diện
            </h2>
            <span className="text-xs text-[var(--text-muted)]">Thang điểm 0 – 100</span>
          </div>
          {renderRadarChart()}
        </div>

        {/* Thống kê chi tiết từng giai đoạn (flat divider rows, no nested cards) */}
        <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2 mb-3">
              <Target className="w-4 h-4 text-[var(--accent-primary)]" />
              Phong Độ Qua 3 Giai Đoạn
            </h2>

            <div className="divide-y divide-[var(--border-subtle)]">
              {[
                {
                  title: 'Đầu trận',
                  score: profile?.weaknessAnalysis?.phaseScores?.opening,
                  cpl: profile?.featureVector?.openingCpl,
                  blunder: profile?.featureVector?.openingBlunderRate,
                },
                {
                  title: 'Giữa trận',
                  score: profile?.weaknessAnalysis?.phaseScores?.middlegame,
                  cpl: profile?.featureVector?.middlegameCpl,
                  blunder: profile?.featureVector?.middlegameBlunderRate,
                },
                {
                  title: 'Cuối trận',
                  score: profile?.weaknessAnalysis?.phaseScores?.endgame,
                  cpl: profile?.featureVector?.endgameCpl,
                  blunder: profile?.featureVector?.endgameBlunderRate,
                },
              ].map((phase) => (
                <div key={phase.title} className="py-3.5 first:pt-1">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-[var(--text-primary)]">{phase.title}</span>
                    <span className="text-[var(--accent-soft-text)] font-mono font-bold tabular-nums">
                      {phase.score !== undefined ? `${phase.score} / 100` : '-- / 100'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] leading-relaxed">
                    <span>
                      Mất điểm TB:{' '}
                      {phase.cpl && phase.cpl > 0 ? `${phase.cpl} cpl` : 'Đang chờ phân tích'}
                    </span>
                    <span>
                      Tỉ lệ sai lầm:{' '}
                      {phase.blunder !== undefined ? `${(phase.blunder * 100).toFixed(1)}%` : '--%'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Thời gian suy nghĩ TB:</span>
            </div>
            <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
              {profile?.featureVector?.averageThinkingTimeMs && profile.featureVector.averageThinkingTimeMs > 0
                ? `${(profile.featureVector.averageThinkingTimeMs / 1000).toFixed(1)}s / nước`
                : '-- s / nước'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Chẩn đoán Điểm yếu & Lời khuyên (flat section, no card-in-card) */}
      <section className="space-y-4">
        <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-[var(--accent-gold)]" />
          Phân Tích Điểm Yếu & Lời Khuyên
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            <h3 className="text-xs font-bold text-[var(--accent-soft-text)] flex items-center gap-1.5 mb-2.5">
              <CheckCircle2 className="w-4 h-4" />
              Điểm mạnh nổi bật
            </h3>
            <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
              {(profile?.weaknessAnalysis?.strengths || ['Khai cuộc tự tin và chủ động']).map((s, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-[var(--accent-primary)] font-bold">•</span>
                  <span className="leading-relaxed">{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            <h3 className="text-xs font-bold text-[var(--danger-text)] flex items-center gap-1.5 mb-2.5">
              <AlertTriangle className="w-4 h-4" />
              Khâu cần cải thiện
            </h3>
            <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
              {(profile?.weaknessAnalysis?.weaknesses || ['Thường để mất ưu thế ở cuối trận']).map((w, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-[var(--danger-text)] font-bold">•</span>
                  <span className="leading-relaxed">{w}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--accent-soft-bg)] border border-[var(--accent-soft-border)] text-xs text-[var(--accent-soft-text)] flex items-start gap-3">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold mb-1 leading-snug">Gợi ý rèn luyện:</p>
            <p className="leading-relaxed">
              {profile?.weaknessAnalysis?.summary || 'Tập trung rèn luyện thêm kỹ thuật cuối trận và kiểm soát thời gian thi đấu sẽ giúp thế cờ của bạn chắc chắn hơn.'}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Bài tập & Thế cờ gợi ý cá nhân hóa (flat section, cards directly inside grid) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Puzzle className="w-4 h-4 text-[var(--accent-primary)]" />
            Bài Tập Đề Xuất Cho Bạn
          </h2>
          <span className="text-xs text-[var(--text-muted)]">Dựa trên điểm yếu & Elo {user.eloRating}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {recommendations.length > 0 ? (
            recommendations.map((p) => (
              <div
                key={p.puzzleId}
                className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                      {p.title}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] text-[11px] font-mono font-bold shrink-0">
                      Elo {p.rating}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2 mb-2.5 leading-relaxed">
                    {p.description}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed italic text-pretty">
                    {p.matchReason.replace(/Elo\s+/g, 'Elo\u00A0')}
                  </p>
                </div>

                <button
                  onClick={() => onSelectTab && onSelectTab('puzzles')}
                  className="mt-4 w-full py-2.5 px-3 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)] text-[var(--text-primary)] hover:text-white border border-[var(--border-subtle)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Luyện tập thế cờ này</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          ) : (
            <div className="col-span-2 text-center py-6 text-xs text-[var(--text-muted)]">
              Đang tải bài tập phù hợp...
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
