// 預約表單：POST /api/trial
// 檢查順序：來源網域 → 每個 IP 的送出次數 → 格式與大小 → 誘餌欄位與填寫時間 → Turnstile 人機驗證 → 逐欄驗證 → 存進 D1 → 寄通知信。

const LIMITS = {name: 50, phone: 20, age: 3, course: 50, time: 100, note: 500};
const MIN_FILL_MS = 2500; // 真人不可能在 2.5 秒內填完表單

const wantsJson = req => (req.headers.get("Accept") || "").includes("application/json");
const page = (title, text) => `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/style.css"></head><body><main class="doc"><h1>${title}</h1><p>${text}</p><p><a href="/">回首頁</a></p></main></body></html>`;
const reply = (req, status, error) => {
  if (wantsJson(req)) return Response.json(error ? {ok: false, error} : {ok: true}, {status});
  // 沒有 JavaScript 的瀏覽器直接送出表單時，回一頁簡單的結果（error 都是本檔寫死的文字，不含使用者輸入）
  return new Response(error ? page("沒有送出成功", error + "請回上一頁修改後再送出。") : page("收到你的預約了", "教室會打電話跟你約試上時間。"),
    {status, headers: {"Content-Type": "text/html; charset=utf-8"}});
};

export async function trial(request, env, ctx) {
  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") || "";

  // 1. 只接受從本站頁面送出的表單（擋掉別的網站偷用這個 API）
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return reply(request, 403, "來源不符。");

  // 2. 同一個 IP 短時間送太多次就擋（Cloudflare 防火牆的限流規則是第一道，這是第二道）
  if (env.TRIAL_LIMIT) {
    const {success} = await env.TRIAL_LIMIT.limit({key: ip || "unknown"});
    if (!success) return reply(request, 429, "送出太多次了，請稍後再試。");
  }

  // 3. 格式與大小
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("application/x-www-form-urlencoded")) return reply(request, 415, "格式不對。");
  const body = await request.text();
  if (body.length > 8000) return reply(request, 413, "內容太長。");
  const f = new URLSearchParams(body);

  // 4. 誘餌欄位有值、或填得太快：當作機器人，假裝成功但不存
  const elapsed = Number(f.get("elapsed"));
  if (f.get("website") || (f.has("elapsed") && !(elapsed >= MIN_FILL_MS))) return reply(request, 200);

  // 5. Turnstile 人機驗證：沒設定金鑰就拒收，避免忘了設定而門戶大開
  if (!env.TURNSTILE_SECRET) return reply(request, 503, "線上預約暫時無法使用。");
  const token = f.get("cf-turnstile-response") || "";
  if (!token || token.length > 2048) return reply(request, 403, "請先完成人機驗證。");
  const check = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: token, remoteip: ip})
  }).then(r => r.json()).catch(() => ({success: false}));
  if (!check.success || (check.hostname && check.hostname !== url.hostname)) return reply(request, 403, "人機驗證沒有通過。");

  // 6. 逐欄驗證（前端的檢查可以被繞過，這裡才算數）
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

  // 7. 存進 D1（參數化查詢，不會有 SQL 注入）
  try {
    await env.DB.prepare("INSERT INTO bookings (created_at, name, phone, age, course, time, note) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(new Date().toISOString(), d.name, d.phone, age, d.course, d.time, d.note).run();
  } catch (err) {
    console.error("預約存檔失敗", err && err.message);
    return reply(request, 502, "沒有送出成功。");
  }

  // 8. 寄通知信：只說「有新預約」，不放姓名電話，個資不經過 Email。寄信失敗不影響預約已經存好。
  ctx.waitUntil(notify(env, url.origin));
  return reply(request, 200);
}

async function notify(env, origin) {
  if (!env.EMAIL || !env.NOTIFY_EMAIL || !env.NOTIFY_FROM) return console.warn("沒有設定 NOTIFY_EMAIL 或 NOTIFY_FROM，這次沒有寄通知信");
  try {
    await env.EMAIL.send({
      from: {name: "網站預約通知", email: env.NOTIFY_FROM},
      to: env.NOTIFY_EMAIL.split(",").map(s => s.trim()).filter(Boolean),
      subject: "有新的試上預約",
      text: `網站有一筆新的試上預約。\n\n請到後台查看：${origin}/admin/\n\n為了保護個人資料，這封信不含預約內容。`
    });
  } catch (err) {
    console.error("通知信寄送失敗", err && err.message);
  }
}
