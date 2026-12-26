# 本機驗收紀錄

驗收環境為 Linux、Node.js 24、Chromium、SQLite、本機指令解析。測試不需要模型憑證。本輪依使用者選擇只驗收本機模式，未評估正式部署、原生 Safari、Edge、外部協作房間或付費模型。原始 SPEC 與 CSV 保留作為最初需求基準，以下為可重跑的實測範圍。

| 對應 | 驗證內容 | 重跑 |
|---|---|---|
| T01 | 實際向 excalidraw-room-mcp 0.8.1 送出 initialize 與 tools/list，取得 18 個工具，含 read_scene、update_elements、poll_room。採用直接場景 API 執行私人白板寫入。未加入外部房間 | 見下方 |
| T02 | 版本 7 拒絕不存在端點，合法內容重送兩次維持版本 8，同 ID 不同內容拒絕 | npm test |
| T03–06 | 實際重開白板、下載並解析 .excalidraw、手動改名、綁定方向及未接線辨識。改接與十次位移用合成資料驗證。未在另一套編輯器驗證匯入 | npm test 與 npm run e2e |
| T07–09 | 三類成圖的節點與關係、分批繪製及停止。版面採避讓與簡單放射布局，未評分所有長字及線條交叉 | npm run e2e |
| T10–12 | 只討論不改圖，重名後選第二個修改，手改文字後反向追問及插入 | npm run e2e |
| T13–15 | 實際拖動付款節點後新增分支，核對座標及色彩。攔截並延遲改名回應，手動畫矩形後確認拒絕過期回應。另測選區批次改名及越界拒絕。越界需重新選取，沒有跨區確認視窗 | npm test 與 npm run e2e |
| T16–18 | 刪除前顯示相依連線數，取消、確認、整輪撤回、重做及停止。確認使用瀏覽器阻塞對話框，持久化另外檢查版本 | npm run e2e |
| T19–20 | 斷網改標題、重連儲存。另一分頁唯讀，阻斷其請求並連續寫入兩次後重連，取得最新版本。採快照補同步，沒有逐事件 SSE 續傳 | npm run e2e |
| T21–23 | 本機替身模擬無效回應及 429，帳號隔離、第二分頁唯讀、指令型文字只當資料。未測真實供應商逾時 | npm test 與 npm run e2e |
| T24 | 100 次大綱、100 次本機 API 儲存及 50 次本機建圖計畫。原始毫秒紀錄見 benchmark.json，不含瀏覽器繪製、80ms 網路或模型 | node bench.js |
| T25 | 明確箭頭語法每類 10/10，合計 30/30。本機解析器為確定性程式，每題一次 | node quality.js |
| T26–27 | Chromium 合成中文組字事件、實際畫布文字修改、後續追問、分支、插入、撤回重做、重開及匯出 | npm run e2e |

## MCP 工具探查

以 Node.js 24 執行，僅列出工具，不建立遠端房間。

~~~sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"1"}}}' '{"jsonrpc":"2.0","method":"notifications/initialized"}' '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' | npx --yes excalidraw-room-mcp@0.8.1
~~~

## 使用限制

本機模式適用於明確的箭頭關係、範例及有限編輯指令。複雜自由對話、推理與自動歸納仍需模型。若要精確畫分支，可輸入「前端 → API，API → 資料庫，API → 快取」。若遇到同名節點先選取範圍。變更衝突時保留手動編輯，請重新發送指令。復原記錄保留在目前分頁，重開後只保留已儲存場景和對話。
