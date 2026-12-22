# Nhật ký quyết định (Architecture & Project Decisions)

Tệp này lưu lại các quyết định quan trọng về định hướng sản phẩm, kiến trúc, công nghệ và triển khai của dự án **Chess Online**.

---

## DEC-001 — Khởi tạo Antigravity Harness Tầng 1
- **Ngày:** 2026-12-20
- **Bối cảnh:** Dự án đã hoàn thiện mã nguồn ở mức đồ án tốt nghiệp nhưng chưa có lớp ngữ cảnh chuẩn hóa cho việc nâng cấp tiếp theo.
- **Quyết định:** Thiết lập Tầng 1 gồm `GEMINI.md`, `MAP.md`, `contexte/decisions.md` và `livrables/` mà không chỉnh sửa hay ghi đè mã nguồn hiện có.
- **Hệ quả:** Mọi phiên làm việc sau đều đọc `MAP.md` trước khi thao tác, cập nhật `MAP.md` khi đổi cấu trúc, và ghi lại quyết định mới tại tệp này.

## DEC-002 — Định hướng nâng cấp phục vụ CV Fullstack Intern
- **Ngày:** 2026-12-20
- **Bối cảnh:** Dự án chuyển từ mục tiêu bảo vệ đồ án sang sản phẩm portfolio để ứng tuyển vị trí Fullstack Intern.
- **Quyết định:**
  - Tối ưu trải nghiệm đánh giá nhanh cho nhà tuyển dụng/Tech Lead: code sạch, cấu trúc rõ ràng, bản live demo dễ dùng thử.
  - Tập trung 3 đầu ra chính: **bản live demo**, **tài liệu kiến trúc** và **bộ test cơ bản**.
  - Ngôn ngữ: trao đổi bằng tiếng Việt; toàn bộ tài liệu công khai và tài liệu kiến trúc trên repo dùng **tiếng Anh**.
  - Quy trình làm việc: **Đề xuất → Thực hiện từng bước → Báo kết quả**.
  - Hỗ trợ cả **Web Desktop** và **Web Mobile**, giữ thiết kế thuận tiện mở rộng thành **app Android** về sau.
- **Hệ quả:** Các bước nâng cấp tiếp theo (refactor, viết tài liệu tiếng Anh, thêm test, tối ưu mobile và chọn nền tảng deploy) sẽ bám sát mục tiêu này và được ghi bổ sung khi chốt chi tiết kỹ thuật.

## DEC-003 — Hoàn thiện tài liệu kiến trúc và README tiếng Anh theo thực tế mã nguồn
- **Ngày:** 2026-12-20
- **Bối cảnh:** Bản `README.md` cũ viết bằng tiếng Việt theo khuôn đồ án và chứa 2 liên kết đã bị xóa (`docs/SRS_Document.md`, `docs/GIT_BRANCHING_STRATEGY.md`), trong khi repo chưa có tài liệu kiến trúc tiếng Anh cho nhà tuyển dụng đánh giá nhanh.
- **Quyết định:**
  - Tạo `livrables/ARCHITECTURE.md` (tiếng Anh) mô tả đầy đủ kiến trúc runtime, luồng Socket.IO/REST, Web Workers (Negamax + Stockfish 10 WASM), pipeline ML (8 đặc trưng, `StandardScaler`, K-Means `k = 4`, `WeaknessAnalyzer`), schema MongoDB và định hướng đa nền tảng.
  - Ghi đè `README.md` bằng bản tiếng Anh chuẩn portfolio, dẫn trực tiếp tới `livrables/ARCHITECTURE.md`, chuẩn hóa biến môi trường đúng theo code (`MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_*`), chưa gắn `https://chessvn.tech` làm live demo hiện hành vì đó là bản deploy báo cáo thực tập trước đây.
  - Ghi nhận minh bạch các điểm cần siết chặt trước khi deploy public (CORS đang mở `origin: true` / `*`, lệch TTL token 7 ngày so với Swagger 15 phút, trạng thái phòng nằm trong RAM đơn tiến trình, chưa có bộ test tự động).
- **Hệ quả:** Nhà tuyển dụng có thể nắm toàn bộ thiết kế và chạy thử cục bộ trong vài phút; các điểm kỹ thuật ghi nhận ở mục 8 của `ARCHITECTURE.md` làm đầu vào trực tiếp cho bước viết test và siết bảo mật tiếp theo.

