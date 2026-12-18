// 後端測試：在 Node 裡直接執行 src/worker.js，資料庫用記憶體裡的 SQLite 模擬 D1。
// 對外連線（Turnstile、Access 公鑰）和寄信都換成假的，不會連到網路。執行：npm test
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/worker.js";

const ORIGIN = "https://art.example", TEAM = "testteam.cloudflareaccess.com", AUD = "test-aud", ADMIN = "teacher@example.com";
const kid = "k1";
const keys = await crypto.subtle.generateKey({name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256"}, true, ["sign", "verify"]);
const jwk = {...await crypto.subtle.exportKey("jwk", keys.publicKey), kid, alg: "RS256", use: "sig"};

/* ---------- 模擬 Cloudflare 的環境 ---------- */

// 和 D1 一樣的介面：prepare().bind().run()/all()/first()
function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync("migrations").sort()) sqlite.exec(fs.readFileSync("migrations/" + f, "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { const r = sqlite.prepare(sql).run(...args); return {meta: {changes: Number(r.changes)}}; },
    all: async () => ({results: sqlite.prepare(sql).all(...args).map(r => ({...r}))}),
    first: async () => { const r = sqlite.prepare(sql).get(...args); return r ? {...r} : null; }
  });
  return {prepare: sql => stmt(sql), sqlite};
}
function fakeLimiter(limit) {
  const hits = new Map();
  return {limit: async ({key}) => { hits.set(key, (hits.get(key) || 0) + 1); return {success: hits.get(key) <= limit}; }};
}
const fakeAssets = {fetch: async req => {
  let p = new URL(req.url).pathname;
  if (p.endsWith("/")) p += "index.html";
  const f = "dist" + p;
  return fs.existsSync(f) ? new Response(fs.readFileSync(f), {headers: {"Content-Type": f.endsWith(".html") ? "text/html" : "text/plain"}}) : new Response("not found", {status: 404});
}};

let env, mail, outbound, pending;
beforeEach(() => {
  mail = []; outbound = []; pending = [];
  env = {
    DB: fakeD1(), ASSETS: fakeAssets, TRIAL_LIMIT: fakeLimiter(3), RETENTION_DAYS: "180",
    EMAIL: {send: async m => { mail.push(m); return {messageId: "x"}; }},
    TURNSTILE_SECRET: "secret", NOTIFY_EMAIL: "office@example.com", NOTIFY_FROM: "notify@art.example",
    ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: `${ADMIN}, Other@Example.com`
  };
});

// 假的對外連線
globalThis.fetch = async (input, init = {}) => {
  const req = new Request(input, init), u = new URL(req.url);
  outbound.push(u.hostname);
  if (u.hostname === "challenges.cloudflare.com") {
    const f = new URLSearchParams(await req.text());
    return Response.json({success: f.get("secret") === "secret" && f.get("response") === "good", hostname: "art.example"});
  }
  if (u.hostname === TEAM && u.pathname === "/cdn-cgi/access/certs") return Response.json({keys: [jwk]});
  throw new Error("測試中不允許連到 " + u.hostname);
};

const ctx = {waitUntil: p => pending.push(p)};
const call = async (path, init = {}) => { const r = await worker.fetch(new Request(ORIGIN + path, init), env, ctx); await Promise.all(pending); return r; };

let ip = 0;
const form = (fields = {}, headers = {}) => call("/api/trial", {
  method: "POST",
  headers: {"Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", Origin: ORIGIN, "CF-Connecting-IP": `10.0.0.${++ip}`, ...headers},
  body: new URLSearchParams({name: "王小明", phone: "0912-345-678", age: "8", course: "兒童創作", time: "週六上午", note: "", consent: "同意", elapsed: "5000", "cf-turnstile-response": "good", ...fields}).toString()
});
const rows = () => env.DB.sqlite.prepare("SELECT * FROM bookings ORDER BY id").all();

const b64url = buf => Buffer.from(buf).toString("base64url");
async function jwt(claims = {}, {signWith = keys.privateKey, header = {}} = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(JSON.stringify({alg: "RS256", kid, typ: "JWT", ...header}));
  const p = b64url(JSON.stringify({iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, iat: now, nbf: now, exp: now + 600, ...claims}));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signWith, new TextEncoder().encode(h + "." + p));
  return `${h}.${p}.${b64url(sig)}`;
}
const asAdmin = async (path, init = {}, token) => call(path, {...init, headers: {"Cf-Access-Jwt-Assertion": token ?? await jwt(), ...(init.headers || {})}});
const post = (path, body, headers = {}) => asAdmin(path, {method: "POST", headers: {"Content-Type": "application/json", Origin: ORIGIN, ...headers}, body: JSON.stringify(body)});

/* ---------- 預約表單 ---------- */

