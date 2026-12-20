# Hướng dẫn dự án: Chess Online

## 1. Tổng quan & Mục tiêu
- **Bối cảnh:** Dự án nền tảng cờ vua trực tuyến thời gian thực tích hợp Stockfish WASM và học máy (K-Means + StandardScaler) chẩn đoán điểm yếu kỳ thủ; đã hoàn thành đồ án/thực tập tốt nghiệp.
- **Mục tiêu hiện tại:** Nâng cấp dự án lên mức chỉnh chu, chuyên nghiệp để đưa vào CV ứng tuyển vị trí **Fullstack Intern**.
- **Đối tượng chính:** Nhà tuyển dụng và Tech Lead vị trí Fullstack Intern (ưu tiên trải nghiệm xem nhanh: review code sạch, kiến trúc rõ ràng, bản live demo dễ dùng thử) cùng người chơi cờ trực tuyến.
- **Đầu ra mục tiêu:** Tập hợp/tham chiếu tại `livrables/`, gồm:
  1. Bản live demo (tương thích Web Desktop & Web Mobile, định hướng mở rộng thành app Android).
  2. Tài liệu kiến trúc hệ thống (viết bằng tiếng Anh).
  3. Bộ kiểm thử (test) cơ bản.

## 2. Quy tắc quản lý ngữ cảnh & bộ nhớ
- **Luôn đọc `MAP.md`** trước khi tìm kiếm, chỉnh sửa hoặc tạo mới tệp trong dự án.
- **Luôn cập nhật `MAP.md`** ngay khi thêm, đổi tên, di chuyển hoặc xóa tệp/thư mục làm thay đổi cấu trúc dự án.
- Ghi lại mọi quyết định kiến trúc, lựa chọn kỹ thuật/triển khai hoặc thay đổi quan trọng vào `contexte/decisions.md`.
- Không tự ý ghi đè tệp hoặc dữ liệu hiện có khi chưa kiểm tra hoặc chưa được người dùng xác nhận.

## 3. Cách làm việc & Công nghệ
- **Stack hiện tại:**
  - Frontend (`apps/frontend/`): Next.js 14 (App Router), React 18, TypeScript, TailwindCSS, `chess.js`, `react-chessboard`, `socket.io-client`, Google OAuth, Stockfish 10 WASM (Web Worker).
  - Backend (`apps/backend/`): Node.js, Express, TypeScript, Socket.IO, MongoDB/Mongoose, JWT, Google OAuth 2.0, Swagger UI, phân hệ ML (K-Means, StandardScaler, WeaknessAnalyzer).
- **Ngôn ngữ:**
  - Trao đổi với người dùng: **Tiếng Việt**.
  - Tài liệu công khai, README, tài liệu kiến trúc và ghi chú hướng đến nhà tuyển dụng trên repo: **Tiếng Anh**.
- **Trình duyệt ưu tiên:** Khi gửi link web cho người dùng, ưu tiên kèm link mở bằng Microsoft Edge (`microsoft-edge:https://...`).
- **Quy trình phối hợp:** Đề xuất kế hoạch ngắn → Thực hiện từng bước nhỏ gọn → Báo cáo kết quả rõ ràng sau mỗi bước.
- **Phong cách viết code (`ponytail` — mức `full` mặc định):**
  - Ưu tiên thay đổi nhỏ nhất nhưng hoàn chỉnh: tái sử dụng helper/thư viện chuẩn/dependency sẵn có, không thêm thư viện ngoài hay abstraction/cấu hình "để dành" khi chưa cần.
  - Sửa bug thì luôn grep toàn bộ caller trước rồi xử lý tận gốc; logic mới không tầm thường đi kèm kiểm thử gọn; không bao giờ cắt xén bảo mật, validation ở biên tin cậy hay khả năng truy cập (a11y).
  - Mọi shortcut có giới hạn biết trước đều ghi chú dạng `shortcut: <giới hạn>, <khi nào nâng cấp>`.
  - Kết thúc mỗi phản hồi bằng 1–2 dòng ngắn nêu rõ điều đã bỏ qua/chưa kiểm tra và rủi ro người dùng cần biết.
- **Định hướng đa nền tảng:** Giao diện và trải nghiệm phải mượt trên cả Web Desktop và Web Mobile; giữ ranh giới frontend/backend sạch để thuận tiện đóng gói hoặc mở rộng thành ứng dụng Android về sau.

## 4. Ràng buộc & Bảo mật
- Không bao giờ đưa thông tin nhạy cảm (API key, JWT secret, chuỗi kết nối DB, mật khẩu, `.env`, `.env.local`) vào mã nguồn, tài liệu hoặc lịch sử Git.
- Kiểm tra kỹ trước khi thay đổi các tính năng cốt lõi đang hoạt động ổn định.