## DEC-004 — Siết bảo mật, bộ test không dependency ngoài, refactor `page.tsx` và trải nghiệm Demo/PWA
- **Ngày:** 2026-12-20
- **Bối cảnh:** Khi review mã nguồn phát hiện 4 vấn đề kỹ thuật cần xử lý trước khi deploy portfolio: (1) `MatchmakingManager` tin payload `userId`/`eloRating` từ client chưa verify JWT, (2) CORS mở toàn bộ và JWT TTL lệch với cookie/Swagger, (3) chưa có test tự động + CI, (4) `page.tsx` dài 1.840 dòng kèm vài lỗi tiềm ẩn (vòng lặp `analysisByPly`, thiếu silent refresh khi F5, `seed.ts` lỗi schema).
- **Quyết định:**
  - **Bảo mật & API:** Thêm `apps/backend/src/config/cors.ts` dùng chung cho Express & Socket.IO (đọc `CLIENT_URL` allowlist); ép `join_queue` xác thực JWT và truy vấn Elo thật từ MongoDB; chuẩn hóa JWT (`2h` AccessToken để không đứt reconnect giữa ván dài + `7d` RefreshToken khớp cookie `maxAge`); đồng bộ toàn bộ `swagger.ts` sang tiếng Anh.
  - **Kiểm thử & CI:** Dùng `node:test` + `node:assert/strict` (thư viện chuẩn Node 18+, không thêm dependency ngoài) cho 4 tệp test backend (`elo`, `ml`, `cors`, `api`) và 1 tệp test frontend (`analysis`); cấu hình `.github/workflows/ci.yml`.
  - **Refactor frontend:** Tách `useAuthSession` (có silent refresh 401), `useChessClock`, `useReplayController` và `MobileTopBar`, rút `page.tsx` từ 1.840 dòng xuống 1.369 dòng (-471 dòng); sửa vòng lặp `O(N)` `analysisByPlyRef`, bỏ dead code `tournamentToast`, sửa thông báo Armageddon.
  - **Trải nghiệm Demo & Mobile/Android:** Thêm endpoint `POST /api/v1/auth/demo` + `demo-seed.service.ts` tự tạo lười (lazy-seed) tài khoản demo kèm 6 ván đã phân tích và hồ sơ ML `STABLE`; gắn nút đăng nhập Demo 1 chạm trên `AuthModal`; sửa `seed.ts`; thêm copy link mời `?room=XXXXXX`, copy FEN/PGN và PWA `manifest.json`.
- **Hệ quả:** Mã nguồn sạch, nhất quán với tài liệu, sẵn sàng cho bước deploy live demo. Cần chạy `npm test` / `npm run build` trong môi trường có Node 18+ (hoặc qua GitHub Actions) vì máy hiện tại chưa có `node`/`npm` trên PATH.

## DEC-005 — Áp dụng nguyên tắc `ponytail` (mức `full`) cho toàn dự án
- **Ngày:** 2026-12-20
- **Bối cảnh:** Dự án hướng tới portfolio gọn, sạch, dễ đọc cho nhà tuyển dụng và tránh over-engineering trong các đợt nâng cấp tiếp theo.
- **Quyết định:** Ghi cố định quy tắc `ponytail` (mức `full` mặc định: diff nhỏ nhất hoàn chỉnh, ưu tiên thư viện chuẩn/code sẵn có, grep caller trước khi sửa, ghi chú `shortcut:` khi có giới hạn, không cắt bảo mật/validation/a11y, kết phản hồi bằng 1–2 dòng bỏ qua + rủi ro) vào `GEMINI.md`.
- **Hệ quả:** Mọi phiên làm việc sau trên repo này tự động tuân thủ chuẩn tối giản mà không cần nhắc lại.

## DEC-006 — Kiểm toán và tinh chỉnh UI/UX bằng `/impeccable` (0 lỗi detector)
- **Ngày:** 2026-12-20
- **Bối cảnh:** Bộ quét `impeccable` (`detect.mjs`) phát hiện 14 lỗi anti-pattern UI trên `apps/frontend/src` (dải màu indigo/purple/violet lạc tông khỏi hệ màu Navy + Rose/Amber, `animate-bounce` ở 5 chỗ, `border-l-4` side-tab, chữ xám trên nền màu, chữ gradient) và thiếu chuẩn bề mặt trình duyệt (`:focus-visible`, `prefers-reduced-motion`, font chữ có bản sắc).
- **Quyết định:** Giữ nguyên ngôn ngữ thẩm mỹ hiện có (Deep Navy `#0B0F19`/`#16202E` + Rose `#EC4899` + Amber `#F59E0B`), nâng cấp font (`Plus Jakarta Sans` + `JetBrains Mono` qua `next/font/google`), bổ sung `:focus-visible`, `::selection`, `prefers-reduced-motion`, và xử lý sạch toàn bộ 14/14 cảnh báo detector.
- **Hệ quả:** Bộ quét `detect.mjs` trả về `0` lỗi (`[]`), đồng bộ bảng màu và khả năng truy cập bàn phím trên toàn ứng dụng mà không phá vỡ bố cục hay tính năng sẵn có.