test("正確的預約會存進資料庫，通知信不含個資", async () => {
  const r = await form({note: "想先看教室"});
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), {ok: true});
  assert.equal(r.headers.get("X-Frame-Options"), "DENY");
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  const [row] = rows();
  assert.equal(row.name, "王小明");
  assert.equal(row.phone, "0912-345-678");
  assert.equal(row.age, 8);
  assert.equal(row.contacted, 0);
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0].to, ["office@example.com"]);
  const text = JSON.stringify(mail[0]);
  for (const secret of ["王小明", "0912", "想先看教室", "兒童創作"]) assert.ok(!text.includes(secret), `通知信不能有「${secret}」`);
  assert.ok(mail[0].text.includes(ORIGIN + "/admin/"));
});

test("沒有 JavaScript 時直接送出表單，回一頁結果", async () => {
  const r = await form({}, {Accept: "text/html"});
  assert.equal(r.status, 200);
  assert.match(await r.text(), /收到你的預約了/);
});

test("各種不合格的送出都不會存", async () => {
  const cases = [
    [{}, {Origin: "https://evil.example"}, 403],
    [{"cf-turnstile-response": "bad"}, {}, 403],
    [{"cf-turnstile-response": ""}, {}, 403],
    [{phone: "abc"}, {}, 400],
    [{phone: "1234"}, {}, 400],
    [{age: "200"}, {}, 400],
    [{age: "8.5"}, {}, 400],
    [{name: ""}, {}, 400],
    [{name: "\u0000\u0001"}, {}, 400],
    [{consent: ""}, {}, 400],
    [{note: "x".repeat(501)}, {}, 400],
    [{note: "x".repeat(9000)}, {}, 413],
    [{}, {"Content-Type": "application/json"}, 415],
    [{website: "http://spam"}, {}, 200], // 誘餌欄位：假裝成功
    [{elapsed: "300"}, {}, 200],         // 填太快：假裝成功
    [{elapsed: "abc"}, {}, 200]
  ];
  for (const [fields, headers, status] of cases) {
    const r = await form(fields, headers);
    assert.equal(r.status, status, JSON.stringify(fields) + JSON.stringify(headers));
  }
  assert.equal(rows().length, 0);
  assert.equal(mail.length, 0);
});

test("SQL 注入字串會原樣存成文字", async () => {
  const evil = "'); DROP TABLE bookings; --";
  assert.equal((await form({name: evil})).status, 200);
  assert.equal(rows()[0].name, evil);
});

test("同一個 IP 送太多次會被擋", async () => {
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await form({}, {"CF-Connecting-IP": "10.9.9.9"})).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  assert.equal(rows().length, 3);
});

test("沒設定 TURNSTILE_SECRET 時拒收", async () => {
  delete env.TURNSTILE_SECRET;
  assert.equal((await form()).status, 503);
  assert.equal(rows().length, 0);
});

test("寄信失敗時，預約仍然存好", async () => {
  env.EMAIL = {send: async () => { throw new Error("寄不出去"); }};
  assert.equal((await form()).status, 200);
  assert.equal(rows().length, 1);
});

test("/api/trial 只接受 POST，其他 /api 網址 404", async () => {
  assert.equal((await call("/api/trial")).status, 405);
  assert.equal((await call("/api/other")).status, 404);
});

/* ---------- 後台 ---------- */

