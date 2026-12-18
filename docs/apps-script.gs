/**
 * 預約表單的收件端：把資料存進這份 Google 試算表，並寄 Email 通知教室。
 * 只有帶著正確 TOKEN 的請求（也就是 Cloudflare 上的 functions/api/trial.js）才會被接受，
 * 就算有人知道這個網址，也無法直接寫入資料。
 *
 * 安裝方式見 DEPLOY.md 第 3 步。
 * 指令碼屬性（專案設定 → 指令碼屬性）要設定：
 *   TOKEN         和 Cloudflare 的 FORWARD_TOKEN 相同的一長串亂碼
 *   NOTIFY_EMAIL  收到預約時要通知的信箱，可用逗號分隔多個
 */
const SHEET_NAME = "預約";
const HEADER = ["送出時間", "聯絡人姓名", "電話", "上課者年齡", "想上的課", "方便時間", "備註", "已聯絡"];

function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_(false); }
  const token = props.getProperty("TOKEN");
  if (!token || body.token !== token) return out_(false);

  const d = body.data || {};
  // 試算表公式注入防護：以 = + - @ 開頭的內容加上 ' 當純文字存
  const safe = v => { const s = String(v == null ? "" : v).slice(0, 500); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  const row = [new Date(), safe(d.name), safe(d.phone), Number(d.age) || "", safe(d.course), safe(d.time), safe(d.note), false];

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) { sheet.appendRow(HEADER); sheet.setFrozenRows(1); }
    sheet.appendRow(row);
    sheet.getRange(sheet.getLastRow(), HEADER.length).insertCheckboxes();
  } finally {
    lock.releaseLock();
  }

  const to = props.getProperty("NOTIFY_EMAIL");
  if (to) {
    MailApp.sendEmail({
      to: to,
      subject: "新的試上預約：" + row[1] + "（" + row[4] + "）",
      body: [
        "聯絡人：" + row[1], "電話：" + row[2], "上課者年齡：" + row[3], "想上的課：" + row[4],
        "方便時間：" + (row[5] || "未填"), "備註：" + (row[6] || "無"), "",
        "全部預約：" + SpreadsheetApp.getActiveSpreadsheet().getUrl()
      ].join("\n")
    });
  }
  return out_(true);
}

function out_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok})).setMimeType(ContentService.MimeType.JSON);
}