## DEC-007 — Chuyển hệ màu sang 2 chế độ Sáng/Tối (Warm Ivory & Forest / Warm Stone & Walnut)
- **Ngày:** 2026-12-20
- **Bối cảnh:** Hệ màu cũ nền xanh đen `#0B0F19` + hồng neon `#EC4899` quá tối và mang cảm giác AI-generated. Người dùng chọn triển khai đồng thời cả phương án 1 (Warm Ivory & Forest Club — sáng mặc định) và phương án 2 (Warm Stone & Walnut — tối dịu mắt) kèm nút chuyển Sáng/Tối.
- **Quyết định:**
  - Thiết lập biến CSS ngữ nghĩa `:root` (Light) và `html.dark` (Dark) trong `apps/frontend/src/app/globals.css`, bật `darkMode: "class"` trong `tailwind.config.ts`, kèm lớp tương thích cho các màn hình phụ/modal kế thừa.
  - Tạo hook `apps/frontend/src/hooks/useTheme.ts` lưu vào `localStorage('chess_theme')` + inline anti-FOUC script trong `layout.tsx`.
  - Gắn nút đổi Sáng/Tối trên cả `Sidebar.tsx` (Desktop) và `MobileTopBar.tsx` (Mobile); `ChessBoard.tsx` tự động chuyển bàn cờ giữa gỗ xanh cổ điển (`#F0D9B5` / `#769656`) ở chế độ sáng và gỗ óc chó (`#F0D9B5` / `#B58863`) ở chế độ tối.
- **Hệ quả:** Giao diện sáng thoáng, chuẩn thẩm mỹ câu lạc bộ cờ vua cho nhà tuyển dụng đánh giá nhanh, đồng thời giữ chế độ tối dịu mắt khi chơi lâu; không còn dư âm màu hồng neon hay nền đen xanh AI.

## DEC-008 — Nâng cấp Antigravity Harness lên Tầng 2 (tối giản, không tệp thừa)
- **Ngày:** 2026-12-20
- **Bối cảnh:** Dự án bước vào giai đoạn chuẩn bị commit sạch lên GitHub và deploy Live Demo, cần đặc tả nghiệm thu, tiến độ, quy chuẩn bảo mật cục bộ, mẫu `.env.example` và quy trình kiểm tra lặp lại trước khi đẩy code.
- **Quyết định:**
  - Bổ sung `SPEC.md`, `PLAN.md`, `.agents/rules/chess-standards.md`, `.agents/skills/verify-chess/SKILL.md`, `apps/backend/.env.example` và `apps/frontend/.env.example`.
  - Bổ sung vào `.gitignore`: `!.env.example`, `*.pem`, `*.key`, `*credentials*.json`, `*secret*` và `~$*` (chặn tệp khóa tạm Word đang xuất hiện ở `docs/`).
  - Chủ động không tạo `mcp_config.json`, `.agents/hooks.json`, `sources/` hay `scripts/` ở root vì dự án không cần MCP riêng, đã có CI/skill `verify-chess`, và đã có `docs/` cùng `apps/backend/src/scripts/`.
- **Hệ quả:** Không động vào logic ứng dụng đang chạy; quét toàn bộ repo xác nhận 0 secrets rò rỉ và 0 tệp `.env` bị track trên Git.

## DEC-009 — Hoàn thiện cấu hình deploy cross-site (HTTPS cookie + cold-start UX) và rà soát Git trước push
- **Ngày:** 2026-12-20
- **Bối cảnh:** Chuẩn bị triển khai Live Demo tách domain (Frontend Vercel + Backend Render + MongoDB Atlas).
- **Quyết định:**
  - Bật `app.set('trust proxy', 1)` trong `apps/backend/src/app.ts` và đổi `sameSite` của `refreshToken` cookie (kèm `clearCookie` khi logout) thành `'none'` khi `NODE_ENV === 'production'` (`'lax'` ở development).
  - Thêm thông báo trạng thái chờ sau 3 giây trong `AuthModal.tsx` khi bấm đăng nhập Demo 1 chạm để xử lý trải nghiệm cold start trên server free tier.
- **Hệ quả:** Toàn bộ bộ `verify-chess` (15 backend tests, 5 frontend tests, `tsc`, `next build`, `detect.mjs`) đạt xanh 100%, sẵn sàng commit sạch và đẩy lên GitHub.

