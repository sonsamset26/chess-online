import jwt from 'jsonwebtoken';
import { GameState, TimeControlConfig } from './match.types';

export const MIN_INITIAL_TIME_MS = 60_000; // 1 minute
export const MAX_INITIAL_TIME_MS = 3_600_000; // 60 minutes (well within 32-bit setTimeout limit)
export const MAX_INCREMENT_MS = 60_000; // 60 seconds

/**
 * Xác thực JWT token gửi từ client khi kết nối hoặc thực hiện hành động trên WebSocket.
 * Trả về userId nếu token hợp lệ, hoặc null nếu không hợp lệ hoặc thiếu cấu hình.
 */
export function verifySocketToken(token: string): string | null {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return null;
    const decoded: any = jwt.verify(token, secret);
    return decoded?.userId || null;
  } catch {
    return null;
  }
}

/**
 * Tính đồng hồ chuẩn FIDE: trừ thời gian suy nghĩ và kiểm tra hết giờ TRƯỚC khi cộng increment.
 */
export function applyMoveClock(
  currentTimeMs: number,
  elapsedMs: number,
  incrementMs: number
): { timedOut: boolean; nextTimeMs: number } {
  const safeElapsed = Math.max(0, elapsedMs);
  const remainingBeforeInc = currentTimeMs - safeElapsed;
  if (remainingBeforeInc <= 0) {
    return { timedOut: true, nextTimeMs: 0 };
  }
  return {
    timedOut: false,
    nextTimeMs: remainingBeforeInc + Math.max(0, incrementMs),
  };
}

/**
 * Kiểm tra biên an toàn cho thể thức thời gian khi gia nhập hàng chờ xếp hạng.
 */
export function validateTimeControl(input?: {
  initialTimeMs?: unknown;
  incrementMs?: unknown;
}): { valid: true; config: TimeControlConfig } | { valid: false; message: string } {
  const rawInitial = input?.initialTimeMs === undefined ? 600_000 : Number(input.initialTimeMs);
  const rawIncrement = input?.incrementMs === undefined ? 0 : Number(input.incrementMs);

  if (
    !Number.isFinite(rawInitial) ||
    rawInitial < MIN_INITIAL_TIME_MS ||
    rawInitial > MAX_INITIAL_TIME_MS
  ) {
    return {
      valid: false,
      message: 'Thời gian ván đấu không hợp lệ (chỉ chấp nhận từ 1 đến 60 phút).',
    };
  }

  if (!Number.isFinite(rawIncrement) || rawIncrement < 0 || rawIncrement > MAX_INCREMENT_MS) {
    return {
      valid: false,
      message: 'Thời gian cộng thêm mỗi nước không hợp lệ (chỉ chấp nhận từ 0 đến 60 giây).',
    };
  }

  return {
    valid: true,
    config: {
      initialTimeMs: Math.floor(rawInitial),
      incrementMs: Math.floor(rawIncrement),
    },
  };
}

/**
 * Xác định ghế hợp lệ khi kết nối lại phòng đấu.
 * Bắt buộc JWT đối với phòng xếp hạng, giải đấu và tài khoản đăng nhập;
 * chỉ cho phép fallback guest_* ở phòng bạn bè không tính Elo.
 */
export function resolveReconnectSeat(
  room: Pick<GameState, 'isRated' | 'tournamentContext' | 'players'>,
  verifiedUserId: string | null,
  fallbackUserId?: string
): 'w' | 'b' | null {
  if (verifiedUserId) {
    if (room.players.white.userId === verifiedUserId) return 'w';
    if (room.players.black.userId === verifiedUserId) return 'b';
    return null;
  }

  if (
    !room.isRated &&
    !room.tournamentContext &&
    typeof fallbackUserId === 'string' &&
    fallbackUserId.startsWith('guest_')
  ) {
    if (room.players.white.userId === fallbackUserId) return 'w';
    if (room.players.black.userId === fallbackUserId) return 'b';
  }

  return null;
}
