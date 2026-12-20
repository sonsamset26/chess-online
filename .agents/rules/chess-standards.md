# Quy chuẩn kỹ thuật cục bộ — Chess Online

## 1. Bảo mật & Biên tin cậy (Trust Boundaries)
- **Zero-trust Socket & REST:** Không bao giờ tin `userId`, `username`, `role` hoặc `eloRating` từ payload client trong các luồng xếp hạng/giải đấu; luôn xác thực JWT (`verifySocketToken` / `authenticateJWT`) và đọc dữ liệu thẩm quyền từ MongoDB.
- **CORS thống nhất:** Mọi origin hợp lệ cho cả Express lẫn Socket.IO đi qua `apps/backend/src/config/cors.ts` (`CLIENT_URL`). Không mở `origin: '*'` hay `origin: true` ở production.
- **Secrets hygiene:** Tuyệt đối không ghi giá trị thật của `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID` vào mã nguồn, tài liệu hay Git. Khi thêm biến môi trường mới, cập nhật ngay `apps/backend/.env.example` hoặc `apps/frontend/.env.example`.

## 2. Kiểm thử & Thay đổi nhỏ gọn (`ponytail`)
- Dùng `node:test` + `node:assert/strict` (thư viện chuẩn Node 18+); không cài thêm framework test ngoài khi chưa có nhu cầu vượt quá `node:test`.
- Mọi logic thuần mới hoặc sửa bug không tầm thường (Elo, phân loại CPL, ML, CORS, API auth) phải có kiểm thử đi kèm và pass trước khi kết thúc tác vụ.
- Luôn grep toàn bộ caller trước khi đổi chữ ký hàm, event Socket.IO hoặc route REST.

## 3. UI/UX, Đa nền tảng & Giao diện 2 chế độ
- Dùng biến CSS ngữ nghĩa trong `apps/frontend/src/app/globals.css` (`--bg-app`, `--bg-card`, `--text-primary`, `--accent-primary`...) thay vì hardcode màu tối `#0B0F19` / `#16202E` hay hồng neon mới.
- Giữ tương phản văn bản tối thiểu WCAG AA (≥ 4.5:1), không dùng `animate-bounce`, không dùng glow màu chói trên nền tối, không dùng `userScalable: false`.
- Bảo toàn trải nghiệm cảm ứng mobile (`touch-action: none` trên bàn cờ) và ranh giới sạch HTTP/Socket.IO để sẵn sàng đóng gói Android (PWA/TWA/Capacitor).
