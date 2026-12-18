# 部署與資安設定

網站架構：

```
訪客 ─→ Cloudflare（CDN、DDoS 防護、WAF、限流）
          ├─ 靜態網頁：dist/（由 build.mjs 產生，文字已預先寫進 HTML）
          └─ /api/trial：functions/api/trial.js（驗證 Turnstile 與欄位）
                 └─→ Google Apps Script（帶密鑰）─→ Google 試算表＋Email 通知
```

網站沒有資料庫、沒有後台登入頁，能改內容的只有 GitHub 上的程式碼。攻擊面因此很小，所以主要防線是把 GitHub 和 Cloudflare 帳號守好（見第 6 步）。

---

## 1. 填好 `content.js`

至少要填：`schoolName`、`siteUrl`（正式網址）、`phone`、`address`、`city`、`hours`、`licenseNo`、`turnstileSiteKey`、各課程的 `price`。

本機預覽：

```bash
python -m http.server 5174
```

接著打開 http://localhost:5174。畫面上會列出還沒填的欄位。

檢查部署版的輸出：

```bash
node build.mjs
```

有缺的欄位會顯示 ⚠。

分享預覽圖：放一張 1200×630 的 `og-image.png` 在根目錄，build 會自動帶入。

## 2. 建立 Cloudflare Pages 專案

1. Cloudflare 後台：Workers & Pages → 建立 → Pages → 連接 GitHub，選擇這個 repo。
2. 正式分支設為 `main`，建置指令填 `node build.mjs`，輸出目錄填 `dist`。
3. 部署完成後，到「自訂網域」加上正式網址。網域的 DNS 要交給 Cloudflare 代管，才享有 DDoS 防護和 WAF。

## 3. 設定表單收件（Google 試算表＋Email）

1. 新建一份 Google 試算表，選單「擴充功能 → Apps Script」，把 `docs/apps-script.gs` 的內容整份貼上。
2. 專案設定 → 指令碼屬性，新增兩項：
   - `TOKEN`：一長串亂碼，可以用 `openssl rand -hex 32` 產生
   - `NOTIFY_EMAIL`：要接收通知的教室信箱
3. 部署 → 新增部署作業 → 類型選「網頁應用程式」。執行身分選「我」，存取權選「所有人」，然後複製網址。
   這個網址必須開放存取，Cloudflare 才送得進來。沒有正確 TOKEN 的請求一律拒收。

## 4. 設定人機驗證（Cloudflare Turnstile）

1. Cloudflare 後台 → Turnstile → 新增網站，網域填正式網址。小工具模式選「Managed」。
2. 把 **Site Key** 填進 `content.js` 的 `turnstileSiteKey`。
3. **Secret Key** 不要寫進程式碼，下一步會用到。

## 5. 設定環境變數

Pages 專案 → 設定 → 變數與密碼（正式環境），三項都選「加密」：

| 名稱 | 內容 |
|---|---|
| `TURNSTILE_SECRET` | Turnstile 的 Secret Key |
| `FORWARD_URL` | 第 3 步的 Apps Script 網址 |
| `FORWARD_TOKEN` | 和 Apps Script 的 `TOKEN` 相同 |

設定完要重新部署一次。沒設定 `TURNSTILE_SECRET` 的時候，表單 API 會直接拒收，不會在沒驗證的狀態下運作。

## 6. 防竄改：守住能改網站的帳號

- **GitHub**：開啟兩步驟驗證。設定 `main` 分支保護（Settings → Branches）：必須透過 Pull Request、禁止 force push、禁止刪除。只給需要的人寫入權限。
- **Cloudflare**：開啟兩步驟驗證。成員只給最小權限，不共用帳號。開啟部署通知（Notifications → Pages），有新部署就寄信。
- **Google**：放試算表和 Apps Script 的帳號也要開兩步驟驗證。
- 萬一內容被改：到 Pages 的部署紀錄，對上一版按「Rollback」，一分鐘內就能還原。

## 7. 防 DDoS 與表單濫用（Cloudflare 後台 → 你的網域）

| 位置 | 設定 |
|---|---|
| SSL/TLS | 模式選 Full (strict)，開啟 Always Use HTTPS，最低 TLS 版本 1.2 |
| Security → WAF → Rate limiting rules | 新增一條規則：URI 路徑等於 `/api/trial`，同一個 IP 10 秒內超過 3 次就封鎖。免費方案可以設一條。 |
| Security → Bots | 開啟 Bot Fight Mode |
| Security → Settings | 遭受攻擊時，暫時開啟「Under Attack Mode」 |
| DNS | 開啟 DNSSEC |

內建的 DDoS 防護不用另外設定，網域交給 Cloudflare 代管就自動生效。

表單本身已有的防護（`functions/api/trial.js`）：
- 檢查來源網域
- 限制內容大小
- 誘餌欄位：機器人會填，真人看不到
- 填寫時間太短就丟棄
- Turnstile 驗證
- 伺服器端逐欄驗證
- 轉存試算表時防止公式注入

## 8. AI SEO（讓 Google 和 AI 助理找得到、讀得懂）

這些已經自動完成：
- HTML 預先寫好全部文字，不執行 JavaScript 也讀得到
- schema.org 結構化資料：教室、7 門課程、常見問題
- `sitemap.xml`、`robots.txt`
- `llms.txt`：給 AI 讀的純文字摘要
- canonical 網址；`*.pages.dev` 預覽網址設為不收錄

上線後要手動做：
1. **Cloudflare → AI Crawl Control（或 Security → Bots 裡的 AI 爬蟲設定）**：確認**沒有**封鎖 AI 搜尋爬蟲，例如 OAI-SearchBot、ChatGPT-User、PerplexityBot、Claude-SearchBot、Google-Extended。Cloudflare 對新網域可能預設封鎖 AI 爬蟲，不關掉的話 AI 搜尋就看不到這個網站。
2. 到 **Google Search Console** 和 **Bing Webmaster Tools** 驗證網域，並提交 `sitemap.xml`。ChatGPT 搜尋和 Copilot 會參考 Bing 的索引。
3. 建立 **Google 商家檔案**。名稱、地址、電話要和網站上完全一致，這是在地搜尋最重要的一步。
4. 用 Google 的「複合式搜尋結果測試」檢查首頁的結構化資料。

## 9. 無障礙

已經用 axe-core 依 WCAG 2.2 AA 檢查過，沒有違規。無障礙樹的結構如下：
- 頁首、主要內容、頁尾都是地標
- 每門課是一個有名稱的區塊
- 表單欄位都有標籤
- 調色盤按鈕有名稱和選取狀態
- 梨的畫布有替代文字，鍵盤使用者可以用「幫我塗」按鈕代替手繪

新增作品或老師照片時，請在 `content.js` 填 `alt`，描述畫面內容。

## 10. 每月維運檢查

- 送一筆測試預約，確認試算表和 Email 都有收到
- 看 Cloudflare 的 Security Events，留意是否有異常流量
- 看 Search Console 有沒有錯誤
- 更新課程、學費和照片：改 `content.js` 後推送到 `main`，會自動部署
