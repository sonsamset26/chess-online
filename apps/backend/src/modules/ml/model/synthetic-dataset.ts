import { PlayerFeatureVector } from '../../match/match.model';

/**
 * 8 chiều đặc trưng:
 * [0]: openingCpl
 * [1]: middlegameCpl
 * [2]: endgameCpl
 * [3]: openingBlunderRate
 * [4]: middlegameBlunderRate
 * [5]: endgameBlunderRate
 * [6]: timePressureBlunderRate
 * [7]: averageThinkingTimeMs
 */

export const CLUSTER_STYLE_NAMES: Record<number, string> = {
  0: 'Tiến công',
  1: 'Toàn diện',
  2: 'Đột biến',
  3: 'Phòng thủ',
};

export const CLUSTER_STYLE_DESCRIPTIONS: Record<number, string> = {
  0: 'Thích thế trận cởi mở, ra đòn nhanh và chủ động tạo sức ép tấn công từ sớm.',
  1: 'Lối chơi toàn diện, tính toán kỹ lưỡng và duy trì thế trận cân bằng, ít sai sót.',
  2: 'Lối chơi biến hóa, giàu cảm xúc và nhạy cảm trước áp lực đồng hồ thi đấu.',
  3: 'Lối chơi chặt chẽ, nhập cuộc cẩn trọng và ưu tiên cấu trúc phòng thủ an toàn.',
};

/**
 * Tâm chuẩn (mean vector 8 chiều) của 4 phong cách archetype theo đúng thứ tự CLUSTER_STYLE_NAMES[0..3]
 */
export const ARCHETYPE_CENTERS: readonly number[][] = [
  [25, 45, 55, 0.04, 0.12, 0.18, 0.24, 3200],  // 0: Tiến công
  [15, 22, 20, 0.02, 0.04, 0.03, 0.06, 11500], // 1: Toàn diện
  [28, 42, 85, 0.03, 0.09, 0.26, 0.32, 6500],  // 2: Đột biến
  [12, 68, 35, 0.01, 0.19, 0.08, 0.14, 8000],  // 3: Phòng thủ
];

const ARCHETYPE_JITTERS: readonly number[][] = [
  [6, 10, 12, 0.02, 0.04, 0.05, 0.06, 600],
  [4, 5, 5, 0.01, 0.02, 0.01, 0.03, 1800],
  [7, 9, 15, 0.02, 0.03, 0.06, 0.07, 1200],
  [3, 14, 8, 0.01, 0.05, 0.03, 0.04, 1400],
];

const ARCHETYPE_MINS: readonly number[][] = [
  [5, 15, 20, 0, 0, 0, 0, 1000],
  [3, 8, 5, 0, 0, 0, 0, 5000],
  [10, 15, 40, 0, 0, 0, 0, 2000],
  [2, 30, 10, 0, 0, 0, 0, 3000],
];

/**
 * Tạo tập dữ liệu Bootstrap (120 mẫu) mô phỏng 4 phong cách cờ vua điển hình
 * giúp hệ thống có thể khởi động lạnh (Cold-start) ngay lập tức
 */
export function generateBootstrapProfiles(): number[][] {
  const dataset: number[][] = [];

  function addJitter(val: number, jitter: number, min = 0): number {
    return Math.max(min, val + (Math.random() * 2 - 1) * jitter);
  }

  for (let archetypeIdx = 0; archetypeIdx < ARCHETYPE_CENTERS.length; archetypeIdx++) {
    const center = ARCHETYPE_CENTERS[archetypeIdx];
    const jitter = ARCHETYPE_JITTERS[archetypeIdx];
    const mins = ARCHETYPE_MINS[archetypeIdx];
    for (let i = 0; i < 30; i++) {
      dataset.push(center.map((val, fIdx) => addJitter(val, jitter[fIdx], mins[fIdx])));
    }
  }

  return dataset;
}

export function vectorToArray(vec: PlayerFeatureVector): number[] {
  return [
    vec.openingCpl || 0,
    vec.middlegameCpl || 0,
    vec.endgameCpl || 0,
    vec.openingBlunderRate || 0,
    vec.middlegameBlunderRate || 0,
    vec.endgameBlunderRate || 0,
    vec.timePressureBlunderRate || 0,
    vec.averageThinkingTimeMs || 0,
  ];
}
