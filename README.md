# Message Board

一個使用 Google Apps Script（以下簡稱 GAS）和 Google Sheets 製作的匿名留言板。

訪客不需要註冊帳號就可以留言，送出後會存進 Google 試算表。這個專案主要是讓你快速建立自己的留言板。

**線上版本：** [匿名留言板](https://yiming2718.github.io/message-board/)

本專案支援兩種部署方式：

| | 方式一：GitHub Pages + GAS | 方式二：全部放在 GAS |
|---|---|---|
| 前端 | GitHub Pages | GAS（HtmlService） |
| 後端 | GAS（`doPost` API） | GAS（`google.script.run`） |
| 網址 | `https://帳號.github.io/repo/` | `https://script.google.com/macros/s/.../exec` |
| 程式碼 | 直接使用本 repo，不用改 | 需要修改三個地方（見下方說明） |

線上版本使用方式一。

## 功能

- 匿名留言，不需要註冊帳號，名稱留空時會以「無名先知」送出
- 將留言時間、名稱與內容儲存到 Google Sheets
- 電腦版與手機版各自有不同的版面
- 送出留言時停用按鈕，避免連續點擊造成重複提交
- 字數計數，留言上限 1000 字、名稱上限 30 字
- 支援 `Ctrl` / `Cmd` + `Enter` 快速送出
- 送出成功時，腳印會飄向月亮
- 副標題年份會自動更新
- 系統開啟「減少動態效果」時，會自動關閉動畫

### 安全性

- 後端驗證留言長度與空白內容，不只依賴前端檢查
- 防止試算表公式注入：以 `=`、`+`、`-`、`@` 開頭的內容會被存成純文字，不會被當成公式執行
- 使用 `LockService` 避免多人同時送出時，留言被寫到同一列互相覆蓋
- 隱藏的防機器人欄位（honeypot）
- 送出頻率限制：整個留言板每分鐘最多接收 10 則留言
- 讀取留言的函式設為私有，外部無法透過 API 讀取留言內容

## 使用技術

- **Frontend:** HTML、CSS、JavaScript
- **Backend:** Google Apps Script
- **Storage:** Google Sheets
- **Hosting:** GitHub Pages（方式一）

## 專案結構

```text
Message-Board/
├── index.html    # 前端頁面
├── Code.gs       # Apps Script 後端程式
└── README.md
```

## 如何自行部署

### 1. 建立 Google 試算表

1. 開啟 [Google Sheets](https://docs.google.com/spreadsheets/) 並建立新的試算表。
2. 將試算表命名為「留言板」，工作表名稱改為 `messages`。
3. 在第一列建立以下欄位：

   | A | B | C |
   |---|---|---|
   | 時間 | 名稱 | 留言 |

   ![試算表欄位設定](image/image.png)

   ![留言板欄位範例](image/image2.png)

4. 從試算表網址取得 Spreadsheet ID。

   網址格式：

   ```text
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
   ```

   複製 `SPREADSHEET_ID` 的部分，後續會用到。

5. 確認試算表的共用設定是「限制」，只有自己能存取。

### 2. 建立 Google Apps Script 專案

1. 開啟 [Google Apps Script](https://script.google.com/)。
2. 建立新專案，將 `Code.gs` 的程式碼貼上。
3. 修改 `SHEET_ID`，填入剛才取得的試算表 ID。
4. 如果工作表名稱不是 `messages`，修改 `SHEET_NAME`。

接下來依照你選擇的部署方式，繼續方式一或方式二。

---

### 方式一：GitHub Pages + GAS

#### 3. 部署 GAS API

1. 點選「部署」→「新增部署作業」。
2. 類型選擇「網頁應用程式」。
3. 執行身分選「我」，誰可以存取選「所有人」。
4. 點選「部署」，完成授權後複製產生的網址（結尾是 `/exec`）。
5. 用瀏覽器開啟這個網址，看到 `{"ok":true,"msg":"YM 留言 API 運作中"}` 就代表部署成功。

#### 4. 設定前端

開啟 `index.html`，找到 `API_URL`，換成上一步複製的網址：

```javascript
const API_URL = 'https://script.google.com/macros/s/你的部署ID/exec';
```

`API_URL` 會出現在公開的前端程式碼中，這是正常的。這個 API 只能新增留言，無法讀取、修改或刪除留言。

#### 5. 部署到 GitHub Pages

1. 建立 GitHub repository，將 `index.html` 上傳到根目錄。
2. 進入 repository 的 **Settings → Pages**。
3. Source 選擇 **Deploy from a branch**，Branch 選 `main`，資料夾選 `/ (root)`，點選 **Save**。
4. 等待 1～2 分鐘，網站會出現在 `https://你的帳號.github.io/repository名稱/`。

送出一則測試留言，確認試算表是否有新增資料，有就代表成功了。

---

### 方式二：全部放在 GAS

本 repo 的程式碼是為方式一撰寫的。如果想把前端也放在 GAS，需要修改以下三個地方。

#### 3. 修改 `Code.gs`

將 `doGet` 改成回傳留言頁面，並新增一個給前端呼叫的 `addMessage` 函式：

```javascript
// 開啟網址時顯示留言頁面
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('🐾YM的嗷嗷專區🐾') // 留言板顯示的標題
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

// 前端透過 google.script.run 呼叫
function addMessage(name, message, website) {
  try {
    if (website) return { ok: true }; // 防機器人欄位
    checkRateLimit_();
    submitToSheet_(name, message);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}
```

> `submitToSheet_` 等名稱結尾有底線的函式是私有函式，前端無法直接呼叫，所以需要 `addMessage` 這個公開函式。驗證、防機器人、頻率限制都會在這裡執行。
>
> 不要移除名稱結尾的底線。因為任何人都可以透過 `google.script.run` 呼叫沒有底線的函式。

#### 4. 修改 `index.html`

1. 在 `submitMessage()` 函式上方加入：

   ```javascript
   // 把 google.script.run 包成 Promise，讓後面的流程不用改
   function callGas(payload) {
     return new Promise((resolve, reject) => {
       google.script.run
         .withSuccessHandler(resolve)
         .withFailureHandler(reject)
         .addMessage(payload.name, payload.message, payload.website);
     });
   }
   ```

2. 在 `submitMessage()` 裡，把這一段：

   ```javascript
   fetch(API_URL, {
     method: 'POST',
     headers: { 'Content-Type': 'text/plain;charset=utf-8' },
     body: JSON.stringify({ name, message, website: honeypot.value }),
     signal: controller.signal
   })
     .then(res => res.json())
   ```

   換成：

   ```javascript
   callGas({ name, message, website: honeypot.value })
   ```

   後面的 `.then`、`.catch`、`.finally` 都不用改。`API_URL` 用不到了，可以保留或刪除。

#### 5. 加入前端頁面

1. 在 Apps Script 編輯器中新增 HTML 檔案，命名為 `index`。
2. 將修改後的 `index.html` 內容貼上。

   ![新增 HTML 檔案](image/image3.png)

#### 6. 部署網頁

1. 點選「部署」→「新增部署作業」。
2. 類型選擇「網頁應用程式」。
3. 執行身分選「我」，誰可以存取選「所有人」，訪客才能直接留言。
4. 點選「部署」，完成授權後複製產生的網址。

完成後，就可以透過該網址開啟留言板。

---

## 注意事項

- 修改 Apps Script 程式碼後，點選「部署」→「管理部署作業」→「✏️」→ 版本選「新版本」→「部署」，線上網站才會套用變更。這樣做網址不會改變。
- 選擇「所有人」代表任何人都能存取這個網頁應用程式。本專案已加入輸入驗證、防機器人欄位與頻率限制，但如果遇到大量惡意請求，可以考慮再加上 Cloudflare Turnstile 等人機驗證。
- 頻率限制是以整個留言板計算，不是以單一訪客計算，因為 GAS 無法取得訪客 IP。可以依需求調整 `Code.gs` 中的 `MAX_PER_MINUTE`。
- 不要將機敏資訊直接寫入公開的程式碼或試算表。
- 讀取留言請直接開啟 Google 試算表。`getMessages_` 是私有函式，只能在 Apps Script 編輯器內執行。
