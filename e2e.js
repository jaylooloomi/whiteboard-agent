import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { graph } from "./graph.js";
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DB: ":memory:", PORT: 3837, OPENAI_API_KEY: "" },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  const click = (s) => p.getByText(s, { exact: true }).first().click();
  const wait = (s) => p.getByText(s, { exact: true }).first().waitFor();
  const send = async (q) => {
    await p.locator("footer textarea").fill(q);
    await click("送出 ↑");
    await wait("送出 ↑");
    await wait("已儲存");
  };
  const exportScene = async () => {
    let download = p.waitForEvent("download");
    await click("匯出");
    return JSON.parse(readFileSync(await (await download).path())).elements;
  };
  try {
    await p.goto("http://127.0.0.1:3837");
    await p.locator("[name=name]").fill("test");
    await p.locator("[name=password]").fill("test12345");
    await click("註冊");
    await click("＋ 新增白板");
    await p.locator("canvas").first().waitFor();
    await send("畫出購物車 → 付款 → 完成");
    const f = graph(await exportScene());
    assert.deepEqual(
      f.nodes.map((n) => n.label),
      ["購物車", "付款", "完成"],
    );
    assert.equal(f.edges.filter((e) => e.from && e.to).length, 2);
    await click("畫布大綱");
    await click("付款");
    await p
      .locator("aside button")
      .filter({ hasText: "付款" })
      .first()
      .evaluate((e) => e.blur());
    await p.waitForTimeout(500);
    const area = await p.locator(".canvas").boundingBox();
    await p.mouse.dblclick(area.x + area.width / 2, area.y + area.height / 2);
    const text = p.locator(".canvas textarea");
    await text.waitFor();
    await text.fill("信用卡");
    await p.keyboard.press("Escape");
    await wait("信用卡");
    await wait("已儲存");
    await click("對話");
    await send("購物車下一步是什麼？");
    await wait("信用卡");
    await send("信用卡加入失敗分支到重試");
    await send("信用卡後插入驗證");
    assert.equal(graph(await exportScene()).nodes.length, 5);
    await click("↶ 復原");
    await wait("已儲存");
    assert.equal(graph(await exportScene()).nodes.length, 4);
    await click("↷ 重做");
    await wait("已儲存");
    assert.equal(graph(await exportScene()).nodes.length, 5);
    await p.locator("header button").first().click();
    await p.getByText("未命名白板").first().click();
    await p.locator("canvas").first().waitFor();
    assert.equal(graph(await exportScene()).nodes.length, 5);
    await p.context().setOffline(true);
    await p.getByLabel("標題", { exact: true }).fill("離線測試");
    await wait("本機待同步");
    await p.context().setOffline(false);
    await wait("已儲存");
    await p.locator("footer textarea").fill("畫出 A → B → C → D → E");
    await click("送出 ↑");
    await wait("繪製中");
    await click("停止");
    await wait("已停止");
    await wait("已儲存");
    const count = graph(await exportScene()).nodes.length;
    assert.ok(count > 5 && count < 10);
    await click("↶ 復原");
    await wait("已儲存");
    assert.equal(graph(await exportScene()).nodes.length, 5);
    await p.locator("header button").first().click();
    await p.getByText("離線測試").first().waitFor();
    console.log("Chromium journey passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(0, 450));
    throw e;
  }
} finally {
  await browser?.close();
  server.kill();
}
