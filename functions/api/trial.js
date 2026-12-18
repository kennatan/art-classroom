// 預約表單的後端：Cloudflare Pages Function，網址是 /api/trial。
// 檢查順序：來源網域 → 格式與大小 → 誘餌欄位與填寫時間 → Turnstile 人機驗證 → 逐欄驗證 → 轉存到 Google 試算表。
//
// 需要在 Cloudflare Pages 的「設定 → 環境變數」設定（都選「加密」）：
//   TURNSTILE_SECRET  Turnstile 的 Secret Key
//   FORWARD_URL       Google Apps Script 部署後的網址（見 docs/apps-script.gs）
//   FORWARD_TOKEN     自己產生的一長串亂碼，和 Apps Script 的 TOKEN 相同

const LIMITS = {name: 50, phone: 20, age: 3, course: 50, time: 100, note: 500};
const MIN_FILL_MS = 2500; // 真人不可能在 2.5 秒內填完表單

const wantsJson = req => (req.headers.get("Accept") || "").includes("application/json");
const page = (title, text) => `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/style.css"></head><body><main class="doc"><h1>${title}</h1><p>${text}</p><p><a href="/">回首頁</a></p></main></body></html>`;
const reply = (req, status, error) => {
  const headers = {"Cache-Control": "no-store"};
  if (wantsJson(req)) return Response.json(error ? {ok: false, error} : {ok: true}, {status, headers});
  // 沒有 JavaScript 的瀏覽器直接送出表單時，回一頁簡單的結果（error 都是本檔寫死的文字，不含使用者輸入）
  headers["Content-Type"] = "text/html; charset=utf-8";
  return new Response(error ? page("沒有送出成功", error + "請回上一頁修改後再送出。") : page("收到你的預約了", "教室會打電話跟你約試上時間。"), {status, headers});
};

export async function onRequestPost({request, env}) {
  const url = new URL(request.url);

  // 1. 只接受從本站頁面送出的表單（擋掉別的網站偷用這個 API）
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return reply(request, 403, "來源不符。");

  // 2. 格式與大小
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("application/x-www-form-urlencoded")) return reply(request, 415, "格式不對。");
  const body = await request.text();
  if (body.length > 8000) return reply(request, 413, "內容太長。");
  const f = new URLSearchParams(body);

  // 3. 誘餌欄位有值、或填得太快：當作機器人，假裝成功但不存
  const elapsed = Number(f.get("elapsed"));
  if (f.get("website") || (f.has("elapsed") && !(elapsed >= MIN_FILL_MS))) return reply(request, 200);

  // 4. Turnstile 人機驗證：沒設定金鑰就拒收，避免忘了設定而門戶大開
  if (!env.TURNSTILE_SECRET) return reply(request, 503, "線上預約暫時無法使用。");
  const token = f.get("cf-turnstile-response") || "";
  if (!token || token.length > 2048) return reply(request, 403, "請先完成人機驗證。");
  const check = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get("CF-Connecting-IP") || ""})
  }).then(r => r.json()).catch(() => ({success: false}));
  if (!check.success || (check.hostname && check.hostname !== url.hostname)) return reply(request, 403, "人機驗證沒有通過。");

  // 5. 逐欄驗證（前端的檢查可以被繞過，這裡才算數）
  const d = {};
  for (const [k, max] of Object.entries(LIMITS)) {
    d[k] = (f.get(k) || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
    if (d[k].length > max) return reply(request, 400, "有欄位太長。");
  }
  if (!d.name) return reply(request, 400, "請填聯絡人姓名。");
  if (!/^[0-9+()#\- ]{8,20}$/.test(d.phone) || (d.phone.match(/\d/g) || []).length < 8) return reply(request, 400, "電話格式不對。");
  const age = Number(d.age);
  if (!Number.isInteger(age) || age < 3 || age > 99) return reply(request, 400, "年齡請填 3 到 99。");
  if (f.get("consent") !== "同意") return reply(request, 400, "請勾選同意個人資料說明。");

  // 6. 轉存到 Google 試算表，並由 Apps Script 寄信通知教室
  if (!env.FORWARD_URL || !env.FORWARD_TOKEN) return reply(request, 503, "線上預約暫時無法使用。");
  const saved = await fetch(env.FORWARD_URL, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({token: env.FORWARD_TOKEN, data: {...d, age}})
  }).then(r => r.json()).catch(() => ({ok: false}));
  if (!saved.ok) return reply(request, 502, "沒有送出成功。");
  return reply(request, 200);
}
