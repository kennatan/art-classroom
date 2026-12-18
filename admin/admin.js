// 教室後台：列出預約、標記已聯絡、刪除。所有內容都用 textContent 放進頁面，不會執行預約者填的任何字。
(() => {
"use strict";
const $ = s => document.querySelector(s);
const rows = $("#rows"), status = $("#status"), onlyNew = $("#only-new");
let list = [];

const say = (t, bad) => { status.textContent = t; status.className = bad ? "bad" : ""; };
const time = iso => new Date(iso).toLocaleString("zh-TW", {timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false});
const td = (text, cls) => { const c = document.createElement("td"); c.textContent = text == null ? "" : String(text); if (cls) c.className = cls; return c; };

async function api(path, body) {
  const r = await fetch(path, body ? {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)} : {});
  if (r.status === 401 || r.status === 403 || r.redirected) { location.reload(); throw new Error("登入已過期，請重新登入。"); }
  if (!r.ok) throw new Error((await r.text()) || "操作失敗。");
  return r.headers.get("Content-Type")?.includes("json") ? r.json() : null;
}

function draw() {
  const shown = onlyNew.checked ? list.filter(b => !b.contacted) : list;
  rows.replaceChildren(...shown.map(b => {
    const tr = document.createElement("tr");
    if (b.contacted) tr.className = "done";
    const tel = td(""), a = document.createElement("a");
    a.href = "tel:" + b.phone.replace(/[^0-9+#]/g, ""); a.textContent = b.phone; tel.append(a);
    const done = td(""), box = document.createElement("input");
    box.type = "checkbox"; box.checked = !!b.contacted; box.setAttribute("aria-label", `#${b.id} ${b.name} 已聯絡`);
    box.onchange = async () => {
      box.disabled = true;
      try { await api(`/admin/api/bookings/${b.id}/contacted`, {contacted: box.checked}); b.contacted = box.checked ? 1 : 0; draw(); say(`已更新 #${b.id}。`); }
      catch (e) { box.checked = !box.checked; say(e.message, true); }
      box.disabled = false;
    };
    done.append(box);
    const del = td(""), btn = document.createElement("button");
    btn.className = "del"; btn.textContent = "刪除"; btn.setAttribute("aria-label", `刪除 #${b.id} ${b.name}`);
    btn.onclick = async () => {
      if (!confirm(`確定要永久刪除 #${b.id}「${b.name}」的預約？刪除後無法復原。`)) return;
      try { await api(`/admin/api/bookings/${b.id}/delete`, {confirm: b.id}); list = list.filter(x => x.id !== b.id); draw(); say(`已刪除 #${b.id}。`); }
      catch (e) { say(e.message, true); }
    };
    del.append(btn);
    tr.append(td("#" + b.id), td(time(b.created_at)), td(b.name), tel, td(b.age), td(b.course), td(b.time), td(b.note, "note-cell"), done, del);
    return tr;
  }));
  const open = list.filter(b => !b.contacted).length;
  say(list.length ? `共 ${list.length} 筆，${open} 筆還沒聯絡。` : "目前沒有預約。");
}

onlyNew.onchange = draw;
api("/admin/api/bookings").then(d => {
  $("#who").textContent = d.user;
  $("#retention").textContent = `預約資料保存 ${d.retentionDays} 天後會自動刪除。家長要求刪除資料時，按該筆的「刪除」。`;
  list = d.bookings; draw();
}).catch(e => say(e.message, true));
})();
