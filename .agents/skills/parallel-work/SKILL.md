---
name: parallel-work
description: >-
  Quy trình làm việc đa nhiệm Tầng 3 cho dự án Chess Online bằng Git Worktree
  (nhiều phiên Antigravity độc lập theo nhánh tính năng) hoặc Subagent cô lập
  (Workspace: "share" / "branch"), kèm cổng kiểm soát chất lượng trước khi merge.
---

# Quy trình làm việc song song — Tầng 3 (`parallel-work`)

Áp dụng khi cần triển khai đồng thời từ 2 hạng mục độc lập trở lên (ví dụ: chỉnh sửa Backend deploy song song với tinh chỉnh Frontend mobile/Android, hoặc viết test song song với cập nhật tài liệu) mà không gây xung đột tệp.

## Nguyên tắc an toàn Git bắt buộc
- **Không tự ý chạy thao tác rủi ro** (`git push --force`, `git reset --hard`, `git branch -D`, `git worktree remove --force`) khi chưa có xác nhận rõ ràng của người dùng.
- Luôn giữ `apps/backend/.env` và `apps/frontend/.env.local` ở ngoài Git; mỗi worktree mới cần tự copy file `.env` / `.env.local` cục bộ nếu chạy dev server trong worktree đó.
- Quét secrets trên mọi dòng thêm mới (`git diff --cached`) trước khi commit/push.

---

## Cách 1: Git Worktree (nhiều cửa sổ Antigravity / VS Code độc lập)

### 1. Tạo worktree mới từ nhánh `main` (Windows PowerShell)
```powershell
cd c:\Document\TTTN\Chess

# Ví dụ tách 2 luồng việc độc lập:
git worktree add ..\Chess-deploy -b feature/live-demo-deploy
git worktree add ..\Chess-mobile -b feature/mobile-pwa-polish
```
Mở mỗi thư mục (`..\Chess-deploy`, `..\Chess-mobile`) trong một phiên Antigravity/VS Code riêng với phạm vi thư mục rõ ràng (`apps/backend/` vs `apps/frontend/`).

### 2. Kiểm soát chất lượng trên từng worktree trước khi merge
Chạy đầy đủ quy trình trong `.agents/skills/verify-chess/SKILL.md`:
```powershell
# Kiểm tra diff so với main
git diff main...HEAD --stat

# Chạy kiểm thử Backend / Frontend tùy phạm vi nhánh
cd apps\backend; npm.cmd test
cd ..\frontend; npm.cmd run typecheck; npm.cmd test; npm.cmd run build
```

### 3. Merge và dọn dẹp (chỉ thực hiện sau khi người dùng xác nhận)
```powershell
cd c:\Document\TTTN\Chess
git checkout main
git merge --no-ff feature/<ten-nhanh>
git push origin main

# Dọn worktree và nhánh đã merge (cần xác nhận trước khi xóa)
git worktree remove ..\Chess-<ten>
git branch -d feature/<ten-nhanh>
```

---

## Cách 2: Subagent cô lập trực tiếp trong Antigravity

Khi điều phối trong cùng một phiên chat mà không cần mở nhiều cửa sổ:
- Gọi `invoke_subagent` với tham số:
  - `Workspace: "share"` — ưu tiên cho tác vụ sửa code/build song song (tách working copy nhưng dùng chung lịch sử repo, nhẹ và nhanh).
  - `Workspace: "branch"` — khi cần bản sao cô lập hoàn toàn cho thử nghiệm lớn.
  - `Workspace: "inherit"` — chỉ dùng cho subagent chỉ đọc (review, research, audit).
- Mỗi subagent cần ghi rõ phạm vi tệp phụ trách để tránh chồng chéo khi gộp kết quả về nhánh chính.