test("沒有登入憑證或憑證不對，後台一律 403", async () => {
  const other = await crypto.subtle.generateKey({name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256"}, true, ["sign", "verify"]);
  const good = await jwt();
  const [h, p] = good.split(".");
  const bad = {
    "沒有憑證": "",
    "亂碼": "a.b.c",
    "別把鑰匙簽的": await jwt({}, {signWith: other.privateKey}),
    "竄改內容": `${h}.${b64url(JSON.stringify({iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, exp: 9999999999}))}.${good.split(".")[2]}`,
    "alg none": `${b64url(JSON.stringify({alg: "none", kid}))}.${p}.`,
    "alg HS256": await jwt({}, {header: {alg: "HS256"}}),
    "不認識的 kid": await jwt({}, {header: {kid: "zzz"}}),
    "aud 不對": await jwt({aud: ["someone-else"]}),
    "iss 不對": await jwt({iss: "https://evil.cloudflareaccess.com"}),
    "已過期": await jwt({exp: Math.floor(Date.now() / 1000) - 10}),
    "還沒生效": await jwt({nbf: Math.floor(Date.now() / 1000) + 3600}),
    "不在名單的 Email": await jwt({email: "stranger@example.com"}),
    "沒有 Email": await jwt({email: ""})
  };
  for (const path of ["/admin", "/admin/", "/admin/admin.js", "/admin/api/bookings", "/admin/api/bookings.csv"]) {
    for (const [name, token] of Object.entries(bad)) {
      const r = await asAdmin(path, {}, token);
      assert.equal(r.status, 403, `${path} ${name}`);
    }
  }
});

test("後台設定沒填完整時，就算憑證正確也拒絕", async () => {
  for (const k of ["ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "ADMIN_EMAILS"]) {
    const saved = env[k]; delete env[k];
    assert.equal((await asAdmin("/admin/api/bookings")).status, 403, k);
    env[k] = saved;
  }
  env.ACCESS_TEAM_DOMAIN = "evil.example.com"; // 不是 cloudflareaccess.com 的網域不接受
  assert.equal((await asAdmin("/admin/api/bookings")).status, 403);
  assert.ok(!outbound.includes("evil.example.com"));
});

test("後台：Email 名單不分大小寫", async () => {
  assert.equal((await asAdmin("/admin/api/bookings", {}, await jwt({email: "other@example.com"}))).status, 200);
  assert.equal((await asAdmin("/admin/api/bookings", {}, await jwt({email: "TEACHER@example.com"}))).status, 200);
});

test("後台：登入後能看、標記、匯出、刪除", async () => {
  await form({note: "=HYPERLINK(\"http://evil\")"});
  await form({name: "李小華"});

  const page = await asAdmin("/admin/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /預約後台/);
  assert.match(page.headers.get("Content-Security-Policy"), /script-src 'self'/);
  assert.equal(page.headers.get("X-Robots-Tag"), "noindex");

  const list = await asAdmin("/admin/api/bookings");
  assert.equal(list.status, 200);
  const data = await list.json();
  assert.equal(data.user, ADMIN);
  assert.equal(data.retentionDays, 180);
  assert.equal(data.bookings.length, 2);
  const b = data.bookings.find(x => x.name === "王小明");

  // 跨站請求偽造：來源不符、沒有來源、不是 JSON 都拒絕
  assert.equal((await post(`/admin/api/bookings/${b.id}/contacted`, {contacted: true}, {Origin: "https://evil.example"})).status, 403);
  assert.equal((await post(`/admin/api/bookings/${b.id}/contacted`, {contacted: true}, {Origin: ""})).status, 403);
  assert.equal((await post(`/admin/api/bookings/${b.id}/contacted`, {contacted: true}, {"Content-Type": "text/plain"})).status, 415);
  assert.equal((await post(`/admin/api/bookings/${b.id}/contacted`, {contacted: "yes"})).status, 400);
  assert.equal((await post(`/admin/api/bookings/99999/contacted`, {contacted: true})).status, 404);
  assert.equal(rows().find(r => r.id === b.id).contacted, 0);

  assert.equal((await post(`/admin/api/bookings/${b.id}/contacted`, {contacted: true})).status, 200);
  assert.equal(rows().find(r => r.id === b.id).contacted, 1);

  const csv = await asAdmin("/admin/api/bookings.csv");
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("Content-Disposition"), /^attachment; filename="bookings-\d{4}-\d{2}-\d{2}\.csv"$/);
  const bytes = Buffer.from(await csv.arrayBuffer()), text = bytes.toString("utf8");
  assert.deepEqual([...bytes.subarray(0, 3)], [0xEF, 0xBB, 0xBF], "開頭要有 BOM，Excel 才會用 UTF-8 開");
  assert.ok(text.startsWith("\uFEFF編號,送出時間,聯絡人姓名"));
  assert.ok(text.includes(`"'=HYPERLINK(""http://evil"")"`), "公式要被轉成純文字");
  assert.ok(text.includes(",是\r\n"));

  assert.equal((await post(`/admin/api/bookings/${b.id}/delete`, {confirm: b.id + 1})).status, 400);
  assert.equal((await post(`/admin/api/bookings/${b.id}/delete`, {})).status, 400);
  assert.equal(rows().length, 2);
  assert.equal((await post(`/admin/api/bookings/${b.id}/delete`, {confirm: b.id})).status, 200);
  assert.deepEqual(rows().map(r => r.name), ["李小華"]);
  assert.equal((await post(`/admin/api/bookings/${b.id}/delete`, {confirm: b.id})).status, 404);

  assert.equal((await asAdmin("/admin/api/bookings", {method: "DELETE"})).status, 405);
  assert.equal((await asAdmin("/admin/api/nothing")).status, 404);
});

/* ---------- 保存期限 ---------- */

test("超過保存期限的預約，排程會自動刪除", async () => {
  const day = 864e5, ins = env.DB.sqlite.prepare("INSERT INTO bookings (created_at, name, phone, age) VALUES (?, ?, '0911111111', 5)");
  ins.run(new Date(Date.now() - 181 * day).toISOString(), "過期");
  ins.run(new Date(Date.now() - 179 * day).toISOString(), "未過期");
  await worker.scheduled({cron: "0 19 * * *"}, env, ctx);
  assert.deepEqual(rows().map(r => r.name), ["未過期"]);
});
