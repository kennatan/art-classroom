// 部署前執行：node build.mjs
// 把 content.js 的文字預先寫進 HTML，並產生結構化資料、sitemap、robots.txt、llms.txt，輸出到 dist/。
// 不需要安裝任何套件。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.dirname(new URL(import.meta.url).pathname), OUT = path.join(ROOT, "dist");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

// 在沙盒裡執行 content.js 和 render.js，取得 CONTENT 和 RENDER
const sandbox = vm.createContext({}); sandbox.window = sandbox;
for (const f of ["content.js", "render.js"]) vm.runInContext(read(f), sandbox, {filename: f});
const C = sandbox.CONTENT, R = sandbox.RENDER, esc = R.esc;
const SITE = (C.siteUrl || "").replace(/\/+$/, "");
if (!SITE) console.warn("⚠ content.js 的 siteUrl 還沒填：這次不會產生 sitemap、canonical 和完整的結構化資料。正式上線前一定要填。");
if (!C.turnstileSiteKey) console.warn("⚠ content.js 的 turnstileSiteKey 還沒填：表單沒有人機驗證，正式上線前一定要填。");

const replaceOnce = (s, from, to) => {
  const n = typeof from === "string" ? s.split(from).length - 1 : (s.match(new RegExp(from.source, from.flags.replace("g", "") + "g")) || []).length;
  if (n !== 1) throw new Error(`build.mjs：在 HTML 裡找到 ${n} 個「${from}」，應該剛好 1 個`);
  return s.replace(from, typeof to === "string" ? () => to : to); // 用函式避免內容裡的 $ 被當成取代符號
};
const fillId = (s, id, html) => replaceOnce(s, new RegExp(`(<([a-z]+)[^>]*\\bid="${id}"[^>]*>)(</\\2>)`), (m, a, tag, b) => a + html + b);
const json = o => JSON.stringify(o, null, 1).replace(/</g, "\\u003c");
const ages = a => { const n = (a || "").match(/\d+/g) || []; return n.length ? {"@type": "PeopleAudience", suggestedMinAge: +n[0], ...(n[1] ? {suggestedMaxAge: +n[1]} : {})} : undefined; };
const title = `${C.schoolName}招生｜同一顆梨，七種畫法`;
const ogImage = fs.existsSync(path.join(ROOT, "og-image.png")) ? "og-image.png" : "";

/* 結構化資料（schema.org JSON-LD）：讓 Google 和 AI 搜尋直接讀懂教室、課程與常見問題 */
const org = SITE ? SITE + "/#org" : "#org";
const graph = [
  {"@type": ["EducationalOrganization", "LocalBusiness"], "@id": org, name: C.schoolName, description: C.description,
    ...(SITE && {url: SITE + "/"}), ...(ogImage && SITE && {image: `${SITE}/${ogImage}`}),
    ...(C.phone && {telephone: C.phone}), ...(C.email && {email: C.email}),
    ...(C.address && {address: {"@type": "PostalAddress", streetAddress: C.address, ...(C.city && {addressLocality: C.city}), addressCountry: "TW"}}),
    ...(C.city && {areaServed: C.city}),
    ...(C.hours && {openingHours: C.hours}),
    ...(C.lineUrl && {sameAs: [C.lineUrl]}),
    ...(C.licenseNo && {identifier: {"@type": "PropertyValue", name: "補習班立案字號", value: C.licenseNo}})},
  ...C.courses.map((c, i) => ({"@type": "Course", "@id": `${SITE}/#course-${i}`, name: c.name, description: c.desc,
    provider: {"@id": org}, inLanguage: "zh-Hant-TW", ...(ages(c.age) && {audience: ages(c.age)}),
    ...(c.schedule && {hasCourseInstance: {"@type": "CourseInstance", courseMode: "onsite", courseSchedule: {"@type": "Schedule", description: c.schedule}, location: C.address || C.schoolName}}),
    ...(c.price && {offers: {"@type": "Offer", category: "學費", description: c.price, priceCurrency: "TWD"}})})),
  {"@type": "FAQPage", "@id": `${SITE}/#faq`, mainEntity: C.faq.map(f => ({"@type": "Question", name: f.q, acceptedAnswer: {"@type": "Answer", text: f.a}}))},
  {"@type": "WebSite", "@id": `${SITE}/#site`, name: C.schoolName, inLanguage: "zh-Hant-TW", publisher: {"@id": org}, ...(SITE && {url: SITE + "/"})}
];
const seo = (page, desc) => [
  SITE && `<link rel="canonical" href="${SITE}/${page}">`,
  SITE && `<meta property="og:url" content="${SITE}/${page}">`,
  `<meta property="og:site_name" content="${esc(C.schoolName)}">`,
  ogImage && SITE && `<meta property="og:image" content="${SITE}/${ogImage}">`,
  `<meta name="twitter:card" content="${ogImage ? "summary_large_image" : "summary"}">`,
  desc && `<link rel="alternate" type="text/markdown" href="llms.txt" title="${esc(C.schoolName)}：AI 摘要">`,
  desc && `<script type="application/ld+json">${json({"@context": "https://schema.org", "@graph": graph})}</script>`
].filter(Boolean).join("\n");

