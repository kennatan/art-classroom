# 部署與資安設定

網站架構：

```
訪客 ─→ Cloudflare（CDN、DDoS 防護、WAF、限流）
          └─ Worker「art-classroom」
               ├─ 靜態網頁：dist/（由 build.mjs 產生，文字已預先寫進 HTML）
               ├─ /api/trial：src/trial.js（驗證 Turnstile 與欄位）─→ D1 資料庫
               │                                              └─→ 寄「有新預約」通知信（不含個資）
               └─ /admin/：src/admin.js ← Cloudflare Access（只有指定的教室人員能登入）
```

全部都在 Cloudflare 上，GitHub 裡沒有任何密碼或金鑰。PR 合併到 `main` 之後，Cloudflare 會自動：
1. 執行 `node build.mjs` 產生網頁
2. 套用 `migrations/` 裡新的資料表結構
3. 部署網頁和後端

能改網站的只有 GitHub 的 `main` 分支，所以主要防線是把 GitHub 和 Cloudflare 帳號守好（見第 7 步）。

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

後端（表單、後台、資料庫）的自動測試，要先安裝一次套件：

```bash
npm ci
```

```bash
npm test
```

分享預覽圖：放一張 1200×630 的 `og-image.png` 在根目錄，build 會自動帶入。

## 從舊版（Cloudflare Pages ＋ Google 試算表）搬過來

如果之前已經照舊版說明設定過：
1. 先照下面第 2～7 步把新的 Worker 設好，送一筆測試預約，確認後台看得到。
2. 把自訂網域從舊的 Pages 專案移除，再加到新的 Worker（第 3 步）。
3. 確認正常後，刪除舊的 Pages 專案。
4. 到 Google Apps Script → 部署 → 管理部署作業，**封存**舊的網頁應用程式，讓那個公開網址失效。
5. 舊試算表裡的預約，聯繫結束後就刪除。

## 2. 建立預約資料庫（D1）

1. Cloudflare 後台 → 儲存和資料庫 → D1 → 建立資料庫，名稱填 `art-classroom`，位置選「亞太地區」。
2. 複製資料庫 ID，換掉 `wrangler.jsonc` 裡的 `REPLACE_WITH_D1_DATABASE_ID`，透過 PR 合併到 `main`。
   這個 ID 不是密碼，可以公開；沒有你的 Cloudflare 帳號，拿到 ID 也碰不到資料。

資料表不用手動建立，第一次部署時會自動建好。

## 3. 建立 Worker，連接 GitHub 自動部署

1. Cloudflare 後台：Workers & Pages → 建立 → Workers → 匯入存放庫（Import a repository）→ 連接 GitHub，選擇這個 repo。
2. 設定：
   - 正式分支：`main`
   - 建置指令：留空（`wrangler.jsonc` 已經設定好會執行 `node build.mjs`）
   - 部署指令：`npm run deploy`
   - **非正式分支的建置：關閉**。預覽版會連到同一個正式資料庫，關掉比較安全。
3. 第一次部署完成後，到 Worker → 設定 → 網域和路由 → 新增「自訂網域」，填正式網址。網域的 DNS 要交給 Cloudflare 代管。
   `*.workers.dev` 網址已在 `wrangler.jsonc` 關閉，這種網址不在 Access 保護範圍內，請不要開啟。

如果部署紀錄顯示套用資料表結構時權限不足：到「我的設定檔 → API 權杖」，找到 Workers Builds 自動建立的權杖，加上「D1 編輯」權限。

## 4. 設定通知信（Email Routing）

1. Cloudflare 後台 → 你的網域 → 電子郵件 → 電子郵件路由 → 啟用。
2. 「目的地地址」新增教室要收通知的信箱，到那個信箱點驗證信。**只有驗證過的信箱收得到**，就算 Worker 被入侵，也沒辦法拿來寄信給別人。
3. 通知信只寫「有新預約」和後台網址，不含姓名、電話。個資不會經過 Email。

## 5. 設定人機驗證（Cloudflare Turnstile）

1. Cloudflare 後台 → Turnstile → 新增網站，網域填正式網址。小工具模式選「Managed」。
2. 把 **Site Key** 填進 `content.js` 的 `turnstileSiteKey`。
3. **Secret Key** 不要寫進程式碼，第 7 步會用到。

## 6. 設定後台登入（Cloudflare Access）

後台在 `https://你的網址/admin/`，用來查看、標記、匯出、刪除預約。

1. Cloudflare 後台 → Zero Trust（第一次進去要選方案，免費方案可用 50 人）→ 設定 → 驗證 → 登入方法：新增 **Google**。關閉「一次性 PIN」，只留 Google。
2. Zero Trust → Access → 應用程式 → 新增應用程式 → 自行託管（Self-hosted）：
   - 應用程式網域：正式網域，路徑填 `admin`（底下的網址都會一起保護）
   - 工作階段時間：建議 `8 小時` 以內
   - 政策：動作選「允許」，包含 →「電子郵件」，逐一填入能看預約的教室人員 Email。**不要用「所有人」或整個網域。**
   - 如果 Access 有提供 MFA 或安全金鑰的要求設定，建議開啟
