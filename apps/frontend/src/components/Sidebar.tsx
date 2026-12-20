import React from 'react';
import {
  Gamepad2,
  Puzzle,
  GraduationCap,
  Trophy,
  History,
  User,
  Crown,
  LogOut,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { ThemeMode } from '../hooks/useTheme';

export type ActiveTab = 'play' | 'puzzles' | 'learn' | 'leaderboard' | 'history' | 'profile';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: { username: string; eloRating: number; avatarUrl?: string } | null;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  user,
  onOpenAuthModal,
  onLogout,
  theme,
  onToggleTheme,
  isOpenMobile = false,
  onCloseMobile,
}) => {
  const navItems: { id: ActiveTab; label: string; icon: any; badge?: string }[] = [
    { id: 'play', label: 'Chơi cờ', icon: Gamepad2 },
    { id: 'puzzles', label: 'Giải thế cờ', icon: Puzzle, badge: 'Hot' },
    { id: 'learn', label: 'Học cờ', icon: GraduationCap },
    { id: 'profile', label: 'Hồ sơ kỳ thủ', icon: Crown },
    { id: 'leaderboard', label: 'Xếp hạng', icon: Trophy },
    { id: 'history', label: 'Lịch sử', icon: History },
  ];

  const handleTabClick = (tab: ActiveTab) => {
    onSelectTab(tab);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  return (
    <>
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden transition-opacity duration-300"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-64 md:w-60 h-[100dvh] bg-[var(--bg-sidebar)] text-[var(--text-primary)] border-r border-[var(--border-subtle)] flex flex-col justify-between p-3 shrink-0 select-none shadow-2xl md:shadow-none transition-transform duration-300 ease-in-out ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-2 py-2 mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-primary)] flex items-center justify-center text-white shadow-sm shrink-0">
                <Crown className="w-5 h-5 fill-white/15" />
              </div>
              <div>
                <span className="font-extrabold text-base md:text-lg text-[var(--text-primary)] tracking-tight block">
                  Chess Online
                </span>
              </div>
            </div>

            <button
              onClick={onCloseMobile}
              aria-label="Đóng menu điều hướng"
              className="md:hidden p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1.5 mt-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl transition-colors duration-200 font-bold text-sm text-left ${
                    isActive
                      ? 'bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] ring-1 ring-[var(--accent-soft-border)]'
                      : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-[var(--accent-gold-bg)] text-[var(--accent-gold-text)] rounded-full border border-[var(--accent-gold-border)]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Theme Switcher + User Footer */}
        <div className="border-t border-[var(--border-subtle)] pt-3 mt-auto space-y-2.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[var(--accent-gold)]" />
            ) : (
              <Moon className="w-4 h-4 text-[var(--accent-primary)]" />
            )}
            <span>{theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}</span>
          </button>

          {user ? (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <div
                onClick={() => handleTabClick('profile')}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition-opacity"
                title="Xem hồ sơ phong cách ML"
              >
                <img
                  src={user.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.username)}`}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.username)}`;
                  }}
                  className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] shrink-0 object-cover border border-[var(--border-subtle)]"
                />
                <div className="min-w-0">
                  <p className="font-bold text-xs text-[var(--text-primary)] truncate">{user.username}</p>
                  <p className="text-[11px] text-[var(--accent-gold-text)] font-mono font-bold tabular-nums">
                    Elo: {user.eloRating}
                  </p>
                </div>
              </div>

              <button
                onClick={onLogout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="p-2 hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--danger-text)] rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                onOpenAuthModal();
                if (onCloseMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-bold text-xs tracking-wide shadow-sm active:scale-95 transition-colors"
            >
              <User className="w-4 h-4" />
              <span>Đăng nhập / Đăng ký</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