/* index.html */
let html = read("index.html");
html = html.replace(/(data-school[^>]*>)(<\/)/g, (m, a, b) => a + esc(C.schoolName) + b);
html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
html = replaceOnce(html, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(C.description)}">`);
html = replaceOnce(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`);
html = replaceOnce(html, "<!--seo-->", seo("", true));
html = replaceOnce(html, "<!--courses-->", R.courses(C));
html = fillId(html, "jump", R.jump(C));
html = replaceOnce(html, /(<select[^>]*id="course-select"[^>]*>)[\s\S]*?(<\/select>)/, (m, a, b) => a + R.options(C) + b);
html = fillId(html, "steps", R.steps(C));
html = fillId(html, "faq-list", R.faq(C));
html = fillId(html, "contact", R.contact(C));
if (C.licenseNo) html = fillId(html, "license", esc("立案字號：" + C.licenseNo));
for (const [k, list] of [["works", "work-list"], ["teachers", "teacher-list"]]) if (C[k].length) {
  html = replaceOnce(html, `id="${k}" hidden`, `id="${k}"`);
  html = fillId(html, list, R.gallery(C[k]));
}

/* privacy.html */
let privacy = read("privacy.html");
privacy = replaceOnce(privacy, "<!--seo-->", seo("privacy.html", false));
privacy = fillId(privacy, "n", esc(C.schoolName));
privacy = fillId(privacy, "c", esc([C.phone, C.email, C.address].filter(Boolean).join("、")));
privacy = replaceOnce(privacy, /<title>[^<]*<\/title>/, `<title>個人資料說明｜${esc(C.schoolName)}</title>`);

/* robots.txt：歡迎搜尋引擎和 AI 爬蟲，但不讓它們打表單 API 和後台 */
const robots = `# 歡迎搜尋引擎與 AI 助理讀取本站公開內容
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
${SITE ? `\nSitemap: ${SITE}/sitemap.xml\n` : ""}`;

const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}/</loc><lastmod>${today}</lastmod></url>
<url><loc>${SITE}/privacy.html</loc><lastmod>${today}</lastmod></url>
</urlset>
`;

/* llms.txt：給 ChatGPT、Claude、Perplexity 等 AI 讀的純文字摘要（https://llmstxt.org） */
const contact = [["電話", C.phone], ["LINE", C.lineUrl], ["Email", C.email], ["地址", C.address], ["上課時間", C.hours], ["補習班立案字號", C.licenseNo]].filter(x => x[1]);
const llms = `# ${C.schoolName}

> ${C.description}${C.city ? `位於${C.city}。` : ""}

## 課程

${C.courses.map(c => `- **${c.name}**（${c.age}）：${c.desc}${c.schedule ? `上課時間：${c.schedule}。` : ""}學費：${c.price || "請洽教室"}。`).join("\n")}

## 怎麼報名

${C.steps.map((s, i) => `${i + 1}. ${s.title}：${s.text}`).join("\n")}

線上預約試上：${SITE ? SITE + "/#book" : "網站首頁的預約表單"}

## 常見問題

${C.faq.map(f => `### ${f.q}\n\n${f.a}`).join("\n\n")}
${contact.length ? `\n## 聯絡方式\n\n${contact.map(([k, v]) => `- ${k}：${v}`).join("\n")}\n` : ""}
## 其他頁面

- [個人資料說明](${SITE}/privacy.html)
`;

/* 輸出 */
fs.rmSync(OUT, {recursive: true, force: true});
fs.mkdirSync(OUT);
const STATIC = ["app.js", "content.js", "render.js", "pear.js", "privacy.js", "style.css", "favicon.svg", "_headers", ogImage].filter(Boolean);
for (const f of STATIC) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
fs.cpSync(path.join(ROOT, "admin"), path.join(OUT, "admin"), {recursive: true}); // 教室後台（由 Cloudflare Access 保護）
if (fs.existsSync(path.join(ROOT, "photos"))) fs.cpSync(path.join(ROOT, "photos"), path.join(OUT, "photos"), {recursive: true});
const files = {"index.html": html, "privacy.html": privacy, "robots.txt": robots, "llms.txt": llms, ...(SITE && {"sitemap.xml": sitemap})};
for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), s);
console.log(`✓ 已輸出到 dist/：${[...STATIC, ...Object.keys(files)].join("、")}`);
