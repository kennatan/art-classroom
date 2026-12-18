# 美術教室招生網站

同一顆梨，七種畫法。不需要安裝任何套件。

- 教室資料、課程、常見問題：`content.js`
- 文字轉成 HTML：`render.js`（瀏覽器與部署共用）
- 梨的七種畫法：`pear.js`
- 互動與表單：`app.js`
- 表單後端：`functions/api/trial.js`（Cloudflare Pages Function）
- 表單收件（Google 試算表＋Email）：`docs/apps-script.gs`
- 部署、資安、AI SEO 設定步驟：**`DEPLOY.md`**

本機預覽：在這個資料夾執行 `python -m http.server 5174`，再開啟 http://localhost:5174

部署版：`node build.mjs` 會輸出到 `dist/`，Cloudflare Pages 會自動執行。
