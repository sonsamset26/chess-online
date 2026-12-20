import React from 'react';
import {
  Zap,
  Bot,
  Users,
  Trophy,
  ChevronRight,
  Swords,
} from 'lucide-react';

export type GameModeSelection = 'online' | 'bots' | 'friend' | 'tournament';

interface PlayMenuProps {
  onSelectMode: (mode: GameModeSelection) => void;
}

export const PlayMenu: React.FC<PlayMenuProps> = ({ onSelectMode }) => {
  const menuOptions: {
    id: GameModeSelection;
    title: string;
    description: string;
    icon: any;
    iconTone: string;
    badge?: string;
  }[] = [
    {
      id: 'online',
      title: 'Đấu trực tuyến',
      description: 'Ghép cặp nhanh với đối thủ cùng trình độ Elo',
      icon: Zap,
      iconTone: 'bg-[var(--accent-soft-bg)] border-[var(--accent-soft-border)] text-[var(--accent-soft-text)]',
      badge: 'Xếp hạng',
    },
    {
      id: 'bots',
      title: 'Đấu với máy',
      description: 'Luyện tập cùng Stockfish engine với các mức từ 800 đến 2000 Elo',
      icon: Bot,
      iconTone: 'bg-[var(--bg-hover)] border-[var(--border-strong)] text-[var(--text-primary)]',
    },
    {
      id: 'friend',
      title: 'Đấu với bạn bè',
      description: 'Tạo phòng riêng hoặc chia sẻ link mời / mã phòng 6 số để đấu 1v1',
      icon: Users,
      iconTone: 'bg-[var(--accent-soft-bg)] border-[var(--accent-soft-border)] text-[var(--accent-soft-text)]',
    },
    {
      id: 'tournament',
      title: 'Đấu giải',
      description: 'Tranh tài nhánh đấu 4–8 người theo thể thức loại trực tiếp & Armageddon',
      icon: Trophy,
      iconTone: 'bg-[var(--accent-gold-bg)] border-[var(--accent-gold-border)] text-[var(--accent-gold-text)]',
    },
  ];

  return (
    <div className="w-full h-full bg-[var(--bg-card)] rounded-2xl border border-[var(--border-subtle)] p-5 flex flex-col justify-between shadow-sm overflow-y-auto custom-scrollbar select-none">
      <div>
        <div className="border-b border-[var(--border-subtle)] pb-3.5 mb-4">
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight flex items-center gap-2.5">
            <Swords className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
            <span>Chọn chế độ chơi</span>
          </h1>
          <p className="text-xs leading-relaxed text-[var(--text-muted)] mt-1">
            Đấu xếp hạng trực tuyến, luyện tập cùng máy, chơi với bạn bè hoặc tham gia giải đấu.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {menuOptions.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                onClick={() => onSelectMode(option.id)}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors duration-150 group text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`p-2.5 rounded-xl border ${option.iconTone} shrink-0 transition-transform group-hover:scale-105`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-[15px] text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                        {option.title}
                      </h2>
                      {option.badge && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)] rounded-full border border-[var(--accent-soft-border)] shrink-0">
                          {option.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)] mt-0.5">
                      {option.description}
                    </p>
                  </div>
                </div>

                <ChevronRight className="w-5 h-5 text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
