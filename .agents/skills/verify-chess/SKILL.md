---
name: verify-chess
description: >-
  Quy trình kiểm tra lặp lại trước khi commit, mở PR hoặc deploy bản Live Demo cho dự án Chess Online:
  quét secrets, chạy backend/frontend test + typecheck + build, chạy bộ quét Impeccable và đối chiếu MAP.md.
---

# Quy trình kiểm tra chuẩn (`verify-chess`)

Chạy tuần tự các bước sau trên Windows PowerShell (dùng `npm.cmd` nếu ExecutionPolicy chặn `npm.ps1`):

## 1. Quét rò rỉ secrets & kiểm tra Git
```powershell
git status --short
git ls-files "*env*" "*.key" "*.pem"
```
- Xác nhận không có `.env`, `.env.local`, `*.key`, `*.pem` hay tệp tạm `~$*` trong danh sách staged/tracked.
- Kiểm tra `git diff --cached` không chứa chuỗi `mongodb+srv://<user>:<pass>@`, JWT secret thật hay Google secret.

## 2. Kiểm thử Backend (`apps/backend`)
```powershell
Set-Location apps/backend
npm.cmd test
```
- Yêu cầu: `tsc` biên dịch **0 lỗi** và toàn bộ test trong `dist/tests/*.test.js` **PASS**.

## 3. Kiểm thử & Build Frontend (`apps/frontend`)
```powershell
Set-Location apps/frontend
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
- Yêu cầu: `tsc --noEmit` **0 lỗi**, unit test phân tích Stockfish **PASS**, `next build` xuất trang thành công (exit 0).

## 4. Quét chất lượng UI/UX (khi có chỉnh sửa giao diện)
```powershell
node "$env:USERPROFILE\.gemini\config\skills\impeccable\scripts\detect.mjs" --json apps/frontend/src
```
- Yêu cầu: trả về `[]` (0 cảnh báo).

## 5. Đối chiếu đồng bộ Harness
- Nếu có thêm/xóa/đổi tên tệp hoặc thư mục, cập nhật ngay `MAP.md`.
- Nếu có quyết định kiến trúc/deploy mới, ghi 1 mục ngắn vào `contexte/decisions.md` và cập nhật trạng thái trong `PLAN.md`.
