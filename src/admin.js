// 教室後台：/admin/
// 兩道關卡：
//   1. Cloudflare Access 擋在最前面，沒登入的人連 Worker 都碰不到（在 Cloudflare 後台設定，見 DEPLOY.md）
//   2. 這裡再驗一次 Access 簽發的登入憑證（JWT）和 Email 名單。就算 Access 設定被改錯，也不會門戶大開。
// 任何一項設定沒填，後台一律拒絕進入。

const json = (data, status = 200) => Response.json(data, {status});
const deny = (status, text) => new Response(text, {status, headers: {"Content-Type": "text/plain; charset=utf-8"}});

export async function admin(request, env) {
  const url = new URL(request.url);
  const user = await verifyAccess(request, env);
  if (!user) return deny(403, "沒有權限。請從正式網址登入後台。");

  const path = url.pathname;
  if (!path.startsWith("/admin/api/")) return env.ASSETS.fetch(request); // 後台頁面本身（dist/admin/）

  // 會改資料的請求：只接受本站後台頁面發出的 JSON（防跨站請求偽造）
  if (request.method === "POST") {
    if (request.headers.get("Origin") !== url.origin) return deny(403, "來源不符。");
    if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return deny(415, "格式不對。");
  } else if (request.method !== "GET") return deny(405, "Method Not Allowed");

  const db = env.DB;
  if (request.method === "GET" && path === "/admin/api/bookings") {
    const {results} = await db.prepare("SELECT id, created_at, name, phone, age, course, time, note, contacted FROM bookings ORDER BY created_at DESC LIMIT 1000").all();
    return json({user, retentionDays: Number(env.RETENTION_DAYS) || 180, bookings: results});
  }

  if (request.method === "GET" && path === "/admin/api/bookings.csv") {
    const {results} = await db.prepare("SELECT id, created_at, name, phone, age, course, time, note, contacted FROM bookings ORDER BY created_at DESC").all();
    console.log(`後台：${user} 匯出 ${results.length} 筆預約`);
    const head = ["編號", "送出時間", "聯絡人姓名", "電話", "上課者年齡", "想上的課", "方便時間", "備註", "已聯絡"];
    const rows = results.map(b => [b.id, taipei(b.created_at), b.name, b.phone, b.age, b.course, b.time, b.note, b.contacted ? "是" : "否"]);
    const csv = "\uFEFF" + [head, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n"; // BOM 讓 Excel 正確顯示中文
    return new Response(csv, {headers: {"Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookings-${new Date().toISOString().slice(0, 10)}.csv"`}});
  }

  const m = path.match(/^\/admin\/api\/bookings\/(\d{1,12})\/(contacted|delete)$/);
  if (request.method === "POST" && m) {
    const id = Number(m[1]);
    let body;
    try { body = await request.json(); } catch { return deny(400, "格式不對。"); }
    if (m[2] === "contacted") {
      if (typeof body.contacted !== "boolean") return deny(400, "格式不對。");
      const r = await db.prepare("UPDATE bookings SET contacted = ? WHERE id = ?").bind(body.contacted ? 1 : 0, id).run();
      if (!r.meta.changes) return deny(404, "找不到這筆預約。");
      console.log(`後台：${user} 把 #${id} 標為${body.contacted ? "已" : "未"}聯絡`);
      return json({ok: true});
    }
    if (body.confirm !== id) return deny(400, "請確認要刪除的編號。");
    const r = await db.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
    if (!r.meta.changes) return deny(404, "找不到這筆預約。");
    console.log(`後台：${user} 刪除 #${id}`);
    return json({ok: true});
  }

  return deny(404, "Not Found");
}

// 試算表公式注入防護：以 = + - @ 開頭的內容加上 ' 當純文字
const csvCell = v => {
  let s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const taipei = iso => new Date(iso).toLocaleString("sv-SE", {timeZone: "Asia/Taipei"}).slice(0, 16);

/* ---------- Cloudflare Access 登入憑證驗證 ---------- */

let certs = null; // {team, at, keys: Map<kid, CryptoKey>}

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const decode = s => JSON.parse(new TextDecoder().decode(b64url(s)));

async function loadCerts(team, force) {
  if (!force && certs && certs.team === team && Date.now() - certs.at < 3600e3) return certs.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error("無法取得 Access 公鑰：" + r.status);
  const keys = new Map();
  for (const k of (await r.json()).keys || []) {
    if (k.kty !== "RSA" || !k.kid) continue;
    keys.set(k.kid, await crypto.subtle.importKey("jwk", k, {name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"}, false, ["verify"]));
  }
  certs = {team, at: Date.now(), keys};
  return keys;
}

// 驗證通過回傳登入者 Email，否則回傳 null
export async function verifyAccess(request, env) {
  const team = (env.ACCESS_TEAM_DOMAIN || "").trim().toLowerCase();
  const aud = (env.ACCESS_AUD || "").trim();
  const allowed = (env.ADMIN_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
  if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) || !aud || !allowed.length) {
    console.error("後台設定不完整：ACCESS_TEAM_DOMAIN、ACCESS_AUD、ADMIN_EMAILS 都要設定");
    return null;
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || "";
  const parts = token.split(".");
  if (parts.length !== 3 || token.length > 8192) return null;
  try {
    const header = decode(parts[0]), claims = decode(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
    let keys = await loadCerts(team, false);
    if (!keys.has(header.kid)) keys = await loadCerts(team, true); // 金鑰剛輪替過
    const key = keys.get(header.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!ok) return null;
    const now = Date.now() / 1000;
    if (claims.iss !== `https://${team}`) return null;
    if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(aud)) return null;
    if (!(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return null;
    const email = String(claims.email || "").toLowerCase();
    if (!email || !allowed.includes(email)) {
      console.warn(`後台：拒絕不在名單上的帳號 ${email || "（無 Email）"}`);
      return null;
    }
    return email;
  } catch (err) {
    console.error("Access 憑證驗證失敗", err && err.message);
    return null;
  }
}
