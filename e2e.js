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
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const p = await context.newPage();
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
    await p.getByRole("button", { name: "免費開始" }).click();
    await p.locator("[name=name]").fill("test");
    await p.locator("[name=password]").fill("test12345");
    await click("註冊");
    await click("＋ 新增白板");
    await p.locator("canvas").first().waitFor();
    const input = p.locator("footer textarea");
    await input.fill("中文組字");
    await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    assert.equal(await input.inputValue(), "中文組字");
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
    const cx = area.x + area.width / 2,
      cy = area.y + area.height / 2;
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 75, cy, { steps: 12 });
    await p.mouse.up();
    await wait("已儲存");
    const paymentId = f.nodes[1].id;
    const moved = (await exportScene()).find((e) => e.id === paymentId);
    assert.ok(moved.x > 160);
    await click("對話");
    await send("購物車下一步是什麼？");
    await wait("信用卡");
    await p.getByLabel("模式").selectOption("talk");
    await send("刪除信用卡");
    assert.equal(graph(await exportScene()).nodes.length, 3);
    await p.getByLabel("模式").selectOption("auto");
    await send("信用卡加入失敗分支到重試");
    const preserved = (await exportScene()).find((e) => e.id === paymentId);
    for (const k of ["x", "y", "backgroundColor", "strokeColor"])
      assert.equal(moved[k], preserved[k]);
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
    await click("＋ 新增白板");
    await p.locator("canvas").first().waitFor();
    await send("以旅行為中心的心智圖");
    const mind = graph(await exportScene());
    assert.equal(mind.nodes.length, 4);
    assert.equal(mind.edges.length, 3);
    await click("撤回這次改圖");
    await wait("已儲存");
    assert.equal((await exportScene()).length, 0);
    await send("畫前端、API、資料庫與快取架構");
    const arch = graph(await exportScene());
    assert.equal(arch.nodes.length, 4);
    assert.equal(arch.edges.length, 3);
    let preview;
    p.once("dialog", async (d) => {
      preview = d.message();
      await d.dismiss();
    });
    await send("刪除API");
    assert.match(preview, /3 條連線/);
    assert.equal(graph(await exportScene()).nodes.length, 4);
    p.once("dialog", async (d) => await d.accept());
    await send("刪除API");
    const removed = graph(await exportScene());
    assert.equal(removed.nodes.length, 3);
    assert.equal(removed.edges.length, 0);
    await send("新增付款");
    await send("新增付款");
    await send("付款改為刷卡");
    await wait("請在畫布選取要修改的節點，切換至「選取」後再送出。");
    await click("畫布大綱");
    await p
      .locator("aside .scroll button")
      .filter({ hasText: "付款" })
      .last()
      .click();
    await click("全圖");
    await send("付款改為刷卡");
    const disambiguated = graph(await exportScene()).nodes;
    assert.deepEqual(
      disambiguated.slice(-2).map((n) => n.label),
      ["付款", "刷卡"],
    );
    await click("選取");
    const other = await p.context().newPage();
    await other.goto(p.url());
    await other.getByText("未命名白板").first().click();
    await other.getByText("唯讀", { exact: true }).waitFor({ timeout: 6000 });
    assert.ok(await other.locator("footer textarea").isDisabled());
    await other.route("**/api/b/*", (r) => r.abort());
    await p.getByLabel("標題", { exact: true }).fill("同步 1");
    await wait("已儲存");
    await p.getByLabel("標題", { exact: true }).fill("同步 2");
    await wait("已儲存");
    await other.getByText("唯讀 · 等待重新連線").waitFor({ timeout: 9000 });
    await other.unroute("**/api/b/*");
    await other.waitForFunction(
      () => document.querySelector("header input").value === "同步 2",
      null,
      { timeout: 9000 },
    );
    await other.close();
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    await p.route(
      "**/plan",
      async (route) => {
        const response = await route.fetch();
        await pending;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    await input.fill("刷卡改為現金");
    await click("送出 ↑");
    await wait("理解中");
    await p.mouse.click(cx, cy);
    await p.keyboard.press("r");
    await p.mouse.move(cx, cy + 150);
    await p.mouse.down();
    await p.mouse.move(cx + 100, cy + 210, { steps: 5 });
    await p.mouse.up();
    release();
    await wait("畫布已變動，請重新送出");
    assert.ok(graph(await exportScene()).nodes.some((e) => e.label === "刷卡"));
    console.log("Chromium journey passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(0, 450));
    throw e;
  }
} finally {
  await browser?.close();
  server.kill();
}
