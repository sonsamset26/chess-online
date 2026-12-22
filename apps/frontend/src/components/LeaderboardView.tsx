import React from 'react';
import { Trophy } from 'lucide-react';

interface CurrentUser {
  id?: string;
  username: string;
  eloRating?: number;
}

interface LeaderboardPlayer {
  username: string;
  eloRating?: number;
  wins?: number;
  avatarUrl?: string;
}

interface LeaderboardViewProps {
  user: CurrentUser | null;
  realLeaderboard: LeaderboardPlayer[];
  isLoading: boolean;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  user,
  realLeaderboard,
  isLoading,
}) => {
  const displayPlayers = realLeaderboard.length > 0
    ? realLeaderboard.map((player, idx) => ({
        rank: idx + 1,
        name: player.username,
        elo: player.eloRating || 1200,
        wins: player.wins || 0,
        avatar: player.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(player.username)}`,
      }))
    : [
        { rank: 1, name: 'Magnus Carlsen', elo: 2882, wins: 450, avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=magnus' },
        { rank: 2, name: 'Hikaru Nakamura', elo: 2875, wins: 412, avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=hikaru' },
        { rank: 3, name: user?.username || 'Kỳ thủ', elo: user?.eloRating || 1200, wins: 12, avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=player' },
      ];

  return (
    <div className="w-full max-w-4xl mx-auto h-full overflow-hidden flex flex-col p-2 md:p-4">
      <div className="bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] p-4 md:p-6 flex flex-col h-full shadow-sm">
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] pb-3.5 mb-2">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-gold-bg)] border border-[var(--accent-gold-border)] flex items-center justify-center text-[var(--accent-gold-text)] shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Bảng xếp hạng kỳ thủ
            </h1>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Danh sách những người chơi có điểm Elo cao nhất hệ thống
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
          {isLoading ? (
            <div className="flex items-center justify-center h-48 text-[var(--text-muted)] text-xs">
              Đang tải danh sách xếp hạng...
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {displayPlayers.map((player) => (
                <li
                  key={player.rank}
                  className="flex items-center justify-between py-3 px-2 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-black tabular-nums text-xs shrink-0 ${
                        player.rank === 1
                          ? 'bg-amber-400 text-amber-950'
                          : player.rank === 2
                          ? 'bg-slate-200 text-slate-900'
                          : 'bg-[var(--accent-primary)] text-white'
                      }`}
                    >
                      #{player.rank}
                    </span>
                    <img
                      src={player.avatar}
                      alt={`Ảnh đại diện ${player.name}`}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(player.name)}`;
                      }}
                      className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[var(--text-primary)] truncate">{player.name}</p>
                      <p className="text-xs text-[var(--text-muted)] leading-snug">Thắng: {player.wins} trận</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-black text-sm md:text-base text-[var(--accent-gold-text)] font-mono tabular-nums">
                      {player.elo} Elo
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
