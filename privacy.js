// 部署版由 build.mjs 預先填好；這裡只在本機預覽時補上
const fillIn = (id, t) => { const e = document.getElementById(id); if (!e.textContent) e.textContent = t; };
fillIn("n", CONTENT.schoolName);
fillIn("c", [CONTENT.phone, CONTENT.email, CONTENT.address].filter(Boolean).join("、") || "（請先在 content.js 填寫電話或 Email）");