3. 建好後，在應用程式的「概觀」複製 **Application Audience (AUD) Tag**，第 7 步會用到。
4. 每個能進後台的 Google 帳號，都要開啟兩步驟驗證，最好用通行金鑰或硬體金鑰。個資說明有寫「查看前必須通過兩步驟驗證」，這一步不能省。

Worker 自己也會再驗一次 Access 的登入憑證和 Email 名單。只要第 7 步少填任何一項，後台一律拒絕進入。

## 7. 設定密碼

Worker → 設定 → 變數與密碼 → 新增。**類型全部選「密碼」（Secret）**：

| 名稱 | 內容 |
|---|---|
| `TURNSTILE_SECRET` | Turnstile 的 Secret Key |
| `NOTIFY_EMAIL` | 收通知的信箱（第 4 步驗證過的），多個用逗號分隔 |
| `NOTIFY_FROM` | 寄件地址，用你網域的地址，例如 `notify@你的網域` |
| `ACCESS_TEAM_DOMAIN` | Zero Trust 的團隊網域，例如 `yourteam.cloudflareaccess.com`（在 Zero Trust → 設定 → 自訂頁面可以看到） |
| `ACCESS_AUD` | 第 6 步的 AUD Tag |
| `ADMIN_EMAILS` | 能進後台的 Email，多個用逗號分隔，和 Access 政策填一樣的名單 |

沒設定 `TURNSTILE_SECRET` 時，表單會直接拒收。

保存期限在 `wrangler.jsonc` 的 `RETENTION_DAYS`，預設 180 天，每天台灣時間凌晨 3 點自動刪除過期的預約。要改的話記得一起改 `privacy.html` 的說明。

## 8. 防竄改：守住能改網站的帳號

- **GitHub**：開啟兩步驟驗證，最好用通行金鑰或硬體金鑰。設定 `main` 分支保護（Settings → Rules → Rulesets）：必須透過 Pull Request、禁止 force push、禁止刪除。勾選「合併前必須通過狀態檢查」，選 `test`（`.github/workflows/test.yml`，每個 PR 自動跑後端測試）。只給需要的人寫入權限。
- **Cloudflare**：開啟兩步驟驗證。成員只給最小權限，不共用帳號。開啟部署通知（通知 → Workers），有新部署就寄信。
- **Google**：能登入後台的帳號都要開兩步驟驗證。
- 萬一內容被改：到 Worker → 部署，選上一版按「回復」，一分鐘內就能還原。回復只會還原程式，資料庫的內容和結構不受影響。

## 9. 防 DDoS 與表單濫用（Cloudflare 後台 → 你的網域）

| 位置 | 設定 |
|---|---|
| SSL/TLS | 模式選 Full (strict)，開啟 Always Use HTTPS，最低 TLS 版本 1.2 |
| Security → WAF → Rate limiting rules | 新增一條規則：URI 路徑等於 `/api/trial`，同一個 IP 10 秒內超過 3 次就封鎖。免費方案可以設一條。 |
| Security → Bots | 開啟 Bot Fight Mode |
| Security → Settings | 遭受攻擊時，暫時開啟「Under Attack Mode」 |
| DNS | 開啟 DNSSEC |

內建的 DDoS 防護不用另外設定，網域交給 Cloudflare 代管就自動生效。

想再加強可以升級 Cloudflare Pro（每月約 US$20），會多一組 Cloudflare 維護的 WAF 受管規則。不升級也夠用。

表單本身已有的防護（`src/trial.js`）：
- 檢查來源網域
- 同一個 IP 每 60 秒最多送 3 次（Worker 內建限流）
- 限制內容大小
- 誘餌欄位：機器人會填，真人看不到
- 填寫時間太短就丟棄
- Turnstile 驗證
- 伺服器端逐欄驗證
- 參數化查詢存進 D1，不會有 SQL 注入
- 後台匯出 CSV 時防止公式注入

## 10. AI SEO（讓 Google 和 AI 助理找得到、讀得懂）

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

## 11. 無障礙

已經用 axe-core 依 WCAG 2.2 AA 檢查過，沒有違規。無障礙樹的結構如下：
- 頁首、主要內容、頁尾都是地標
- 每門課是一個有名稱的區塊
- 表單欄位都有標籤
- 調色盤按鈕有名稱和選取狀態
- 梨的畫布有替代文字，鍵盤使用者可以用「幫我塗」按鈕代替手繪

新增作品或老師照片時，請在 `content.js` 填 `alt`，描述畫面內容。

## 12. 每月維運檢查

- 送一筆測試預約，確認後台看得到、Email 有收到通知
- 到後台把聯繫結束的預約刪掉
- 看 Cloudflare 的 Security Events，留意是否有異常流量
- 看 Zero Trust → 記錄 → Access，確認只有教室人員登入過後台
- 看 Search Console 有沒有錯誤
- 更新課程、學費和照片：改 `content.js` 後推送到 `main`，會自動部署
