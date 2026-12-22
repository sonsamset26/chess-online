# Kế hoạch triển khai (PLAN) — Chess Online

## Giai đoạn 1: Nền tảng & Tài liệu kiến trúc (Hoàn tất)
- [x] Thiết lập Antigravity Harness Tầng 1 (`GEMINI.md`, `MAP.md`, `contexte/decisions.md`, `livrables/`).
- [x] Viết `livrables/ARCHITECTURE.md` bằng tiếng Anh kèm sơ đồ Mermaid, schema MongoDB, REST & Socket.IO contracts.
- [x] Viết lại `README.md` bằng tiếng Anh chuẩn portfolio Fullstack Intern.

## Giai đoạn 2: Bảo mật, Kiểm thử & CI (Hoàn tất)
- [x] Thêm CORS allowlist dùng chung (`apps/backend/src/config/cors.ts`) cho Express và Socket.IO.
- [x] Chuyển `MatchmakingManager` sang xác thực JWT + truy vấn Elo từ MongoDB; đồng bộ JWT (`2h`/`7d`) và Swagger tiếng Anh.
- [x] Xây dựng 20 unit/API tests (`node:test`) cho backend (15) & frontend (5) và sửa lỗi `-0` ở `calculateElo`.
- [x] Cấu hình `.github/workflows/ci.yml` chạy build, typecheck và test tự động.

## Giai đoạn 3: Refactor, Trải nghiệm Demo & UI/UX (Hoàn tất)
- [x] Refactor `apps/frontend/src/app/page.tsx` (-471 dòng), tách `useAuthSession`, `useChessClock`, `useReplayController`, `MobileTopBar` và sửa 4 lỗi tiềm ẩn.
- [x] Thêm endpoint `POST /api/v1/auth/demo` + nút đăng nhập Demo 1 chạm, sửa `seed.ts`, thêm link mời `?room=XXXXXX` và Copy FEN/PGN.
- [x] Bổ sung PWA `manifest.json`, áp dụng hệ giao diện 2 chế độ Sáng/Tối đạt 0 cảnh báo Impeccable.

## Giai đoạn 4: Nâng cấp Harness Tầng 2 & Tầng 3 (Hoàn tất)
- [x] Bổ sung `SPEC.md`, `PLAN.md`, `.agents/rules/chess-standards.md`, `.agents/skills/verify-chess/SKILL.md`.
- [x] Bổ sung `apps/backend/.env.example`, `apps/frontend/.env.example` và siết `.gitignore` (chặn secrets, key và tệp khóa Word `~$*`).
- [x] Thiết lập Harness Tầng 3: kiểm tra bảo mật Git, quét secrets, và bổ sung quy trình làm việc song song `.agents/skills/parallel-work/SKILL.md` (Git Worktree & Subagent cô lập).

## Giai đoạn 5: Chuẩn bị Git & Triển khai Live Demo (Đang thực hiện)
- [x] Đẩy 4 commit sạch lên `origin/main` và kích hoạt GitHub Actions CI.
- [ ] Commit & push gói sửa UI 5 tab (0 lỗi Impeccable) + bỏ Google Client ID hardcode (`GoogleAuthProvider.tsx`).
- [ ] Khởi tạo Cluster MongoDB Atlas mới, deploy Backend (Render) + Frontend (Vercel) với `sameSite: 'none'` & `trust proxy` đã cấu hình sẵn.
- [ ] Kiểm thử end-to-end bản Live Demo trên Desktop & Mobile (Demo 1 chạm, PvAI, Socket.IO, ML Radar) và cập nhật URL live + ảnh chụp vào `README.md` + `livrables/`.