## DEC-010 — Thiết lập Antigravity Harness Tầng 3 (Git security & làm việc song song)
- **Ngày:** 2026-12-20
- **Bối cảnh:** Dự án đã có GitHub remote, CI tự động và các nhánh cũ (`develop`, `feature/CO-chesscom-ui-and-highlights`), cần chuẩn hóa quy trình bảo mật trước push và cách làm việc song song an toàn cho các đợt phát triển tiếp theo.
- **Quyết định:**
  - Xác nhận `.gitignore` chặn đầy đủ `.env`, `.env.local`, `node_modules/`, `.next/`, `dist/`, `.test-dist/`, `~$*`, `*.key`, `*.pem` trong khi vẫn cho phép `.env.example`.
  - Bổ sung `.agents/skills/parallel-work/SKILL.md` quy định rõ 2 chế độ làm việc song song (Git Worktree trên Windows PowerShell và `invoke_subagent` cô lập với `Workspace: "share"`/`"branch"`), cùng nguyên tắc bắt buộc xin xác nhận trước mọi lệnh Git rủi ro (`force push`, `reset --hard`, xóa nhánh/worktree).
- **Hệ quả:** Hoàn thiện trọn bộ Antigravity Harness 3 tầng (Tầng 1 + Tầng 2 + Tầng 3) cho dự án Chess Online mà không thực hiện bất kỳ thao tác Git phá hủy nào.

## DEC-011 — Tổng hợp Audit & Củng cố toàn dự án (Batch 1–3)
- **Ngày:** 2026-12-22
- **Bối cảnh:** Sau khi chuẩn bị deploy split-domain (Vercel + Render + MongoDB Atlas), thực hiện đợt rà soát bảo mật, độ tin cậy realtime/worker và vệ sinh mã nguồn chia làm 3 batch liên tiếp theo phong cách `ponytail`.
- **Quyết định:**
  - **Batch 1 & Batch 2 (Backend Security, Clock & Match Integrity):**
    - Siết `reconnect_match` qua `resolveReconnectSeat` (bắt buộc JWT cho phòng xếp hạng/giải đấu và ghế tài khoản đã đăng nhập), áp quy tắc đồng hồ FIDE kiểm tra timeout trước khi cộng increment (`applyMoveClock`), ràng buộc biên `validateTimeControl`, chuẩn hóa/giới hạn payload lưu phân tích (`MatchService.validateAnalysisPayload`), báo lỗi rõ khi thiếu `GOOGLE_CLIENT_ID`, xử lý hòa FIDE 6.9 khi hết giờ không đủ quân chiếu hết, và bổ sung kiểm thử tại `apps/backend/src/tests/match-security.test.ts`.
  - **Batch 3 (Frontend Auth/Socket/Worker & Vệ sinh Repo):**
    - `useAuthSession.ts` chỉ xóa `localStorage`/state khi `POST /api/v1/auth/refresh` trả `401`/`403`, giữ nguyên phiên khi lỗi mạng hoặc `5xx` (tránh đá văng lúc Render cold-start); `handleConfirmLogout` trong `page.tsx` gọi best-effort `POST /api/v1/auth/logout` (`credentials: 'include'`) để xóa cookie `refreshToken`.
    - `GoogleAuthProvider.tsx` & `AuthModal.tsx` không mount `<GoogleOAuthProvider clientId="">` và cô lập `useGoogleLogin` khi thiếu `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; đồng bộ toàn bộ `AuthModal` sang token CSS Sáng/Tối.
    - `useSocket.ts` & `page.tsx` thống nhất fallback `SOCKET_URL` theo `getApiUrl()`, sửa nhánh hòa FIDE 6.9 trong `resignationEvent`, và thay 2 lệnh `alert()` (`queue_error`, `tournament_cancelled`) bằng toast banner không chặn UI.
    - `useLiveAnalysis.ts` thêm `runIdRef` đơn điệu tránh vòng `processQueue` cũ chạy chồng/tắt `isAnalyzing` sai sau `resetAnalysis()`; `StockfishBridge.ts` reject tức thì tác vụ đang chờ (không chờ 400ms drain) và dọn timer 12s của `initEngine()` khi `terminate()`.
    - Xóa hàm dead code `MatchController.getUserHistory`, đồng bộ mục 8.2 của `livrables/ARCHITECTURE.md` và `apps/backend/src/config/swagger.ts` với `DEC-009`. Ghi nhận 4 tệp dead code chờ xóa thủ công (`apps/backend/src/routes/index.ts`, `apps/backend/src/routes/health.routes.ts`, `apps/backend/src/controllers/health.controller.ts`, `apps/frontend/src/services/analysis/test_analysis.ts`; giữ nguyên `services/health.service.ts` và `types/api.response.ts`).
- **Hệ quả:** Khép kín các lỗi phiên đăng nhập, lỗi GSI khi thiếu client ID, sai kết quả hòa FIDE 6.9, chặn UI bằng `alert()`, race condition phân tích trực tiếp và rò timer ở Worker; sẵn sàng chạy `verify-chess` (`npm test`, `tsc`, `next build`, `detect.mjs`) để nghiệm thu trước khi đẩy lên GitHub.








