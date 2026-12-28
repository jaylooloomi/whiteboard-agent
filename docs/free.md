# 零 API 費用的工作室

預設啟動不需要金鑰。自己的硬體、網路與電力仍有成本。雲端免費層會調整，使用前先核對帳號方案及配額。

## 1. 直接畫出有分支的圖

在空白板用一般編輯模式貼上這段，或在 llama.cpp 緊湊模式用串流新增。

```text
登入 → 驗證 → 成功 → 完成；驗證 → 失敗 → 重試 → 驗證；失敗 → 完成
```

應有六個節點、七條連線。相同名稱代表同一個節點，若要區分請加編號。用分號分開路徑，箭頭支援 → 和 ->。這種明確語法在小模型模式也直接由程式解析。純自然語言的分支推理仍取決於模型。

## 2. 五角色檢查

工作室 → 檢查 → 離線五角色檢查。產品檢查終點，架構檢查入口與孤立節點，體驗核對分支，QA 統計可測路徑，反方找出欠缺錯誤處理的步驟。全部在瀏覽器內完成，這五項是規則檢查。

若有足夠記憶體和磁碟，可在自己的電腦安裝 [Ollama](https://docs.ollama.com/api/openai-compatibility)，分別下載五個模型。以下為可調整範例，先以 ollama list 確認名稱，依各模型授權使用。

```sh
for m in qwen2.5:3b llama3.2:3b gemma3:1b phi3:mini qwen2.5-coder:3b
do
  ollama pull "$m" || exit 1
done
export OPENAI_BASE_URL=http://127.0.0.1:11434/v1 OPENAI_API_KEY=ollama
export OPENAI_MODEL=qwen2.5:3b
export MOLI_REVIEW_MODELS=qwen2.5:3b,llama3.2:3b,gemma3:1b,phi3:mini,qwen2.5-coder:3b
export MOLI_COMPACT=0
npm start
```

點「模型共同審查」，順序為產品、架構、體驗、QA、反方。每個角色會顯示指定的模型代號。未填的位置回退至主模型。主模型再統整一次，總共六次請求。多模型會依序呼叫同一端點，每次上限 60 秒。只驗過模擬端點分流和單一 Qwen 實機推論，未跑完上述五份權重。勿在有機密資料的白板啟用外部模型。

## 3. 辨識驗收

依 README 安裝 Python 和 Tesseract 語言包，分別跑 npm run vision 和 OCR_LANG=chi_tra+eng npm run vision。合成筆跡 123 必須排首位，原候選仍可人工選取。混合語言會對數字候選再以英文辨識確認。實際中文筆跡、混合編號與照片需人工校對。

## 4. 私人部署與協作

```sh
docker build -t moli:private .
docker run -d --name moli-private --restart unless-stopped -p 127.0.0.1:3860:3000 -v moli-private-data:/data moli:private
```

在主機開啟 http://127.0.0.1:3860 。以兩個瀏覽器設定檔註冊不同測試帳號，邀請第二人、改標題、重啟容器、確認兩人都可讀回、撤銷後確認第二人無法再讀。已有 SSH 存取權的使用者可以用 ssh -N -L 3860:127.0.0.1:3860 user@host 連線。只授權信任的主機使用者。不要直接將開放註冊的服務對外暴露。更換主機前需備份資料卷，Cloud 工作階段並無永久在線保證。

## 5. 手機

在有 Android 手機的電腦上執行 npm ci 和 npm run build，安裝 Android Platform Tools，依 [Android 官方說明](https://developer.android.com/studio/run/device) 開啟 USB 偵錯並授權自己的電腦。使用測試手機，開啟 Chrome，確認 adb devices 有一台 USB 裝置，執行 node android-e2e.js。腳本啟動記憶體資料庫，透過 USB 轉送到手機，新增測試頁、觸控註冊、畫圖及驗證離線審查。測完關閉 USB 偵錯。iPhone 仍需另行用 Safari 人工複驗。

[Firebase Test Lab 免費配額](https://firebase.google.com/docs/test-lab/usage-quotas-pricing)列出 Spark 每日最多 5 次實體裝置和 10 次虛擬裝置測試。這需要 Firebase 專案及相容的行動測試套件，不能直接把這個網站網址當作 APK 上傳。

## 6. 外部選項及發布

[GitHub Models](https://docs.github.com/en/billing/concepts/product-billing/github-models) 已退役。[Groq Free Plan](https://console.groq.com/docs/rate-limits) 提供限量推論。若選擇外部傳輸，確認帳號維持 Free Plan，用 Secrets 設定 OPENAI_API_KEY，OPENAI_BASE_URL 設為 https://api.groq.com/openai/v1，OPENAI_MODEL 可選 openai/gpt-oss-20b，關閉 MOLI_COMPACT 並清空本機專用模型清單。先用合成資料檢查六次審查、回傳格式及限流。不要把 GitHub 權杖用作模型金鑰。尚未對此服務發出推論請求。

下載開發套件，解壓到乾淨目錄。node publish.mjs owner/name 僅預覽。經帳號持有人確認後再加 --create --issues 建立私人庫與議題。重跑只加 --issues，依標題略過既有議題。離線驗收以本機 Git 裸庫和模擬 gh 測得九個範例議題，重跑無新增。實際授權和 GitHub API 仍需另外驗收。

## 7. 本機五模型與觸控回歸測試

在已安裝前端套件和 Chromium 的開發機上執行 npm run build。若 Chromium 不在 /usr/bin/chromium，將 CHROME 設為執行檔路徑。

- npm run touch 使用 Chromium 的 Pixel 7 設定及觸控事件，已加入 npm run check。
- npm run android 使用實體 USB 裝置，無法連線時會失敗，不會自動改用模擬裝置。
- npm run panel 需要 Python 3.11 以上、llama-cpp-python[server]==0.3.16 及五份可用 ChatML 輸入的本機 GGUF 權重。模型不隨專案發佈。請依各模型授權取得權重。測試期間保留本機埠 3889、3890。

以下路徑以目前目錄已有五份 Q4_K_M 模型為例，依產品、架構、體驗、QA、反方排序。第一份也負責串流、補完及統整。

```sh
npm run panel -- \
  qwen2.5-0.5b-instruct-q4_k_m.gguf \
  qwen2.5-coder-0.5b-instruct-q4_k_m.gguf \
  SmolLM2-360M-Instruct-Q4_K_M.gguf \
  SmolLM2-135M-Instruct-Q4_K_M.gguf \
  qwen2.5-1.5b-instruct-q4_k_m.gguf
```

測試先檢查 GGUF 檔頭與 SHA-256，拒絕內容相同的檔案。啟動只監聽本機的 llama.cpp，核對模型清單後，透過瀏覽器輸入合成流程，檢查串流順序、補完預覽、五個角色的模型代號、回覆非空及統整結果。模型依序載入，測試結束時關閉服務。檔案雜湊只能區分檔案內容，無法證實訓練來源。回覆非空也不保證建議正確或繁中品質。

本次用上述五份權重依序實測，五角色及統整皆有回覆，六次請求合計 24.049 秒，未計模型服務啟動、畫圖與補完。此為單次測量。檔案 SHA-256 前 12 碼依序為 74a4da8c9fdb、1d9614638d18、2fa3f013dcdd、2e8040ceae78、6a1a2eb6d156。
