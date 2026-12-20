import React from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { PlayerColor } from '../hooks/useChessEngine';

interface GameControlsProps {
  onReset: () => void;
  onToggleColor: () => void;
  playerColor: PlayerColor;
  disabled: boolean;
}

export const GameControls: React.FC<GameControlsProps> = ({
  onReset,
  onToggleColor,
  playerColor,
  disabled,
}) => {
  return (
    <div className="flex gap-2 w-full">
      <button
        onClick={onReset}
        disabled={disabled}
        className="flex-1 flex items-center justify-center gap-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-semibold py-2 px-3 rounded-xl transition-colors shadow-sm active:scale-95 text-xs disabled:opacity-50"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Ván mới</span>
      </button>

      <button
        onClick={onToggleColor}
        disabled={disabled}
        className="flex-1 flex items-center justify-center gap-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-semibold py-2 px-3 rounded-xl border border-[var(--border-subtle)] transition-colors active:scale-95 text-xs disabled:opacity-50"
      >
        <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
        <span className="inline-flex items-center gap-1.5">
          Quân:
          <span
            className={`inline-block w-2.5 h-2.5 rounded-full border ${
              playerColor === 'w' ? 'bg-slate-100 border-slate-300' : 'bg-slate-950 border-slate-500'
            }`}
          />
          {playerColor === 'w' ? 'Trắng' : 'Đen'}
        </span>
      </button>
    </div>
  );
};
