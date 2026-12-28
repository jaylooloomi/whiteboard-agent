// Local, opt-in smoke test. Refuse a remote model URL.
import { chromium } from "playwright";
import { once } from "node:events";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const url = new URL(process.env.OPENAI_BASE_URL || "http://127.0.0.1:3889/v1");
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  throw Error("Local model only");
const child = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    DB: ":memory:",
    PORT: 3890,
    OPENAI_API_KEY: "local",
    MOLI_COMPACT: "1",
    OPENAI_MODEL: process.env.MOLI_TEST_MODEL || "local",
    OPENAI_BASE_URL: url.href,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(child.stdout, "data");
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage();
  p.setDefaultTimeout(180000);
  const btn = (t) => p.getByText(t, { exact: true }).first();
  await p.goto("http://127.0.0.1:3890");
  await p.getByRole("button", { name: "免費開始" }).click();
  await p.locator("[name=name]").fill("local");
  await p.locator("[name=password]").fill("localtest");
  await btn("註冊").click();
  await btn("＋ 新增白板").click();
  await p.locator("canvas").first().waitFor();
  await p.getByLabel("模式").selectOption("stream");
  await p.locator("footer textarea").fill("請畫出帳號、驗證、完成三個步驟");
  await btn("送出 ↑").click();
  await btn("已完成串流").waitFor();
  await btn("畫布大綱").click();
  const labels = await p.locator(".scroll button").allTextContents();
  assert.deepEqual(labels, ["帳號", "驗證", "完成"]);
  await btn("工作室").click();
  await btn("補完").click();
  await btn("AI 補完").click();
  await btn("模型建議，確認後才會套用").waitFor();
  assert.equal(await p.locator(".ghostLayer").count(), 1);
  await btn("檢查").click();
  const start = Date.now();
  const response = p.waitForResponse((r) => r.url().endsWith("/review"), {
    timeout: 390000,
  });
  await btn("模型共同審查（6 次請求）").click();
  const result = await response;
  assert.equal(result.status(), 200);
  const rows = await result.json();
  assert.deepEqual(
    rows.map((r) => r.role),
    ["產品", "架構", "體驗", "QA", "反方", "統整"],
  );
  const engines = process.env.MOLI_REVIEW_MODELS?.split(",").map((s) =>
    s.trim(),
  );
  if (process.env.MOLI_TEST_MODEL) {
    assert.equal(new Set(engines).size, 5);
    assert.deepEqual(
      rows.slice(0, 5).map((r) => r.model),
      engines,
    );
  }
  for (const row of rows) {
    assert.ok(row.reason?.trim(), row.role + " empty response");
    console.log(
      row.role,
      row.model || "summary",
      row.reason.trim().length,
      "characters",
    );
  }
  console.log("Review duration (ms)", Date.now() - start);
  await btn("已整合角色意見").waitFor();
  assert.equal(await p.locator(".studio article").count(), 6);
  console.log("Local model role review passed");
  console.log("Local model streaming and suggestion preview passed", labels);
} finally {
  await browser?.close();
  child.kill();
}
