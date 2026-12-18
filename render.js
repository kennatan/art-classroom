// 把 content.js 的資料轉成 HTML。瀏覽器（app.js）和部署時的 build.mjs 共用同一份，
// 部署後的 HTML 已經含有全部文字，搜尋引擎和 AI 爬蟲不必執行 JavaScript 也讀得到。
(root => {
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const INK = "#26122e";
const GROUND = {crayon:["#2f4fd0","#ffffff"], collage:["#ff7a45","#26122e"], sketch:["#e7e8ec","#26122e"], water:["#c5e6ec","#26122e"], oil:["#17433a","#f4f7dc"], comic:["#ff8fb8","#26122e"], clay:["#4a2030","#ffe9da"]};

root.RENDER = {
  esc,
  courses: C => C.courses.map((c, i) => {
    const [bg, fg] = GROUND[c.id] || ["#cdb8e8", INK], s = [...c.short];
    return `<section class="scene course" id="course-${i}" data-id="${esc(c.id)}" style="--bg:${bg};--fg:${fg}" aria-labelledby="course-${i}-title"><p class="big" aria-hidden="true"><span>${esc(s[0] || "")}</span><span>${esc(s.slice(1).join(""))}</span></p><div class="band"><div class="lead"><h2 id="course-${i}-title">${esc(c.name)}</h2><p>${esc(c.desc)}</p></div><div class="side"><p>${[c.age, c.schedule, c.price || "學費請洽教室"].filter(Boolean).map(esc).join("<br>")}</p><a href="#book" data-course="${esc(c.name)}">預約這門課<span class="sr">：${esc(c.name)}</span></a></div></div></section>`;
  }).join(""),
  jump: C => C.courses.map((c, i) => `<a href="#course-${i}" aria-label="${esc(c.name)}">${esc(c.short)}</a>`).join(""),
  options: C => "<option>還不確定</option>" + C.courses.map(c => `<option>${esc(c.name)}</option>`).join(""),
  steps: C => C.steps.map(s => `<li><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join(""),
  faq: C => C.faq.map(f => `<details><summary><h3>${esc(f.q)}</h3></summary><p>${esc(f.a)}</p></details>`).join(""),
  gallery: list => list.map(w => `<figure><img src="${esc(w.image)}" alt="${esc(w.alt || w.title)}" loading="lazy"><figcaption><b>${esc(w.title)}</b>${esc(w.note || "")}</figcaption></figure>`).join(""),
  contact: C => {
    const rows = [];
    if (C.phone) rows.push(["電話", `<a href="tel:${esc(C.phone.replace(/[^\d+]/g, ""))}">${esc(C.phone)}</a>`]);
    if (C.lineUrl) rows.push(["LINE", `<a href="${esc(C.lineUrl)}" target="_blank" rel="noopener">加入好友<span class="sr">（另開視窗）</span></a>`]);
    if (C.email) rows.push(["Email", `<a href="mailto:${esc(C.email)}">${esc(C.email)}</a>`]);
    if (C.address) rows.push(["地址", `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(C.address)}" target="_blank" rel="noopener">${esc(C.address)}<span class="sr">（在 Google 地圖開啟）</span></a>`]);
    if (C.hours) rows.push(["時間", esc(C.hours)]);
    return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }
};
})(typeof window !== "undefined" ? window : globalThis);
