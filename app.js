(() => {
const C = window.CONTENT, P = window.PEAR, R = window.RENDER, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 內容：部署版的 HTML 已經由 build.mjs 預先填好，本機預覽時才由這裡補上 */
const fill = (sel, html) => { const e = $(sel); if (!e.children.length) e.innerHTML = html; };
$$("[data-school]").forEach(e => e.textContent = C.schoolName);
if (C.licenseNo) $("#license").textContent = "立案字號：" + C.licenseNo;
if (!$(".course")) $("#track").insertAdjacentHTML("beforeend", R.courses(C));
fill("#jump", R.jump(C));
if ($("#course-select").options.length < 2) $("#course-select").innerHTML = R.options(C);
$("#track").addEventListener("click", e => { const a = e.target.closest("[data-course]"); if (a) $("#course-select").value = a.dataset.course; });
fill("#steps", R.steps(C));
fill("#faq-list", R.faq(C));
[["works", "#work-list"], ["teachers", "#teacher-list"]].forEach(([k, s]) => { if (C[k].length) { $("#" + k).hidden = false; fill(s, R.gallery(C[k])); } });
fill("#contact", R.contact(C));

/* 梨：固定在畫面中央，每個色塊經過時換成該色塊的畫法 */
const canvas = $("#pear"), ctx = canvas.getContext("2d"), scenes = $$(".scene"), hero = $("#hero");
const SCALE = innerWidth < 760 ? 1.5 : 2, FRAMES = calm ? 1 : 3;
const [paintSheet, paint] = P.sheet(SCALE); paint.clip(P.body);
const cache = {}, drawn = Array.from({length: FRAMES}, () => ({k: P.sheet(SCALE), v: -1}));
let version = 0, frame = 0, touched = false, queued = false, lastBoil = 0;
const art = (id, f) => {
  const key = id + f; if (cache[key]) return cache[key];
  const [k, c] = P.sheet(SCALE); (P.media[id] || (c => P.blank(c, null, f + 1)))(c, P.rng(f * 977 + 11)); return cache[key] = k;
};
const mine = f => { const d = drawn[f]; if (d.v !== version) { const [k, c] = d.k; c.clearRect(0, 0, P.W, P.H); P.blank(c, paintSheet, f + 1); d.v = version; } return d.k[0]; };
const size = () => { const b = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); canvas.width = b.width * d; canvas.height = b.height * d; request(); };
function request() { if (!queued) { queued = true; requestAnimationFrame(render); } }
function render() {
  queued = false;
  const b = canvas.getBoundingClientRect(); if (b.bottom < 0) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let active = 0;
  scenes.forEach((s, i) => {
    const r = s.getBoundingClientRect(), y0 = Math.max(b.top, r.top), y1 = Math.min(b.bottom, r.bottom);
    if (r.top < innerHeight / 2) active = i;
    if (y1 <= y0) return;
    const src = i ? art(s.dataset.id, frame) : mine(frame), a = (y0 - b.top) / b.height, h = (y1 - y0) / b.height;
    ctx.drawImage(src, 0, a * src.height, src.width, h * src.height, 0, a * canvas.height, canvas.width, h * canvas.height);
  });
  document.body.classList.toggle("painting", active === 0);
  document.body.classList.toggle("past", scenes[scenes.length - 1].getBoundingClientRect().bottom < innerHeight * .95);
  $$("#jump a").forEach((a, i) => i === active - 1 ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
}
// 捲動時換格，線條會像手繪動畫一樣抖動；停下就靜止
addEventListener("scroll", () => { const n = performance.now(); if (FRAMES > 1 && n - lastBoil > 120) { frame = (frame + 1) % FRAMES; lastBoil = n; } request(); }, {passive: true});
addEventListener("resize", size);
const jobs = []; for (let f = 0; f < FRAMES; f++) C.courses.forEach(c => jobs.push(() => art(c.id, f)));
const work = () => { const j = jobs.shift(); if (j) { j(); setTimeout(work, 30); } };

/* 上色 */
const COLORS = [["梨綠","#cdd63c"],["向日葵黃","#ffc21f"],["朱紅","#f0452a"],["粉紅","#ff8fb8"],["鈷藍","#2f4fd0"],["松綠","#1b7a5a"]];
let color = COLORS[0][1], last = null, hairs;
const pal = $("#palette"), cursor = $("#cursor"), seedRand = P.rng(5);
pal.innerHTML = COLORS.map(([n, c], i) => `<button type="button" class="blob" style="--c:${c}" aria-label="${n}" aria-pressed="${!i}" data-c="${c}"></button>`).join("") + '<button type="button" class="text" data-do="auto">幫我塗</button><button type="button" class="text" data-do="wash">洗掉</button>';
const dab = (x0, y0, x1, y1, col = color, h = hairs) => { P.brush(paint, x0, y0, x1, y1, col, 46, h); version++; request(); };
const tell = () => $("#mine-text").textContent = touched ? "這是你剛剛畫的梨。" : "這顆梨還沒畫完，等你補上幾筆。";
const paintMine = () => { const k = $("#mine"), d = SCALE; k.width = P.W * d; k.height = P.H * d; k.getContext("2d").drawImage(mine(0), 0, 0); tell(); };
new IntersectionObserver(e => e[0].isIntersecting && paintMine()).observe($("#mine"));

let washes = 0;
const sweep = (pts, col, ms) => new Promise(done => {
  const h = P.newBrush(seedRand), at = t => { const n = t * (pts.length - 1), i = Math.min(pts.length - 2, n | 0), u = n - i, s = u * u * (3 - 2 * u); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s]; };
  let t = 0, p = at(0), begin; const mineWash = washes;
  const step = now => { if (mineWash !== washes) return done(); begin ??= now; const goal = ms ? Math.min(1, (now - begin) / ms) : 1; while (t < goal) { t = Math.min(goal, t + .006); const q = at(t); dab(...p, ...q, col, h); p = q; } t < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
});
let autoN = 0;
const zig = (y0, y1, a, b) => { const p = []; for (let y = y0, k = 0; y <= y1; y += 26, k++) p.push([k % 2 ? b : a, y]); return p; };
pal.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.c) { color = b.dataset.c; $$(".blob").forEach(x => x.setAttribute("aria-pressed", x === b)); cursor.style.background = color; }
  if (b.dataset.do === "wash") { washes++; paint.clearRect(0, 0, P.W, P.H); version++; touched = false; request(); }
  if (b.dataset.do === "auto") { touched = true; const y = [90, 200, 300, 390][autoN++ % 4]; sweep(zig(y, y + 110, 40, 360), color, calm ? 0 : 900); }
});
const pos = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * P.W, (e.clientY - b.top) / b.height * P.H]; };
canvas.addEventListener("pointerdown", e => { if (e.button) return; hairs = P.newBrush(Math.random); last = pos(e); touched = true; canvas.setPointerCapture(e.pointerId); dab(last[0] - 1, last[1], last[0] + 1, last[1]); e.preventDefault(); });
canvas.addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") { cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; const b = canvas.clientWidth / P.W * 46; cursor.style.width = cursor.style.height = b + "px"; cursor.classList.add("on"); }
  if (!last) return;
  for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = pos(ev); if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2.5) continue; dab(...last, ...p); last = p; }
});
["pointerup", "pointercancel"].forEach(n => canvas.addEventListener(n, () => last = null));
canvas.addEventListener("pointerleave", () => cursor.classList.remove("on"));
addEventListener("scroll", () => cursor.classList.remove("on"), {passive: true});
cursor.style.background = color;

