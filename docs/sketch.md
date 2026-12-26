# 從草稿到可編輯流程圖

## 研究依據

查閱 Excalidraw v0.18.1 的原始碼，與安裝版本相同。以下連結固定到 a2ec2889。

- [element/types.ts](https://github.com/excalidraw/excalidraw/blob/a2ec2889babf7d2295469c6d90ebe77fae57df84/packages/excalidraw/element/types.ts) 定義自由筆跡的 LocalPoint 與箭頭的起訖綁定。以元素原點加局部座標重建軌跡，優先採用已綁定 ID。
- [data/transform.ts](https://github.com/excalidraw/excalidraw/blob/a2ec2889babf7d2295469c6d90ebe77fae57df84/packages/excalidraw/data/transform.ts) 的 convertToExcalidrawElements 可從圖形、label 及 start/end ID 建立原生元素。先為副本配置 UUID 再關閉 ID 重新生成。
- [data/restore.ts](https://github.com/excalidraw/excalidraw/blob/a2ec2889babf7d2295469c6d90ebe77fae57df84/packages/excalidraw/data/restore.ts) 的 restoreElements 負責修復綁定及更新文字尺寸。整批放入 updateScene，沿用原本儲存、復原及匯出功能。

## 設計與邊界

sketch.js 把閉合筆跡依弧長取 32 個點，正規化後以雙向 Chamfer 距離在 21 個合成輪廓範例中找三個近鄰，分類成矩形、橢圓或菱形。這個小型本機分類器只辨識形狀。沒有傳送截圖、呼叫外部模型或推測業務邏輯。框內打字或原生綁定文字會保留，手寫文字需自行補上。

自由筆跡的框需單筆接近閉合且寬高至少 24 畫布單位。未綁定線條的端點須在框內或距框 38 單位內，最近兩個框距離差小於 5 時保留未連接狀態。手繪箭頭以筆順判斷方向，利用距起筆最遠的點降低箭翼干擾。反向起筆、拆成多筆的框、旋轉圖形、過度重疊與塗鴉可能誤判。可在預覽更正形狀、反轉或略過線條，或改用原生箭頭。沒有線的框不會因為靠得近而自動相連。

Dagre 依有向圖分層，支援循環與上下、左右兩種方向。綠色標示端點、藍色標示中間步驟、琥珀色標示判斷。每次最多 100 個節點，複雜草稿可框選局部。SVG 僅用於預覽，文字度量與原生畫布可能有差異。副本與原稿獨立，修改其中一邊不會覆寫另一邊。預覽中的自訂標籤要建立副本後才會儲存。

## 可重跑的測試

使用 Node 24、Linux Chromium，執行 npm ci、npm run build、npm test、npm run draft、npm run e2e。可將 SHOTS 設為已存在的輸出目錄以保存兩張截圖和兩份原生檔案。測試使用獨立記憶體資料庫，無需登入正式帳號。

draft-e2e.js 直接操作 Excalidraw 的 P 畫筆及滑鼠。畫四個不規則框和三條線，等候自動預覽，手動填入「收到訂單」「庫存足夠？」「安排出貨」「通知補貨」與「是」「否」。切換排列後建立副本，解析下載的 .excalidraw 檢查三條有向關係、菱形、分支標籤與七筆原始座標。撤回後只剩七筆原稿。重做後拖曳判斷節點，檢查箭頭座標隨之改變，關閉重開再檢查圖關係。此次案例通過。這是固定筆跡的整合測試，沒有估計真實使用者的手繪準確率。
