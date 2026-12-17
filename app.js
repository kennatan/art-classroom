(() => {
const C = window.CONTENT, P = window.PEAR, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GROUND = {crayon:["#2f4fd0","#ffffff"], collage:["#ff7a45","#26122e"], sketch:["#e7e8ec","#26122e"], water:["#c5e6ec","#26122e"], oil:["#17433a","#f4f7dc"], comic:["#ff8fb8","#26122e"], clay:["#4a2030","#ffe9da"]};

/* 內容 */
$$("[data-school]").forEach(e => e.textContent = C.schoolName);
if (C.licenseNo) $("#license").textContent = "立案字號：" + C.licenseNo;
$("#track").insertAdjacentHTML("beforeend", C.courses.map((c, i) => {
  const [bg, fg] = GROUND[c.id] || ["#cdb8e8", P.INK], s = [...c.short];
  return `<section class="scene course" id="course-${i}" data-id="${esc(c.id)}" style="--bg:${bg};--fg:${fg}"><p class="big" aria-hidden="true"><span>${esc(s[0] || "")}</span><span>${esc(s.slice(1).join(""))}</span></p><div class="band"><div class="lead"><h2>${esc(c.name)}</h2><p>${esc(c.desc)}</p></div><div class="side"><p>${[c.age, c.schedule, c.price || "學費請洽教室"].filter(Boolean).map(esc).join("<br>")}</p><a href="#book" data-course="${esc(c.name)}">預約這門課</a></div></div></section>`;
}).join(""));
$("#jump").innerHTML = C.courses.map((c, i) => `<a href="#course-${i}">${esc(c.short)}</a>`).join("");
C.courses.forEach(c => $("#course-select").add(new Option(c.name)));
$("#track").addEventListener("click", e => { const a = e.target.closest("[data-course]"); if (a) $("#course-select").value = a.dataset.course; });
$("#steps").innerHTML = C.steps.map(s => `<li><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join("");
$("#faq-list").innerHTML = C.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
[["works", "#work-list"], ["teachers", "#teacher-list"]].forEach(([k, s]) => {
  if (!C[k].length) return; $("#" + k).hidden = false;
  $(s).innerHTML = C[k].map(w => `<figure><img src="${esc(w.image)}" alt="${esc(w.title)}" loading="lazy"><figcaption><b>${esc(w.title)}</b>${esc(w.note || "")}</figcaption></figure>`).join("");
});
const rows = [];
if (C.phone) rows.push(["電話", `<a href="tel:${esc(C.phone.replace(/[^\d+]/g, ""))}">${esc(C.phone)}</a>`]);
if (C.lineUrl) rows.push(["LINE", `<a href="${esc(C.lineUrl)}" target="_blank" rel="noopener">加入好友</a>`]);
if (C.email) rows.push(["Email", `<a href="mailto:${esc(C.email)}">${esc(C.email)}</a>`]);
if (C.address) rows.push(["地址", `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(C.address)}" target="_blank" rel="noopener">${esc(C.address)}</a>`]);
if (C.hours) rows.push(["時間", esc(C.hours)]);
$("#contact").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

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
const local = ["localhost", "127.0.0.1", ""].includes(location.hostname), form = $("#trial"), status = $("#status");
const noForm = !C.formEndpoint && location.hostname.endsWith(".github.io");
if (noForm) {
  const b = form.querySelector("button"); b.disabled = true; b.textContent = "線上預約尚未開放";
  status.textContent = C.phone ? "請直接撥打 " + C.phone + " 預約試上。" : "";
}
form.addEventListener("submit", async e => {
  e.preventDefault();
  const say = (t, ok) => { status.textContent = t; status.className = "full status " + (ok ? "ok" : "bad"); };
  if (noForm) return;
  if (local) return say("這是本機預覽，資料沒有送出。", false);
  const btn = form.querySelector("button"); btn.disabled = true; btn.textContent = "送出中…";
  try {
    const r = await fetch(C.formEndpoint || "/", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"}, body: new URLSearchParams(new FormData(form)).toString()});
    if (!r.ok) throw new Error(r.status);
    form.reset(); say("收到你的預約了，教室會打電話跟你約時間。", true);
  } catch { say("沒有送出成功，你填的內容還在。請再試一次" + (C.phone ? "，或直接撥打 " + C.phone : "") + "。", false); }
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
