# 美術教室招生網站

同一顆梨，七種畫法。網頁本身不需要安裝任何套件。

- 教室資料、課程、常見問題：`content.js`
- 文字轉成 HTML：`render.js`（瀏覽器與部署共用）
- 梨的七種畫法：`pear.js`
- 互動與表單：`app.js`
- 後端（Cloudflare Worker）：`src/worker.js`
  - 預約表單：`src/trial.js`，存進 D1 資料庫並寄通知信
  - 教室後台：`src/admin.js`＋`admin/`，用 Cloudflare Access 登入
- 資料表結構：`migrations/`（部署時自動套用）
- Cloudflare 設定：`wrangler.jsonc`
- 後端測試：`test/`，執行 `npm ci` 後跑 `npm test`
- 部署、資安、AI SEO 設定步驟：**`DEPLOY.md`**

本機預覽：在這個資料夾執行 `python -m http.server 5174`，再開啟 http://localhost:5174

部署：PR 合併到 `main` 後，Cloudflare 會自動建置、套用資料表結構並部署。
