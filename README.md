# 墨流 · Whiteboard Agent

繁體中文的對話式 Excalidraw 白板。React、Vite、Node.js 24、SQLite、IndexedDB。這是單機開發版，請先使用測試資料。

## 本機啟動

```sh
npm ci
npm run build
npm start
```

開啟 http://127.0.0.1:3000，輸入帳號及至少 8 碼的密碼，按註冊並新增白板。資料存放在 boards.db。預設僅監聽本機。修改前端後需重新建置。

試著送出「畫出購物車 → 付款 → 完成」，在畫布雙擊文字改名，再問「購物車下一步是什麼？」。點擊畫布大綱定位節點。頂欄復原與重做以本次開啟期間為限。

預設使用本機規則解析箭頭、旅行、架構、購物、改名、刪除等有限指令。一般對話需在伺服器環境提供 OPENAI_API_KEY，可另設 OPENAI_MODEL 及 OPENAI_BASE_URL（含 /v1）。需要相容 Chat Completions JSON 格式的服務。啟用後送出訊息會將問題、最近六則對話及圖形大綱傳給該服務，可能產生費用。請勿提交憑證。

## 測試

```sh
npm test
npm run build
CHROME=/usr/bin/chromium npm run e2e
npm audit
```

測試使用記憶體資料庫及迴圈位址，連接埠 3837、3840–3842。模型測試使用本機替身。見 [產品規格](docs/whiteboard.md)、[驗收清單](docs/acceptance.csv)。

## 範圍

根據 excalidraw-room-mcp 0.8.1（MIT）的公開文件，房間連結授予編輯權。這版採用 Excalidraw API 直接管理私人場景，未接入或實測外部房間。服務端保存整份帶版本的場景，模型先回完整計畫再由瀏覽器分批繪製。沒有 SSE 事件日誌、多人編輯或完整版本還原。請勿將開發伺服器直接公開上網，公網部署前需限制註冊及模型費用、啟用 HTTPS、SECURE_COOKIE=1 並完成備份與安全驗收。
