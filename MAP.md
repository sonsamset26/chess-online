# Bản đồ dự án (Project Map)

Cập nhật lần cuối: 2026-12-22

> Quy tắc: Luôn đọc tệp này trước khi tìm kiếm hoặc tạo mới tệp, và cập nhật ngay khi cấu trúc thư mục/tệp thay đổi.

## Cấu trúc tổng thể

| Đường dẫn | Mục đích | Ghi chú |
|---|---|---|
| `GEMINI.md` | Quy tắc và hướng dẫn cốt lõi cho Antigravity | Tự động nạp |
| `MAP.md` | Bản đồ định vị cấu trúc dự án | Cập nhật mỗi khi cấu trúc đổi |
| `SPEC.md` | Đặc tả phạm vi, yêu cầu kỹ thuật, bảo mật và tiêu chí nghiệm thu | Harness Tầng 2 |
| `PLAN.md` | Kế hoạch triển khai theo từng giai đoạn và tiến độ hiện tại | Harness Tầng 2 |
| `.agents/rules/chess-standards.md` | Quy chuẩn bảo mật, kiểm thử và UI/UX cục bộ của dự án | Harness Tầng 2 |
| `.agents/skills/verify-chess/SKILL.md` | Skill kiểm tra chuẩn trước commit/deploy (secrets, test, build, UI) | Harness Tầng 2 |
| `.agents/skills/parallel-work/SKILL.md` | Quy trình làm việc song song bằng Git Worktree và Subagent cô lập | Harness Tầng 3 |
| `contexte/decisions.md` | Nhật ký các quyết định kiến trúc & định hướng | Ghi nhận mọi thay đổi lớn |
| `livrables/` | Nơi tập hợp sản phẩm đầu ra hoàn thiện cho CV/portfolio | Xem `livrables/ARCHITECTURE.md` |
| `livrables/ARCHITECTURE.md` | Tài liệu kiến trúc hệ thống bằng tiếng Anh (kèm Mermaid, schema, REST & Socket.IO) | Đã đối chiếu trực tiếp với code |
| `README.md` | Giới thiệu dự án, kiến trúc tổng quan và hướng dẫn cài đặt (tiếng Anh, chuẩn portfolio) | Đã đồng bộ với code thực tế |
| `.gitignore` | Loại trừ `.env`, secrets, khóa tạm `~$*`, `node_modules`, build/test artifacts khỏi Git | Cho phép `.env.example` |
| `.github/workflows/ci.yml` | GitHub Actions CI chạy build, typecheck và unit/API tests | Tự động kích hoạt khi push/PR |
| `apps/frontend/` | Ứng dụng web Next.js 14 (TypeScript, TailwindCSS) | Chi tiết bên dưới |
| `apps/backend/` | Máy chủ Express + Socket.IO + MongoDB (TypeScript) | Chi tiết bên dưới |
| `docs/` | Tài liệu đồ án sẵn có (`Báo cáo in.docx`, `SRS_Document_Chess_Online.docx`/`.pdf`, `assets/`) | Tài liệu gốc từ đồ án |

## Chi tiết `apps/frontend/`

| Đường dẫn | Mục đích |
|---|---|
| `apps/frontend/public/` | Tài nguyên tĩnh (Stockfish WASM/JS, `manifest.json` PWA) |
| `apps/frontend/src/app/` | Next.js App Router (`layout.tsx`, `page.tsx` đã refactor gọn, `not-found.tsx`, `globals.css`) |
| `apps/frontend/src/components/` | UI bàn cờ, `MobileTopBar.tsx`, `GoogleAuthProvider.tsx` (bỏ qua khi rỗng client ID), modal (`AuthModal` chuẩn token Sáng/Tối + demo 1 chạm, `FriendRoomModal` có link mời), báo cáo phân tích (copy FEN/PGN), giải đấu, hồ sơ kỳ thủ và `tabs/` |
| `apps/frontend/src/hooks/` | Custom hooks (`useTheme`, `useAuthSession`, `useChessClock`, `useReplayController`, `useSocket`, `useChessEngine`, `useLiveAnalysis`, `useGameOverFlow`, `useModalState`) |
| `apps/frontend/src/services/analysis/` | Tích hợp Stockfish (`StockfishBridge`, `AnalysisEngine`, `EvaluationService`, `MoveClassificationService`, `GameReportService`, `AnalysisCacheService`) và unit test (`__tests__/analysis.test.ts`) |
| `apps/frontend/tsconfig.test.json` | Cấu hình TypeScript riêng cho bộ unit test frontend (không thêm dependency ngoài) |
| `apps/frontend/.env.example` | Mẫu biến môi trường frontend (không chứa giá trị thật) |
| `apps/frontend/src/workers/` | Web Workers (`stockfish.worker.ts`, `analysis.worker.ts`) |
| `apps/frontend/src/data/` | Dữ liệu tĩnh (`puzzles.ts`, `lessons.ts`) |
| `apps/frontend/src/utils/` | Tiện ích (`apiUrl.ts`, `chessMaterial.ts`, `soundEffects.ts`) |

## Chi tiết `apps/backend/`

| Đường dẫn | Mục đích |
|---|---|
| `apps/backend/src/server.ts`, `app.ts` | Điểm khởi chạy HTTP/Socket.IO server và cấu hình Express |
| `apps/backend/src/config/` | Kết nối MongoDB (`db.ts`), CORS allowlist (`cors.ts`) và OpenAPI/Swagger tiếng Anh (`swagger.ts`) |
| `apps/backend/src/middlewares/` | Xác thực JWT (`auth.middleware.ts`), xử lý lỗi (`errorHandler.ts`), logger (`logger.ts`) |
| `apps/backend/src/routes/` | Định tuyến cũ chưa dùng (`index.ts`, `health.routes.ts` — dead code chờ xóa thủ công) |
| `apps/backend/src/modules/auth/` | Đăng ký, đăng nhập, tài khoản Demo 1 chạm (`demo-seed.service.ts`), JWT (2h/7d) & Google OAuth |
| `apps/backend/src/modules/user/` | Thông tin người dùng, bảng xếp hạng |
| `apps/backend/src/modules/match/` | Trận đấu realtime (`match.gateway.ts`), matchmaking zero-trust, phòng bạn bè, trận đấu giải |
| `apps/backend/src/modules/tournament/` | Quản lý giải đấu loại trực tiếp (4/8 người, Armageddon) |
| `apps/backend/src/modules/puzzle/` | Ngân hàng và xử lý bài tập cờ thế |
| `apps/backend/src/modules/ml/` | Trích xuất đặc trưng (`feature/`), K-Means + StandardScaler (`model/`), hồ sơ & phân tích điểm yếu (`profile/`), gợi ý bài tập (`recommendation/`) |
| `apps/backend/src/modules/health/` | Endpoint kiểm tra sức khỏe hệ thống |
| `apps/backend/src/tests/` | Bộ unit & API test chuẩn `node:test` (`elo.test.ts`, `ml.test.ts`, `cors.test.ts`, `api.test.ts`, `match-security.test.ts`) |
| `apps/backend/src/scripts/` | Script khởi tạo dữ liệu mẫu & tài khoản Demo (`seed.ts`) và kiểm tra giải đấu (`verify_tournament_logic.ts`) |
| `apps/backend/.env.example` | Mẫu biến môi trường backend (không chứa secrets thật) |
| `apps/backend/src/utils/`, `types/` | Tính Elo (`elo.ts`), chuẩn hóa phản hồi API (`apiResponse.ts`, `api.response.ts`) |
