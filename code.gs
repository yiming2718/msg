/**
 * API（Google Apps Script）
 *
 * 這裡負責把留言寫進 Google 試算表。
 * 部署：部署 → 新增部署作業 → 網頁應用程式
 *       執行身分：我　誰可以存取：所有人
 * 修改程式後：部署 → 管理部署作業 → ✏️ → 版本選「新版本」→ 部署
 */
const SHEET_ID = 'MY_SHEET_ID';   // 試算表網址中 /d/ 和 /edit 之間那串就是SHEET_ID
const SHEET_NAME = 'messages';    // 工作表分頁名稱
const ANON_NAME = '無名先知';
const MAX_NAME_LEN = 30;
const MAX_MESSAGE_LEN = 1000;
const MAX_PER_MINUTE = 15; // 設定整個留言板每分鐘最多收幾則訊息


// 前端用 fetch 送出留言時呼叫
function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (data.website) return jsonOutput_({ ok: true });

    checkRateLimit_();
    submitToSheet_(data.name, data.message);
    return jsonOutput_({ ok: true });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String((err && err.message) || err) });
  }
}

// 直接打開網址時顯示，用來確認部署成功
function doGet() {
  return jsonOutput_({ ok: true, msg: 'YM 留言 API 運作中' });
}

// 頻率限制：GAS 拿不到訪客 IP，所以是限制整個留言板
function checkRateLimit_() {
  const cache = CacheService.getScriptCache();
  const key = 'rate_' + Math.floor(Date.now() / 60000); // 每分鐘一個計數器
  const count = Number(cache.get(key) || 0);
  if (count >= MAX_PER_MINUTE) throw new Error('rate_limited');
  cache.put(key, String(count + 1), 120);
}

// 儲存留言至 Google Sheets
function submitToSheet_(name, message) {
  name = clean_(name, MAX_NAME_LEN) || ANON_NAME;
  message = clean_(message, MAX_MESSAGE_LEN);
  if (!message) throw new Error('empty');

  const lock = LockService.getScriptLock(); // 避免兩人同時送出時寫到同一列
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error('找不到工作表：' + SHEET_NAME);
    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow + 1, 1, 1, 3).setValues([[new Date(), name, message]]);
  } finally {
    lock.releaseLock();
  }
}

// 去空白、限制長度，並防止內容被 Sheets 當成公式執行
function clean_(value, maxLen) {
  let s = String(value == null ? '' : value).trim().slice(0, maxLen);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

// 讀取留言（私有函式，只能在 Apps Script 編輯器內執行，外部呼叫不到）
function getMessages_() {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  data.shift(); // 移除表頭
  return data.map(row => ({ time: row[0], name: row[1], message: row[2] }));
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
