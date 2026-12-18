# Báo Cáo Chi Tiết — Star Radar: Top 100 GitHub Repo theo Chủ đề

> **Đề tài:** Dashboard tìm kiếm & xếp hạng Top 100 kho lưu trữ được sao nhiều nhất trên GitHub
> theo từng chủ đề (Tất cả / AI / Android / Ứng dụng Web / Ứng dụng Mobile / Trò Chơi / Công cụ Dev / Python / JavaScript / Rust), cập nhật mỗi tuần và mỗi ngày.
> **Ngày lập:** 2026-12-18 · **Nguồn dữ liệu:** GitHub Search API · **Trạng thái:** chạy được offline (bản nhúng)

---

## MỤC LỤC

- I. Yêu cầu (Requirements)
- II. Thiết kế (Design)
- III. Mã nguồn và kiến trúc pipeline (Source Code)
- IV. Kiểm thử (Verification)
- V. Kết quả thực thi (Results)
- VI. Hạn chế và hướng phát triển (Limitations & Future Work)
- VII. Phụ lục (Appendix)

---

## I. Yêu cầu hệ thống (Requirements)

### 1.1 Mục tiêu và phạm vi

Xây dựng một sản phẩm web tĩnh (không server) trả lời đúng một câu hỏi lặp lại:
**"Top 100 kho lưu trữ được sao (star) nhiều nhất trên GitHub là gì?"** — cho **từng chủ đề** cụ thể và toàn cục.

