// 網站的後端：Cloudflare Worker。
//   /api/trial  預約表單（src/trial.js）
//   /admin/…    教室後台（src/admin.js），只有通過 Cloudflare Access 登入的教室人員能進
//   其他網址     靜態網頁（dist/），由 Cloudflare 直接回應，不經過這裡
//
// 要在 Cloudflare 後台的「變數與密碼」設定（類型都選「密碼」）：
//   TURNSTILE_SECRET    Turnstile 的 Secret Key
//   NOTIFY_EMAIL        收「有新預約」通知的信箱（必須先在 Email Routing 驗證過）
//   NOTIFY_FROM         寄件地址，要用你網域的地址，例如 notify@example.com
//   ACCESS_TEAM_DOMAIN  Cloudflare Access 的團隊網域，例如 yourteam.cloudflareaccess.com
//   ACCESS_AUD          後台那個 Access 應用程式的 Application Audience (AUD) Tag
//   ADMIN_EMAILS        能進後台的 Email，多個用逗號分隔（和 Access 政策設一樣的名單）
import {trial} from "./trial.js";
import {admin} from "./admin.js";

// Worker 自己產生的回應也要帶安全標頭（靜態網頁的標頭在 _headers）
const SECURITY = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Robots-Tag": "noindex"
};
const secure = res => {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) r.headers.set(k, v);
  if (!r.headers.has("Cache-Control")) r.headers.set("Cache-Control", "no-store");
  return r;
};

export default {
  async fetch(request, env, ctx) {
    const {pathname} = new URL(request.url);
    try {
      if (pathname === "/api/trial") {
        if (request.method !== "POST") return secure(new Response("Method Not Allowed", {status: 405, headers: {Allow: "POST"}}));
        return secure(await trial(request, env, ctx));
      }
      if (pathname === "/admin" || pathname.startsWith("/admin/")) return secure(await admin(request, env));
      if (pathname.startsWith("/api/")) return secure(new Response("Not Found", {status: 404}));
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error("未預期的錯誤", pathname, err && err.stack || err);
      return secure(new Response("伺服器錯誤", {status: 500}));
    }
  },

  // 每天刪除超過保存期限的預約（天數在 wrangler.jsonc 的 RETENTION_DAYS）
  async scheduled(event, env) {
    const days = Math.max(1, Number(env.RETENTION_DAYS) || 180);
    const cutoff = new Date(Date.now() - days * 864e5).toISOString();
    const r = await env.DB.prepare("DELETE FROM bookings WHERE created_at < ?").bind(cutoff).run();
    console.log(`保存期限 ${days} 天：刪除 ${r.meta.changes} 筆`);
  }
};