$("#save").addEventListener("click", () => {
  const k = document.createElement("canvas"); k.width = 1080; k.height = 1350; const c = k.getContext("2d");
  c.fillStyle = "#cdb8e8"; c.fillRect(0, 0, 1080, 1350); c.drawImage(mine(0), 100, 90, 880, 1100);
  c.fillStyle = P.INK; c.font = '700 40px "Chiron GoRound TC",sans-serif'; c.textAlign = "center"; c.fillText(C.schoolName, 540, 1280);
  k.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "my-pear.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
});

size(); tell();
// 開場先示範兩筆，其餘留白給訪客
(async () => { await sweep(zig(300, 430, 40, 330), "#cdd63c", calm ? 0 : 1300); if (!touched && !washes) await sweep([[300, 250], [330, 330], [290, 420]], "#f0452a", calm ? 0 : 500); setTimeout(work, 100); })();

/* 表單 */
// 預設送到同網站的 /api/trial（Cloudflare Pages Function，見 functions/api/trial.js）
const local = ["localhost", "127.0.0.1", ""].includes(location.hostname), form = $("#trial"), status = $("#status");
const noForm = !C.formEndpoint && location.hostname.endsWith(".github.io");
const opened = Date.now();
const say = (t, ok) => { status.textContent = t; status.className = "full status " + (ok ? "ok" : "bad"); };
if (noForm) {
  const b = form.querySelector("button"); b.disabled = true; b.textContent = "線上預約尚未開放";
  status.textContent = C.phone ? "請直接撥打 " + C.phone + " 預約試上。" : "";
}
// Cloudflare Turnstile 人機驗證：表單捲到眼前才載入，不拖慢首頁
let captcha = null;
if (C.turnstileSiteKey && !local && !noForm) new IntersectionObserver((e, o) => {
  if (!e[0].isIntersecting) return; o.disconnect();
  const box = $("#captcha");
  window.onTurnstile = () => { captcha = window.turnstile.render(box, {sitekey: C.turnstileSiteKey, language: "zh-tw", appearance: "interaction-only"}); };
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstile&render=explicit"; s.async = true; document.head.append(s);
}, {rootMargin: "600px"}).observe(form);
form.addEventListener("submit", async e => {
  e.preventDefault();
  if (noForm) return;
  if (local) return say("這是本機預覽，資料沒有送出。", false);
  const btn = form.querySelector("button"); btn.disabled = true; btn.textContent = "送出中…";
  try {
    const data = new FormData(form); data.set("elapsed", Date.now() - opened);
    const r = await fetch(C.formEndpoint || form.action, {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"}, body: new URLSearchParams(data).toString()});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw {msg: j.error};
    form.reset(); say("收到你的預約了，教室會打電話跟你約時間。", true);
  } catch (err) { say((err.msg || "沒有送出成功。") + "你填的內容還在，請再試一次" + (C.phone ? "，或直接撥打 " + C.phone : "") + "。", false); }
  if (captcha !== null) window.turnstile.reset(captcha);
  btn.disabled = false; btn.textContent = "送出預約";
});

/* 只在本機預覽時出現的待填提醒 */
if (local) {
  const miss = [["phone","電話"],["lineUrl","LINE"],["address","地址"],["hours","營業時間"],["licenseNo","立案字號"]].filter(([k]) => !C[k]).map(x => x[1]);
  if (C.schoolName === "美術教室") miss.unshift("教室名稱");
  if (C.courses.some(c => !c.price)) miss.push("學費");
  if (miss.length) { const t = $("#todo"); t.hidden = false; t.innerHTML = `<span>只有本機預覽看得到：content.js 還沒填${miss.join("、")}</span><button aria-label="關閉提醒">×</button>`; t.querySelector("button").onclick = () => t.hidden = true; }
}
})();
