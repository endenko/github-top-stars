# ⭐ Star Radar — Top 100 GitHub Repo (mỗi tuần & mỗi ngày)

Dashboard chi tiết hiển thị **Top 100 kho lưu trữ (repo) được sao nhiều nhất trên GitHub**,
chia theo **chủ đề** (Tất cả, AI, Android, Ứng dụng Web, Ứng dụng Mobile, Trò Chơi, Công cụ Dev, Python, JavaScript, Rust).

- Nguồn dữ liệu: **GitHub Search API** (`/search/repositories`, sort=stars).
- Lịch chạy: mỗi **tuần** (mặc định) hoặc mỗi **ngày** — xem bên dưới.
- Trang web đọc file `data/report.json` (đã nhúng offline) — mở `site/index.html` là xem được ngay, không cần server.
- Trang có nút **Làm mới trực tiếp**: gọi API trực tiếp từ trình duyệt (không cần backend).

## 🚀 Chạy pipeline (mỗi tuần/mỗi ngày)

```bash
# 1 lần toàn bộ 10 chủ đề (~1-2 phút — rate limit 10 req/phút cho API không auth)
node scripts/fetch-stars.mjs --mode weekly

# chỉ một vài chủ đề
node scripts/fetch-stars.mjs --topics all,ai,android --mode weekly

# chạy hàng ngày (trend so với ảnh chụp ngày hôm qua)
node scripts/fetch-stars.mjs --mode daily

# nhúng dữ liệu vào trang web một lần nữa (chạy sau mỗi lần fetch)
node scripts/embed.mjs

# push lên GitHub (cần token dạng env var)
GITHUB_TOKEN='github_pat_...' ./push.sh
```

Mỗi lần chạy pipeline:
1. Gọi GitHub Search API cho từng chủ đề (sort=stars, 100 repo).
2. Đọc snapshot gần nhất (trong 7 ngày cho weekly / trong 1.5 ngày cho daily) trong `data/history/<topic>/`.
3. Tính xu hướng (▲/▼ số hạng so với snapshot trước + số sao tăng thêm).
4. Ghi `data/report.json` (hợp nhất các chủ đề đã fetch trong `data/history/`).
5. `scripts/embed.mjs` nhúng `report.json` vào `site/index.html` cho dùng offline.

Gợi ý lịch chạy (cron / GitHub Actions):
- Weekly: `0 4 * * 1` (mỗi thứ Hai 04:00)
- Daily: `0 4 * * *` (mỗi ngày 04:00)

> Lưu ý: API Search không cần token nhưng giới hạn **10 request/phút**.
> Với toàn bộ 10 chủ đề, script tự chờ giữa các lần gọi (sleep 8s) — chạy một lần toàn bộ ~1-2 phút.
> Nếu muốn tăng hạn mức, đặt biến môi trường `GITHUB_TOKEN`.

## 📁 Cấu trúc

```
site/index.html, styles.css, app.js   — dashboard (offline, không build)
site/index.html                        — đã nhúng tĩnh dữ liệu từ scripts/embed.mjs
scripts/fetch-stars.mjs                — pipeline (Node, không cần npm install)
scripts/embed.mjs                      — nhúng data/report.json vào site/index.html
scripts/config.json                    — danh sách 10 chủ đề + API query
data/report.json                       — snapshot hiện tại (hợp nhất, commit vào repo)
data/history/<topic>/<date>.json       — history append-only (trend), gitignored
docs/REPORT.md                         — báo cáo chi tiết (giống cấu trúc báo cáo dự án)
```

## 🧱 Kiến trúc briefly

- **Pipeline** (Node thuần, `https`/fetch): `config.json` → `fetch-stars.mjs` → `report.json` (+ history).
- **Dashboard** (HTML/CSS/JS thuần trong `site/`): topic bar → search/filter/sort → bảng 1-100 + podium top 3 + chi tiết repo + CSV export + nút làm mới trực tiếp.
- Không có backend, không có npm, không có framework — mở `index.html` là chạy.

## 📊 Chủ đề

Tất cả · AI / Machine Learning · Android · Ứng dụng Web · Ứng dụng Mobile · Trò Chơi · Công cụ Dev · Python · JavaScript · Rust

## 📝 Lưu ý
- Số liệu là **snapshot thời điểm sinh** — GitHub không cung cấp Δ sao mỗi ngày qua API công khai; xu hướng (▲▼) so sánh thứ hạng giữa hai lần chạy pipeline liên tiếp.
- `site/index.html` được sinh ra từ pipeline nên không nên chỉnh tay vùng `<!-- BEGIN INJECTED DATA -->` — hãy chạy `node scripts/embed.mjs` lại.
