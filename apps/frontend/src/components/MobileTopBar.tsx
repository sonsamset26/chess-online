import React from 'react';
import { Menu, Crown, ScrollText, Flag, ArrowLeft, Volume2, VolumeX, Sun, Moon } from 'lucide-react';
import { ActiveTab } from './Sidebar';
import { GameModeSelection } from './PlayMenu';
import { ActiveMatch } from '../hooks/useSocket';
import { MatchRecord } from './HistoryView';
import { ReplayOrigin } from '../hooks/useReplayController';
import { ThemeMode } from '../hooks/useTheme';

interface MobileTopBarProps {
  activeTab: ActiveTab;
  activeMode: GameModeSelection | null;
  activeMatch: ActiveMatch | null;
  replayMatch: MatchRecord | null;
  replayOrigin: ReplayOrigin | null;
  moveCount: number;
  isMuted: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSidebar: () => void;
  onExitReplay: () => void;
  onToggleMute: () => void;
  onOpenMoveHistory: () => void;
  onOpenResign: () => void;
  onOpenLeave: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  activeTab,
  activeMode,
  activeMatch,
  replayMatch,
  replayOrigin,
  moveCount,
  isMuted,
  theme,
  onToggleTheme,
  onOpenSidebar,
  onExitReplay,
  onToggleMute,
  onOpenMoveHistory,
  onOpenResign,
  onOpenLeave,
}) => {
  return (
    <header className="md:hidden flex items-center justify-between p-2 sm:p-2.5 bg-[var(--bg-sidebar)] rounded-2xl border border-[var(--border-subtle)] mb-1.5 shadow-sm shrink-0">
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenSidebar}
          className="p-2 rounded-xl bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] transition-colors active:scale-95"
          title="Menu Điều Hướng"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="w-5 h-5 text-[var(--accent-primary)]" />
        </button>
        <div className="flex items-center gap-1.5 font-extrabold text-sm text-[var(--text-primary)]">
          <Crown className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>Chess Online</span>
        </div>
      </div>

      {replayMatch && activeTab === 'play' ? (
        <div className="flex items-center gap-1.5">
          <button
            onClick={onExitReplay}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-bold transition-colors active:scale-95 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {replayOrigin?.source === 'tournament_detail'
                ? 'Về Sơ đồ'
                : replayOrigin?.source === 'game_over'
                ? 'Về menu'
                : 'Về lịch sử'}
            </span>
          </button>
        </div>
      ) : (activeMode || activeMatch) && activeTab === 'play' ? (
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleTheme}
            className="p-1.5 px-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)] transition-colors active:scale-95"
            title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--accent-gold)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
          </button>

          <button
            onClick={onToggleMute}
            className="p-1.5 px-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)] transition-colors active:scale-95"
            title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-[var(--danger-text)]" /> : <Volume2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
          </button>

          <button
            onClick={onOpenMoveHistory}
            className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] border border-[var(--accent-soft-border)] text-xs font-bold transition-colors active:scale-95"
            title="Xem Lịch sử nước đi"
            aria-label="Xem lịch sử nước đi"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span className="font-mono text-[11px] tabular-nums">({moveCount})</span>
          </button>

          <button
            onClick={onOpenResign}
            className="p-1.5 px-2 rounded-xl bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] border border-[var(--accent-gold-border)] transition-colors active:scale-95"
            title="Đầu hàng"
            aria-label="Đầu hàng"
          >
            <Flag className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onOpenLeave}
            className="p-1.5 px-2 rounded-xl bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)] transition-colors active:scale-95"
            title="Rời phòng"
            aria-label="Rời phòng"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleTheme}
            className="p-1.5 px-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)] transition-colors active:scale-95"
            title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--accent-gold)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
          </button>
          <button
            onClick={onToggleMute}
            className="p-1.5 px-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)] transition-colors active:scale-95"
            title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-[var(--danger-text)]" /> : <Volume2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
          </button>
        </div>
      )}
    </header>
  );
};
