# 墨流 · Whiteboard Agent

[公開首頁與互動示範](https://jaylooloomi.github.io/whiteboard-agent/) · [本機啟動](#本機啟動)

[免費方案、私人部署與驗收步驟](docs/free.md)

繁體中文的對話式 Excalidraw 白板。React、Vite、Node.js 24、SQLite、IndexedDB。工作室支援流程分析、版本、共同編輯與開發交付。預設使用本機規則，請先使用測試資料。

## 本機啟動

```sh
npm ci
npm run build
npm start
```

開啟 http://127.0.0.1:3000，可先切換流程圖、心智圖與架構圖示範。新使用者按「免費開始」，輸入帳號及至少 8 碼的密碼，按註冊並新增白板。資料存放在 boards.db。預設僅監聽本機。修改前端後需重新建置。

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

## 工作室

開啟白板後選取「工作室」，依次嘗試「補完 → 檢查 → 推演 → 外觀 → 交付」。[功能手冊與測試界線](docs/studio.md) 列出模型、辨識、協作與 MCP 的啟用方法。版本會保留最近 100 次成功儲存前的快照。協作者可查看歷史與對話。

若需照片辨識，請安裝 Tesseract 及 Python 3.12，在虛擬環境執行 pip install -r requirements.txt。亦可用容器啟動，內含繁中及英文語料。

```sh
docker build -t moli-whiteboard .
docker run --rm -p 127.0.0.1:3000:3000 -v moli-data:/data moli-whiteboard
```

請勿將開發伺服器直接公開上網。公網部署前需限制註冊及模型費用、啟用 HTTPS、SECURE_COOKIE=1 並完成備份與安全驗收。模型功能會傳送相關圖形、對話與專案記憶。串流模式只接受新增與連線。外部協作房間匯入與傳送預設關閉。

## 補充驗證

- `node quality.js` 用本機解析器檢查三組共 30 個明確指定節點與方向的合成提示。每題一次，檢查節點與方向。這是結構解析回歸。
- `node quality.js --live` 會向已設定的模型送出 **90 次可能計費的請求**，只用合成案例。每題三次至少兩次正確，每組至少九題通過。輸出追加至 quality-results.jsonl。這套題庫只評分指定結構，另需人工驗收自然語言、歧義、排版及保護手動修改。
- `node bench.js` 量測 200 個節點、250 條邊，100 次大綱生成與儲存。記憶體 SQLite、同機 HTTP，不含 DOM、模型及廣域網路。原始結果見 [benchmark.json](docs/benchmark.json)。
- [驗收進度與差異](docs/verification.md)

## 手繪草稿整理

按 P 切到畫筆，每個框用一筆圈起來，再從上一步畫線到下一步。在第一次辨識到兩個以上的框和連線時，停筆後左欄會自動預覽。也可以按「✦ 整理草稿」或輸入「整理成流程圖」。用文字工具放在框內的字會帶入預覽。可修改節點名稱、形狀、連線方向、分支標籤及上下或左右排列。

按「建立可編輯副本」保留原稿，並移到右方的新流程圖。副本使用 Excalidraw 原生物件，可直接拖動節點、編輯文字或整輪撤回。再次整理時會略過先前產生的副本。辨識在瀏覽器完成，不需要金鑰，沒有手寫文字 OCR。

[整合研究、測試與限制](docs/sketch.md)。執行 `npm run build && npm run draft` 重跑 Chromium 手繪測試。

## 工作音景

在白板頂欄選「♪ 音景」，選擇情境並按播放。配樂與環境音可分別調整，任一滑桿歸零即可單聽另一軌。瀏覽器記住音景和音量，開啟白板時不會自動播放。離開編輯器會停止並釋放音訊。

內含五組原創純音樂及環境音，使用 Web Audio API 解碼本機 Ogg Opus 檔案。使用支援此格式的現代瀏覽器。選曲與評分見 [音景評選](docs/soundscapes.md)。建置後以 `npm run sound` 在 Chromium 驗證播放。

## GitHub Pages

公開首頁與應用程式共用 Landing.jsx。執行 `npm run test:pages` 可建置並測試靜態首頁，若 Chromium 位於其他路徑請設定 CHROME。以 `node pages-e2e.js https://jaylooloomi.github.io/whiteboard-agent/` 可驗證線上版本。

GitHub Pages 從 gh-pages 分支根目錄發布。更新時僅將 dist-pages/ 的內容（包含 .nojekyll）同步至該分支。main 更新不會自動發布。公開站只提供圖表示範與安裝說明，不連線到私人服務。
