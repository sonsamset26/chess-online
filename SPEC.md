# Đặc tả dự án (SPEC) — Chess Online Portfolio Upgrade

## 1. Phạm vi (Scope)
- **Trong phạm vi (In-scope):**
  - Nâng cấp nền tảng **Chess Online** (đã hoàn thiện từ đồ án tốt nghiệp) lên chuẩn portfolio cho vị trí **Fullstack Intern**.
  - Hoàn thiện 3 đầu ra chính tại `livrables/` và root repo: tài liệu kiến trúc & README tiếng Anh, bộ kiểm thử tự động + CI, và bản Live Demo sẵn sàng dùng thử nhanh (tài khoản Demo 1 chạm).
  - Siết bảo mật thực tế (CORS allowlist, xác thực JWT/DB Elo zero-trust ở Socket.IO matchmaking, đồng bộ TTL token & OpenAPI/Swagger).
  - Tối ưu UI/UX đa nền tảng (Web Desktop + Web Mobile, 2 chế độ Sáng/Tối đạt chuẩn Impeccable, PWA manifest sẵn sàng đóng gói Android về sau).
- **Ngoài phạm vi (Out-of-scope):**
  - Tách phân hệ ML sang microservice Python riêng.
  - Dựng Redis cluster cho Socket.IO đa tiến trình (ghi rõ trade-off trong `livrables/ARCHITECTURE.md`).
  - Viết ứng dụng Android native bằng Kotlin/Flutter trong giai đoạn này.

## 2. Yêu cầu chức năng & Kỹ thuật
- [x] Tài liệu kiến trúc hệ thống (`livrables/ARCHITECTURE.md`) và `README.md` bằng tiếng Anh, khớp 100% mã nguồn.
- [x] Siết bảo mật: CORS theo `CLIENT_URL`, matchmaking xác thực JWT và đọc Elo từ MongoDB, JWT `2h` Access / `7d` Refresh khớp cookie, Swagger tiếng Anh đủ route.
- [x] Bộ kiểm thử tự động không dependency ngoài (`node:test`) cho Elo, ML (`StandardScaler`, `KMeans`, `WeaknessAnalyzer`), CORS, Express API và phân loại nước đi Stockfish + GitHub Actions CI.
- [x] Refactor gọn `apps/frontend/src/app/page.tsx`, bổ sung silent refresh 401 khi F5, tài khoản Demo 1 chạm (`POST /api/v1/auth/demo`), link mời phòng bạn bè (`?room=XXXXXX`), Copy FEN/PGN.
- [x] Hệ giao diện 2 chế độ Sáng/Tối (Sage Mineral + Forest Green / Warm Stone + Walnut), bàn cờ thích ứng, PWA `manifest.json`, đạt 0 cảnh báo Impeccable.
- [ ] Triển khai bản Live Demo (Frontend + Backend + MongoDB Atlas) và gắn link công khai vào `README.md`.

## 3. Yêu cầu phi chức năng & Bảo mật
- Không lưu bất kỳ secrets, API key, JWT secret hay chuỗi kết nối MongoDB thật nào trong mã nguồn, tài liệu hoặc lịch sử Git.
- Chỉ dùng mẫu biến môi trường ẩn danh trong `apps/backend/.env.example` và `apps/frontend/.env.example`.
- Giữ chuẩn `ponytail` (mức `full`): thay đổi nhỏ nhất hoàn chỉnh, không thêm thư viện ngoài khi thư viện chuẩn/sẵn có đáp ứng đủ.
- Đảm bảo tương phản văn bản tối thiểu WCAG AA (≥ 4.5:1), hỗ trợ `:focus-visible`, `prefers-reduced-motion`, thao tác chạm bàn cờ `touch-action: none` trên mobile.

## 4. Tiêu chí nghiệm thu (Acceptance Criteria)
1. `cd apps/backend && npm test` biên dịch 0 lỗi và đạt 100% test pass.
2. `cd apps/frontend && npm run typecheck && npm test && npm run build` đạt 0 lỗi, 100% test pass.
3. Quét `impeccable/scripts/detect.mjs` trên `apps/frontend/src` trả về `0` cảnh báo và quét secrets không phát hiện rò rỉ.
4. Nhà tuyển dụng truy cập bản Live Demo có thể bấm **Demo 1 chạm** để xem ngay lịch sử 6 ván đã phân tích, biểu đồ radar ML 8 trục, giải thế cờ và đấu thử với máy trên cả Desktop lẫn Mobile.
