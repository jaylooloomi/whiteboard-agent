// Opt-in provider check. Only synthetic prompts are sent to the configured endpoint.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { appendFileSync } from "node:fs";
const suites = {
  流程圖: [
    "購物車 付款 完成",
    "註冊 驗證 登入",
    "提交 審核 通過",
    "搜尋 選擇 購買",
    "建置 測試 部署",
    "草稿 校對 發布",
    "預約 報到 看診",
    "下載 安裝 啟動",
    "申請 受理 結案",
    "客戶提交退貨申請 倉庫核對退貨品項與數量 財務確認並原路退款",
  ],
  心智圖: [
    "旅行 交通 住宿 高鐵",
    "閱讀 小說 散文 推理",
    "飲食 主食 飲品 米飯",
    "運動 球類 游泳 籃球",
    "家庭 支出 收入 房租",
    "設計 色彩 字體 藍色",
    "城市 交通 景點 捷運",
    "團隊 工程 設計 後端",
    "活動 場地 宣傳 教室",
    "產品 使用者研究 原型設計 深度訪談",
  ],
  架構圖: [
    "前端 API 資料庫 快取",
    "手機 閘道 訂單 付款",
    "網頁 代理 服務甲 服務乙",
    "客戶端 中介層 日誌 儲存",
    "感測器 接收器 分析 告警",
    "相機 處理器 備份 辨識",
    "表單 伺服器 郵件 簡訊",
    "平板 路由器 主機 備機",
    "App Gateway SQL Redis",
    "瀏覽器 反向代理 靜態檔案服務 動態內容服務",
  ],
};
function sample(kind, line, i) {
  const [a, b, c, d] = line.split(" ");
  const pairs =
    kind === "流程圖"
      ? [
          [a, b],
          [b, c],
        ]
      : kind === "心智圖"
        ? [
            [a, b],
            [a, c],
            [b, d],
          ]
        : [
            [a, b],
            [b, c],
            [b, d],
          ];
  const q =
    (i % 2 ? "麻煩幫我畫一下" : "建立") +
    kind +
    "，只用以下節點與方向，名稱照寫：" +
    pairs.map((p) => p.join("→")).join("，");
  return { q, pairs };
}
function score(actions, pairs) {
  const names = new Map(
    actions.filter((a) => a.type === "add").map((a) => [a.id, a.label]),
  );
  const edges = actions
    .filter((a) => a.from)
    .map((a) => [names.get(a.from), names.get(a.type === "add" ? a.id : a.to)]);
  return (
    actions.every((a) => ["add", "link"].includes(a.type)) &&
    names.size === new Set(pairs.flat()).size &&
    edges.length === pairs.length &&
    pairs.every(([a, b]) => edges.some(([x, y]) => x === a && y === b))
  );
}
const live = process.argv.includes("--live");
if (live && !process.env.OPENAI_API_KEY) throw Error("請先設定 OPENAI_API_KEY");
const server = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    DB: ":memory:",
    PORT: 3844,
    OPENAI_API_KEY: live ? process.env.OPENAI_API_KEY : "",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
try {
  let cookie = "";
  async function post(path, body) {
    const r = await fetch("http://127.0.0.1:3844/api/" + path, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error(String(r.status));
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return r.json();
  }
  await post("login", {
    name: "fixture",
    password: "quality-suite",
    register: true,
  });
  const { id } = await post("boards", {});
  for (const [kind, topics] of Object.entries(suites)) {
    let passed = 0;
    for (const [i, topic] of topics.entries()) {
      const { q, pairs } = sample(kind, topic, i);
      let successes = 0;
      for (let round = 0; round < (live ? 3 : 1); round++) {
        const start = Date.now();
        let actions = [],
          error;
        try {
          actions = (
            await post("b/" + id + "/plan", {
              q,
              mode: "edit",
              rev: 0,
              selection: [],
              tab: "quality",
            })
          ).actions;
        } catch (e) {
          error = e.message;
        }
        const ok = score(actions, pairs);
        if (ok) successes++;
        if (live) {
          appendFileSync(
            "quality-results.jsonl",
            JSON.stringify({
              kind,
              q,
              pairs,
              actions,
              error,
              ok,
              round,
              ms: Date.now() - start,
            }) + "\n",
          );
          await sleep(Math.max(0, 2100 - (Date.now() - start)));
        }
      }
      if (successes >= (live ? 2 : 1)) passed++;
    }
    console.log(kind, passed + "/10");
    if (passed < 9) process.exitCode = 1;
  }
} finally {
  server.kill();
}