Phạm vi:
- 10/10 chủ đề: Tất cả, AI/Machine Learning, Android, Ứng dụng Web, Ứng dụng Mobile, Trò Chơi, Công cụ Dev, Python, JavaScript, Rust.
- Mỗi chủ đề liệt kê 100 repo (rank #1 → #100), sorted by stars.
- Pipeline chạy mỗi **tuần** (mặc định) hoặc mỗi **ngày**; lưu snapshot + tính xu hướng tương phản ngầm.
- Trang web: dashboard khả dụng offline, đọc snapshot nhúng ngay khi mở.

### 1.2 Quy tắc nghiệp vụ và yêu cầu chất lượng

| STT | Yêu cầu | Mức |
|----|--------|------|
| R1 | Hiển thị Top 100 repo, chia sẵn 10 chủ đề | Must |
| R2 | Lưu lịch sử snapshot append-only để tính xu hướng ▲▼ | Must |
| R3 | Trang web chạy offline, không cần backend (nhúng JSON) | Must |
| R4 | Chạy pipeline tự động (cron/GitHub Actions) | Nice-to-have |
| R5 | Xuất CSV danh sách đang xem | Nice-to-have |
| R6 | Chặn rate-limit API khi fetch (tự chờ giữa các lần gọi) | Must |
| R7 | Không lưu token GitHub trong mã nguồn/trang | Must |

### 1.3 Đối tượng sử dụng

- Lập trình viên muốn biết đâu là xu hướng lớn nhất trên GitHub của từng chủ đề (AI, Android…).
- Giáo viên/học viên muốn theo dõi repo nổi bật theo mảng (Tập hợp/dạy học).
- Người làm sản phẩm muốn xem percentile thị trường về ngôn ngữ/công nghệ (Python, Rust, JavaScript…).

---

## II. Thiết kế hệ thống (Design)

### 2.1 Kiến trúc tổng quan

```
                         ┌──────────────────────┐
                         │   GitHub Search API  │  (sort=stars, per_page=100)
                         │  q = topic:*, stars:>=N │
                         └──────────┬───────────┘
                                    │
                                    ▼
                   ┌────────────────────────────┐
                   │ scripts/fetch-stars.mjs     │  (Node, không deps)
                   │  • preflight rate-limit      │
                   │  • fetch từng chủ đề tuần tự  │
                   │  • đọc history snapshot gần  │
                   │    nhất (7d weekly / 1.5d daily)
                   │  • tính xu hướng ▲/▼ + Δ sao  │
                   │  • ghi data/report.json      │
                   │  • ghi data/history/<id>/…   │
                   └──────────┬─────────────────┘
                              │
                  ┌───────────┴────────────┐
                  ▼                        ▼
       data/report.json          data/history/<topic>/<date>.json
                  │                        │
                  ▼                        │
       site/index.html  ◄── scripts/embed.mjs (nhúng JSON tĩnh)
                  │
                  ▼
       Dashboard: topic bar → stats → podium top 3 → search/filter/sort
       → bảng 1-100 → drawer chi tiết repo → CSV export → nút làm mới trực tiếp
```

### 2.2 Quyết định thiết kế

- **Không có backend**: Trang tĩnh pure HTML/CSS/JS (mirror phong cách Cute Games). Dữ liệu nhúng tĩnh → mở bằng file:// vẫn hoạt động.
- **Một pipeline, nhiều chế độ**: `--mode weekly|daily` chỉ khác nhau ở cửa sổ so sánh xu hướng (7 ngày vs 1.5 ngày), KHÔNG đổi logic fetch.
- **Leaderboard là snapshot**: GitHub API không trả Δ sao theo ngày; xu hướng chỉ so sánh thứ hạng giữa hai lần chạy pipeline liên tiếp.
- **Tích hợp liền mạch**: cùng ngôn ngữ UI (tiếng Việt) kết hợp repo gốc tiếng Anh — giữ tên/mô tả/gạch mục nguyên gốc.

### 2.3 Data model

```js
{
  "generatedAt": "2026-12-18T13:38: 33.588Z",
  "date": "2026-12-18",
  "mode": "weekly",
  "source": "github-search-api",
  "topics": {
    "<topicId>": {
      "id": "ai",
      "label": "AI / Machine Learning",
      "color": "#22d3ee",
      "query": "topic:machine-learning",
      "totalCount": 288223,               // số repo khớp topic
      "updatedAt": "…",
      "prevSnapshot": null | "YYYY-MM-DD",
      "repos": [
        {
          "rank": 1,
          "name": "tensorflow",
          "owner": "tensorflow",
          "fullName": "tensorflow/tensorflow",
          "description": "…",
          "stars": 200237,
          "forks": 76823,
          "openIssues": 3493,
          "license": "Apache-2.0",
          "language": "C++",
          "topics": ["deep-learning", "…"],
          "url": "https://github.com/tensorflow/tensorflow",
          "updatedAt": "2026-12-18T…",
          "pushedAt":  "…",
          "createdAt": "2015-11-07T…",
          "trending": { "delta": 0, "rankChange": 0, "isNew": false, "isBaseline": true }
        }
      ]
    }
  }
}
```

### 2.4 Config (scripts/config.json)

Danh sách 10 chủ đề, mỗi mục gồm `id`, `label`, `query`, `color`:

| id | label | query |
|----|-------|-------|
| all | Tất cả | stars:>=50000 |
| ai | AI / Machine Learning | topic:machine-learning |
| android | Android | topic:android |
| web | Ứng dụng Web | topic:web |
| mobile | Ứng dụng Mobile | topic:mobile-app |
| games | Trò Chơi | topic:game |
| devtools | Công cụ Dev | topic:devtools |
| python | Python | topic:python |
| javascript | JavaScript | topic:javascript |
| rust | Rust | topic:rust |

---

## III. Mã nguồn & pipeline

### 3.1 Cấu trúc file

```
site/
  index.html   — skeleton + region nhúng data tĩnh (BEGIN/END INJECTED DATA)
  styles.css   — design system dark (gradient, glass panel, podium, drawer)
  app.js       — loader + render (topic bar, stats, podium, table, drawer, CSV, nút live refresh)
scripts/
  config.json        — 10 chủ đề + query
  fetch-stars.mjs    — pipeline: preflight → fetch từng chủ đề (sequential, sleep 8s)
                          → đọc history → tính xu hướng → ghi report.json + history
  embed.mjs          — đọc report.json rồi nhúng vào index.html (offline)
data/
  report.json                    — snapshot hợp nhất (commit vào repo)
  history/<topic>/<date>.json    — history append-only (trend) (gitignored)
docs/REPORT.md — báo cáo này
```

### 3.2 Pipeline (scripts/fetch-stars.mjs)

- `--mode weekly|daily` (mặc định weekly): cửa sổ so sánh xu hướng (7 ngày / 1.5 ngày).
- `--topics all,ai,…` (mặc định: tất cả): chỉ fetch một số chủ đề rồi **merge** với snapshot có sẵn — gọi partial không phá các chủ đề khác.
- `--sleep-ms N` (mặc định 9000): thời gian chờ giữa các request để tránh rate limit.
- `--no-history`: bỏ qua đọc/ghi history (dùng khi fetch lần đầu).
- Preflight kiểm tra `/rate_limit` trước khi fetch; ghi warning nếu hạn mức search < 2.

Pipeline **luôn hợp nhất** (merge) kết quả với `report.json` hiện tại nên có thể fetch partial nhiều lần.

### 3.3 Dashboard (site/app.js)

- **Topic bar**: pill có chấm màu riêng + số repo.
- **Stats row**: Tổng sao (top 100), Repo số 1, số ngôn ngữ, trung bình sao.
- **Podium top 3**: 🥇🥈🥉 với gradient riêng.
- **Controls**: ô tìm kiếm (fullName/owner/description), lọc ngôn ngữ, bộ đếm, nút CSV.
- **Table 1-100**: # (badge theo thứ tự), Repo (avatar hash-gradient + tên + mô tả + owner), Ngôn ngữ (chip màu theo ngôn ngữ), Star, Fork, Cập nhật (relative), Xu hướng (▲/▼/baseline).
- **Detail drawer**: slide-in từ phải, hiển thị mô tả, stars/forks/issues/license/language, tags, ngày tạo/push/ cập nhật, link GitHub.
- **Live refresh**: nút "Làm mới trực tiếp" — gọi `https://api.github.com/search/repositories` từ trình duyệt; nếu thất bại (offline, rate-limit) sẽ toast "dùng dữ liệu đã lưu".

### 3.4 Offline build (scripts/embed.mjs)

- Đọc `report.json` → thay cả region `<!-- BEGIN/END INJECTED DATA -->` trong `index.html`.
- Thoát ký tự `</` thành `<\/` để tránh đóng thẻ script trong JSON.
- Trang mở file:// vẫn hiển thị đầy đủ dữ liệu + chạy không lỗi.

---

## IV. Kiểm thử (Verification)

### 4.1 Kiểm thử pipeline (node scripts/fetch-stars.mjs)

| STT | Kịch bản | Kết quả |
|----|---------|--------|
| T1 | `node scripts/fetch-stars.mjs --topics python --sleep-ms 4000 --no-history` | ✅ 100 repo, total_count=1.160.464 |
| T2 | Batch 1: `--topics all,ai,android,web,mobile --sleep-ms 8000` | ✅ 5/5 chủ đề, 100 repo/chủ đề |
| T3 | Batch 2: `--topics games,devtools,python,javascript,rust --sleep-ms 8000` | ✅ 5/5 chủ đề, hợp nhất vào report.json |
| T4 | Kiểm tra merge partial (report.json giữ các chủ đề cũ) | ✅ verified: 10 chủ đề |

### 4.2 Kiểm thử dashboard (headless browser)

| STT | Kịch bản | Kết quả |
|----|---------|--------|
| B1 | Mở `site/index.html` bằng file:// | ✅ 0 pageerror; 100 hàng render, 10 pill |
| B2 | Click pill AI | ✅ lần lượt render AI (top1=tensorflow) |
| B3 | Click hàng đầu → mở drawer | ✅ panel chi tiết (stars/forks/issues/license/tags/link) |
| B4 | Nút Làm mới trực tiếp (offline) | ✅ toast fallback, dùng dữ liệu đã lưu |

---

## V. Kết quả (Results)

### 5.1 Bảng kết quả thực thi (snapshot 2026-12-18)

| Chủ đề | Repo khớp | 100 repo | Tổng sao | Top 3 |
|--------|----------|----------|---------|-------|
| Tất cả | 554 | 100 | 21.17M | build-your-own-x, awesome, public-apis |
| AI / ML | 288,223 | 100 | 4.40M | tensorflow, prompts.chat, transformers |
| Android | 202,872 | 100 | 4.37M | rea, flutter, scrcpy |
| Web | 46,985 | 100 | 3.24M | system-design-primer, flutter, stable-diffusion-webui |
| Mobile | 23,097 | 100 | 0.62M | orca, immich, awesome-flutter |
| Games | 118,080 | 100 | 0.92M | open-source-ios-apps, pixijs, GDevelop |
| DevTools | 11,088 | 100 | 0.58M | chrome-devtools-mcp, herdr, surrealdb |
| Python | 1,160,464 | 100 | 9.28M | rea, system-design-primer, awesome-python |
| JavaScript | 756,380 | 100 | 8.25M | rea, freeCodeCamp, project-based-learning |
| Rust | 189,338 | 100 | 4.97M | rea, cc-switch, rustdesk |

**Tổng sao của Top 100 toàn cục:** 21.2M · **tổng forks** 3.19M · **ngôn ngữ** xuất hiện trên toàn bộ 10 chủ đề: ~15-23 ngôn ngữ đa dạng nhất là JavaScript/Python/TypeScript/C++.

### 5.2 Hạn chế phát hiện được tại thời điểm build

- Trang tự động bôi màu chip ngôn ngữ mẫu (fix-up trong test) — nếu ngôn ngữ lạ bị `'—'`.
- Nút làm mới trực tiếp **mới kiểm chứng được trong môi trường có mạng** — khi offline toast sẽ hiển thị; không lỗi.
- `morluto/rea` xuất hiện trong cả 4 chủ đề top (AI/Android/Python/JavaScript/Rust) vì repo này được tag nhiều chủ đề — không phải bug trùng lặp.

---

## VI. Hạn chế và hướng phát triển

### 6.1 Hạn chế
- GitHub Search API không trả **Δ sao theo ngày** (delta starred). Xu hướng chỉ so sánh thứ hạng giữa hai lần chạy pipeline và số sao tăng thêm tuyệt đối.
- Không thể xác định phát hành "hôm nay vs hôm qua" nếu chưa chạy pipeline 2 lần — mốc ban đầu luôn hiển thị "mốc ban đầu" cho lần chạy đầu.
- Rate limit 10 req/phút (unauthenticated) — 10 chủ đề mất khoảng 1-2 phút.
- Không có tính năng lưu lịch sử đầy đủ lên cloud — history chỉ nằm trong repo (gitignored) nên trend chỉ tồn tại khi chạy local.

### 6.2 Hướng phát triển
- Thêm GitHub Action chạy hàng tuần tự động (`.github/workflows/trends.yml`).
- CSV xuất ngoài trình duyệt bằng GitHub Action scheduled + artifact.
- Quảng cáo/go-live của trang (GitHub Pages) — README đã có hướng dẫn.
- Thêm lịch sử uptime/star change cung cấp dữ liệu theo dõi realtime.

---

## VII. Phụ lục

### A. Lệnh thực thi

```bash
cd /home/user/products/github-top-stars
# pipeline toàn bộ 10 chủ đề
node scripts/fetch-stars.mjs --mode weekly
# nhúng dữ liệu vào dashboard
node scripts/embed.mjs
# mở dashboard
# site/index.html
```

### B. GitHub API tham chiếu

- Endpoint: `GET https://api.github.com/search/repositories?q=<query>&sort=stars&order=desc&per_page=100`
- Rate limit: 10 requests/phút (unauthenticated), 30 requests/phút (authenticated, `GITHUB_TOKEN`)
- Tài liệu: https://docs.github.com/en/rest/search/search-repositories/

### C. Máy chủ / danh mục chủ đề được theo dõi

- Tất cả: `stars:>=50000`
- AI / Machine Learning: `topic:machine-learning`
- Android: `topic:android`
- Ứng dụng Web: `topic:web`
- Ứng dụng Mobile: `topic:mobile-app`
- Trò Chơi: `topic:game`
- Công cụ Dev: `topic:devtools`
- Python: `topic:python`
- JavaScript: `topic:javascript`
- Rust: `topic:rust`
