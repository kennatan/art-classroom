// 同一顆梨的七種畫法。全部用程式畫在 400×500 的座標裡，沒有使用圖檔。
window.PEAR = (() => {
const W = 400, H = 500, INK = "#26122e";
const BODY = "M204 72C236 70 252 98 256 140C262 198 344 226 344 332C344 422 278 466 202 466C122 466 58 420 58 330C58 228 142 198 148 140C152 100 172 74 204 72Z";
const LEAF = "M216 46C242 10 292 10 318 34C290 64 248 70 216 46Z";
const STEM = "M204 78C200 54 206 34 224 14";
const body = new Path2D(BODY), leaf = new Path2D(LEAF), stem = new Path2D(STEM);
const probe = document.createElement("canvas").getContext("2d");
const inside = (x, y) => probe.isPointInPath(body, x, y);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// 可重複的亂數：同一個 seed 會畫出同一張
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const ramp = (cols, t) => { const n = clamp(t) * (cols.length - 1), i = Math.min(cols.length - 2, n | 0); return mix(cols[i], cols[i + 1], n - i); };

const outline = d => {
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d);
  const len = p.getTotalLength(), n = Math.round(len / 6);
  return Array.from({length: n}, (_, i) => { const q = p.getPointAtLength(i / n * len); return [q.x, q.y]; });
};
const bodyPts = outline(BODY), leafPts = outline(LEAF);
const bounds = {};
for (let y = 72; y < 467; y++) { let a = 400, b = 0; for (let x = 50; x < 350; x++) if (inside(x, y)) { a = Math.min(a, x); b = x; } if (b) bounds[y] = [a, b]; }

// 光從左上方來：0 亮、1 暗
const dark = (x, y) => {
  const low = Math.hypot(x - 148, (y - 288) * .9) / 215, top = Math.hypot(x - 186, (y - 118) * .8) / 88;
  return clamp(y > 215 ? low : low * (y - 100) / 115 + top * (215 - y) / 115);
};
const samples = (r, n) => { const a = []; while (a.length < n) { const x = 55 + r() * 292, y = 70 + r() * 398; if (inside(x, y)) a.push([x, y]); } return a; };

// 粗細不一的手繪輪廓
const inkLine = (c, pts, r, w, col, wob = 1.6, close = true) => {
  c.strokeStyle = col; c.lineCap = "round";
  const j = pts.map(p => [p[0] + (r() - .5) * wob, p[1] + (r() - .5) * wob]), off = r() * 9;
  for (let i = 0; i < j.length - (close ? 0 : 1); i++) {
    const a = j[i], b = j[(i + 1) % j.length];
    c.lineWidth = w * (.72 + .38 * Math.sin(i / 9 + off)); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  }
};
const drawStem = (c, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.stroke(stem); };
const clipped = (c, p, f) => { c.save(); c.clip(p); f(); c.restore(); };
const seg = (c, x, y, a, l) => { c.beginPath(); c.moveTo(x - Math.cos(a) * l / 2, y - Math.sin(a) * l / 2); c.lineTo(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2); c.stroke(); };

// 有刷毛痕跡的一筆，首頁上色也用這支筆
const newBrush = r => Array.from({length: 22}, (_, i) => ({o: (i / 21 - .5) + (r() - .5) * .06, s: r(), w: .5 + r() * .9}));
const brush = (c, x0, y0, x1, y1, col, width, hairs) => {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
  c.lineCap = "round";
  for (const h of hairs) {
    c.strokeStyle = h.s > .5 ? mix(col, "#ffffff", (h.s - .5) * .5) : mix(col, INK, (.5 - h.s) * .45);
    c.lineWidth = width / 13 * h.w; c.beginPath();
    c.moveTo(x0 + nx * h.o * width, y0 + ny * h.o * width); c.lineTo(x1 + nx * h.o * width, y1 + ny * h.o * width); c.stroke();
  }
};

const media = {
crayon(c, r) {
  const cols = ["#fff3a0", "#f0e24a", "#cdd63c", "#8fb53a", "#3f8a4a"];
  c.lineCap = "round";
  for (const [x, y] of samples(r, 620)) { c.globalAlpha = .82; c.strokeStyle = r() < .07 ? "#ff8a5c" : ramp(cols, dark(x, y) + (r() - .5) * .3); c.lineWidth = 4 + r() * 4; seg(c, x, y, -.95 + (r() - .5) * .35, 22 + r() * 26); }
  for (let i = 0; i < 46; i++) { c.strokeStyle = i % 3 ? "#5fb866" : "#a8dc8c"; c.lineWidth = 5; seg(c, 232 + r() * 70, 30 + r() * 20, -.3, 20); }
  c.globalAlpha = 1; drawStem(c, 10, "#ffb08a");
  c.globalAlpha = .9; inkLine(c, bodyPts, r, 5, "#fff6ea", 4); inkLine(c, bodyPts, r, 3, "#fff6ea", 8); inkLine(c, leafPts, r, 4, "#fff6ea", 4);
  // 蠟筆蓋不滿紙紋，留下細小的空隙
  c.globalAlpha = 1; c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5200; i++) { c.globalAlpha = .35 + r() * .6; c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 1.4); }
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
},
collage(c, r) {
  const jag = (pts, k) => { c.beginPath(); pts.forEach(p => c.lineTo(p[0] + (r() - .5) * k, p[1] + (r() - .5) * k)); c.closePath(); };
  const grow = (pts, cx, cy, k) => pts.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
  c.save(); c.shadowColor = "rgba(38,18,46,.4)"; c.shadowBlur = 14; c.shadowOffsetY = 9; c.fillStyle = "#fffdf6"; jag(grow(bodyPts, 200, 290, 1.045), 7); c.fill(); c.restore();
  const cols = ["#cdd63c", "#2f4fd0", "#f4ef9c", "#1b7a5a", "#cdb8e8", "#cdd63c", "#ffd02e", "#26122e", "#cdd63c"];
  clipped(c, body, () => {
    c.fillStyle = "#cdd63c"; c.fillRect(0, 0, W, H);
    [[200,110,170],[110,300,150],[270,250,140],[190,400,150],[300,400,140],[90,410,120],[200,270,110],[300,320,90],[150,200,100]].forEach(([x, y, s], k) => {
      const a = r() * .25 + k * 1.3, q = [];
      for (let e = 0; e < 4; e++) { const p0 = a + e * Math.PI / 2, p1 = p0 + Math.PI / 2; for (let t = 0; t < 1; t += .09) q.push([x + s * .72 * (Math.cos(p0) * (1 - t) + Math.cos(p1) * t), y + s * .72 * (Math.sin(p0) * (1 - t) + Math.sin(p1) * t)]); }
      c.save(); c.shadowColor = "rgba(38,18,46,.35)"; c.shadowBlur = 8; c.shadowOffsetY = 4; c.fillStyle = "#fffdf6"; jag(grow(q, x, y, 1.06), 5); c.fill(); c.restore();
      c.save(); jag(q, 3); c.clip(); c.fillStyle = cols[k]; c.fillRect(0, 0, W, H);
      if (k === 2) { c.fillStyle = INK; for (let i = 0; i < 40; i++) for (let j = 0; j < 12; j++) if ((i * 7 + j * 5) % 6) c.fillRect(170 + j * 17, 170 + i * 8, 13, 2.4); }
      if (k === 4) { c.fillStyle = "#fffdf6"; for (let i = 0; i < 18; i++) for (let j = 0; j < 18; j++) { c.beginPath(); c.arc(210 + i * 15 + (j % 2) * 7, 310 + j * 12, 3.4, 0, 7); c.fill(); } }
      if (k === 6) { c.strokeStyle = "#ff5a36"; c.lineWidth = 7; for (let i = -10; i < 30; i++) { c.beginPath(); c.moveTo(i * 17, 180); c.lineTo(i * 17 + 120, 380); c.stroke(); } }
      c.restore();
    });
  });
  c.save(); c.shadowColor = "rgba(38,18,46,.35)"; c.shadowBlur = 6; c.shadowOffsetY = 4; drawStem(c, 15, "#8a5230");
  c.fillStyle = "#fffdf6"; jag(grow(leafPts, 266, 38, 1.16), 5); c.fill(); c.restore(); c.fillStyle = "#1b7a5a"; jag(leafPts, 2); c.fill();
},
sketch(c, r) {
  const g = "#26262c"; c.fillStyle = "#fbfbfc"; c.fill(body); c.fill(leaf); c.strokeStyle = g; c.lineCap = "round";
  for (let i = 0; i < 520; i++) { const a = r() * 6.3, q = Math.sqrt(r()); c.globalAlpha = .32; c.lineWidth = .9; seg(c, 262 + Math.cos(a) * q * 132, 466 + Math.sin(a) * q * 17, -.12, 30); }
  c.globalAlpha = 1; c.fillStyle = "#fbfbfc"; c.fill(body);
  clipped(c, body, () => {
    for (const [x, y] of samples(r, 4600)) {
      const d = dark(x, y); if (r() > d * 1.25) continue;
      c.globalAlpha = .28 + d * .42; c.lineWidth = .6 + d * .9; seg(c, x, y, -.85 + (r() - .5) * .12, 24);
      if (d > .52 && r() < .6) seg(c, x, y, .35 + (r() - .5) * .12, 20);
      if (d > .74 && r() < .7) seg(c, x, y, 1.35, 16);
    }
  });
  clipped(c, leaf, () => { c.globalAlpha = .6; for (let i = 0; i < 60; i++) { c.lineWidth = .9; seg(c, 220 + r() * 95, 38 + r() * 24, -.5, 22); } });
  c.globalAlpha = .55; for (let i = 0; i < 3; i++) { inkLine(c, bodyPts, r, 1.5, g, 4 + i); inkLine(c, leafPts, r, 1.3, g, 3); }
  c.globalAlpha = .4; c.lineWidth = .8; c.beginPath(); c.moveTo(202, 20); c.lineTo(202, 490); c.moveTo(40, 332); c.lineTo(362, 332); c.stroke();
  c.globalAlpha = 1; drawStem(c, 6, g);
},
water(c, r) {
  const blob = (pts, k, col, a) => {
    c.globalAlpha = a; c.fillStyle = col; c.beginPath(); const p1 = r() * 7, p2 = r() * 7;
    pts.forEach((p, i) => { const t = i / pts.length * Math.PI * 2, o = Math.sin(t * 3 + p1) * k + Math.sin(t * 7 + p2) * k * .6 + Math.sin(t * 17 + p1) * k * .2; c.lineTo(p[0] + Math.cos(t - 1.57) * o, p[1] + Math.sin(t - 1.57) * o); });
    c.closePath(); c.fill();
  };
  const ring = (x, y, a, b) => Array.from({length: 60}, (_, i) => [x + Math.cos(i / 60 * 6.283) * a, y + Math.sin(i / 60 * 6.283) * b]);
  c.globalCompositeOperation = "multiply";
  for (let i = 0; i < 20; i++) blob(bodyPts, 3 + r() * 11, i % 3 ? "#d3dc3a" : "#f2cf3c", .085);
  clipped(c, body, () => {
    // 暗部由許多大小不一的淡色層疊出來，邊緣才會暈開
    for (let i = 0; i < 46; i++) { const k = r(); blob(ring(350 - k * 70 + r() * 20, 350 + (r() - .5) * 90, 34 + k * 84, 60 + k * 96), 6 + k * 16, ["#5fb06a", "#2f86a8", "#8fb53a"][i % 3], .05); }
    for (let i = 0; i < 26; i++) { const k = r(); blob(ring(96 + r() * 40, 432 - k * 24, 24 + k * 64, 18 + k * 42), 5 + k * 12, i % 3 ? "#f0644a" : "#f2a03c", .05); }
    for (let i = 0; i < 20; i++) { const k = r(); blob(ring(258 - k * 16, 140 + (r() - .5) * 70, 10 + k * 30, 40 + k * 40), 5 + k * 8, "#4fa36a", .06); }
  });
  for (let i = 0; i < 14; i++) blob(leafPts, 2 + r() * 6, i % 2 ? "#2f86a8" : "#3f9a5a", .1);
  c.globalAlpha = .35; inkLine(c, bodyPts, r, 1.8, "#7f9a1e", 2.5); c.globalAlpha = .7; drawStem(c, 7, "#8a5a3a");
  for (let i = 0; i < 24; i++) { c.globalAlpha = .25 + r() * .3; c.fillStyle = ["#d3dc3a", "#2f86a8", "#f0644a"][i % 3]; c.beginPath(); c.arc(20 + r() * 360, 60 + r() * 430, 1 + r() * r() * 7, 0, 7); c.fill(); }
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 10; i++) blob(ring(134, 282, 10 + i * 2.6, 22 + i * 4), 3, "#000000", .11);
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;
},
oil(c, r) {
  const cols = ["#fff7b8", "#e9e65a", "#cdd63c", "#93a92c", "#55702a", "#2c4426"];
  clipped(c, body, () => { c.fillStyle = "#7f9430"; c.fillRect(0, 0, W, H); });
  samples(r, 760).forEach(([x, y], i) => {
    const a = (y > 200 ? Math.atan2(y - 330, x - 200) : Math.atan2(y - 140, x - 202)) + Math.PI / 2 + (r() - .5) * .7, l = 9 + r() * 13, d = dark(x, y);
    const col = r() < .07 ? "#e0603a" : d > .72 && r() < .16 ? "#5a6fd0" : ramp(cols, d * 1.12 + (r() - .5) * .24);
    brush(c, x - Math.cos(a) * l, y - Math.sin(a) * l, x + Math.cos(a) * l, y + Math.sin(a) * l, col, 13 + r() * 9, newBrush(r).filter((_, k) => k % 2 === i % 2));
  });
  drawStem(c, 11, "#5a2f1c"); c.save(); c.translate(-2, -1); drawStem(c, 4, "#b8744a"); c.restore();
  for (let i = 0; i < 26; i++) { const x = 232 + r() * 66, y = 28 + r() * 22; brush(c, x - 13, y + 4, x + 13, y - 4, ramp(["#a8cf6a", "#3f8a4a", "#1f5a3a"], r()), 10, newBrush(r)); }
  [[132, 262, 138, 300], [142, 250, 150, 280], [178, 104, 176, 130]].forEach(p => brush(c, ...p, "#fffce6", 12, newBrush(r)));
},
comic(c, r) {
  c.lineCap = "round"; c.strokeStyle = INK;
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + (r() - .5) * .05, s = 208 + r() * 8, x = 200 + Math.cos(a) * s * .83, y = 276 + Math.sin(a) * s * .98; if (y < 78) continue; c.lineWidth = 1.5 + r() * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15); c.stroke(); }
  c.fillStyle = "#d8e03c"; c.fill(body); c.fillStyle = "#23a06a"; c.fill(leaf);
  clipped(c, body, () => {
    c.fillStyle = "#1c8a5c";
    for (let i = 0; i < 64; i++) for (let j = 0; j < 80; j++) { const x = i * 8 + (j % 2) * 4, y = j * 7, k = clamp((dark(x, y) - .34) * 1.7); if (k > .03) { c.beginPath(); c.arc(x, y, k * 5, 0, 7); c.fill(); } }
    c.fillStyle = "#fff"; c.beginPath(); c.ellipse(118, 300, 15, 44, .28, 0, 7); c.fill(); c.beginPath(); c.arc(142, 238, 9, 0, 7); c.fill();
  });
  drawStem(c, 15, INK); inkLine(c, bodyPts, r, 10, INK, 1.4); inkLine(c, leafPts, r, 7, INK, 1.2);
  c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(220, 46); c.quadraticCurveTo(262, 30, 300, 36); c.stroke();
},
clay(c, r) {
  const cols = ["#f3b48c", "#dd8a5c", "#c06a3e", "#94472a", "#6a2c1e"];
  clipped(c, body, () => {
    for (let y = 72; y < 467; y++) { const [a, b] = bounds[y] || [58, 344], n = Math.sin(y * .46 + Math.sin(y * .11) * 2) * .07 + (r() - .5) * .04, g = c.createLinearGradient(a, 0, b, 0);
      [0, .14, .32, .6, .85, 1].forEach((t, i) => g.addColorStop(t, ramp(cols, [.5, .22, .1, .45, .85, .72][i] + n + (y - 270) / 1100))); c.strokeStyle = g; c.lineWidth = 2.4; c.beginPath(); c.moveTo(a - 4, y - 4); c.quadraticCurveTo((a + b) / 2, y + 9, b + 4, y - 4); c.stroke(); }
    for (let i = 0; i < 1500; i++) { c.globalAlpha = .12 + r() * .25; c.fillStyle = r() < .5 ? "#4a1e14" : "#ffd9bc"; c.fillRect(50 + r() * 300, 70 + r() * 400, 1 + r() * 2, 1 + r()); }
    c.globalAlpha = 1;
    // 用竹籤刻出的紋路：暗線是刻痕，旁邊的亮線是翻起的土
    const groove = f => [[0, "rgba(84,30,18,.8)", 4.5], [3.2, "rgba(255,214,184,.5)", 1.6]].forEach(([dy, col, w]) => { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = "round"; c.beginPath(); for (let x = 50; x <= 352; x += 3) c.lineTo(x, f(x) + dy + (r() - .5) * .8); c.stroke(); });
    const sag = x => 12 - ((x - 200) / 145) ** 2 * 16;
    groove(x => 296 + sag(x)); groove(x => 352 + sag(x));
    groove(x => 324 + sag(x) + Math.abs(((x - 50) % 36) - 18) * 1.7 - 15);
  });
  drawStem(c, 19, "#94472a"); c.save(); c.translate(-3, 0); drawStem(c, 8, "#dd8a5c"); c.restore();
  const g = c.createLinearGradient(220, 14, 300, 66); g.addColorStop(0, "#f3b48c"); g.addColorStop(1, "#94472a"); c.fillStyle = g; c.fill(leaf);
  c.strokeStyle = "#7a3822"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(222, 46); c.quadraticCurveTo(262, 34, 302, 36); c.stroke();
}
};

const sheet = (scale) => { const k = document.createElement("canvas"); k.width = W * scale; k.height = H * scale; const c = k.getContext("2d"); c.scale(scale, scale); return [k, c]; };
// 還沒上色的梨：紙白底、訪客的顏料、墨線
const blank = (c, paint, seed) => { const r = rng(seed); c.fillStyle = "#fffdff"; c.fill(body); if (paint) c.drawImage(paint, 0, 0, W, H); c.fillStyle = "#23a06a"; c.fill(leaf); drawStem(c, 10, INK); inkLine(c, bodyPts, r, 6, INK, 2.2); inkLine(c, leafPts, r, 5, INK, 1.8); };
return {W, H, INK, body, inside, rng, media, sheet, blank, brush, newBrush};
})();
