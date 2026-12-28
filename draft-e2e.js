import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { graph } from "./graph.js";
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DB: ":memory:", PORT: 3855, OPENAI_API_KEY: "" },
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
  const exportScene = async (name) => {
    let download = p.waitForEvent("download");
    await click("匯出");
    const file = await download;
    if (name && process.env.SHOTS)
      await file.saveAs(process.env.SHOTS + "/" + name + ".excalidraw");
    return JSON.parse(readFileSync(await file.path())).elements;
  };
  try {
    await p.goto("http://127.0.0.1:3855");
    await p.getByRole("button", { name: "免費開始" }).click();
    await p.locator("[name=name]").fill("test");
    await p.locator("[name=password]").fill("test12345");
    await click("註冊");
    await click("＋ 新增白板");
    await p.locator("canvas").first().waitFor();

    const area = await p.locator(".canvas").boundingBox();
    await p.mouse.click(area.x + 340, area.y + 120);
    await p.keyboard.press("p");
    async function stroke(pts) {
      const xy = ([x, y]) => [area.x + x, area.y + y];
      await p.mouse.move(...xy(pts[0]));
      await p.mouse.down();
      for (const pt of pts.slice(1))
        await p.mouse.move(...xy(pt), { steps: 6 });
      await p.mouse.up();
    }
    await stroke([
      [395, 105],
      [525, 110],
      [530, 167],
      [390, 163],
      [393, 104],
    ]);
    await stroke([
      [459, 262],
      [551, 329],
      [455, 392],
      [369, 326],
      [460, 265],
    ]);
    await stroke([
      [163, 515],
      [339, 518],
      [334, 592],
      [160, 587],
      [165, 514],
    ]);
    await stroke([
      [598, 510],
      [746, 508],
      [748, 573],
      [591, 576],
      [598, 512],
    ]);
    await stroke([
      [465, 173],
      [462, 250],
      [452, 239],
      [461, 251],
      [471, 238],
    ]);
    await stroke([
      [367, 332],
      [242, 414],
      [241, 504],
    ]);
    await stroke([
      [557, 326],
      [674, 390],
      [680, 495],
    ]);
    await wait("4 個節點 · 3 條連線");
    for (const [i, t] of [
      "收到訂單",
      "庫存足夠？",
      "安排出貨",
      "通知補貨",
    ].entries())
      await p.getByLabel("名稱 " + (i + 1)).fill(t);
    await p.getByLabel("連線標籤 2").fill("是");
    await p.getByLabel("連線標籤 3").fill("否");
    await p.getByLabel("排列方向").selectOption("LR");
    await p.getByLabel("排列方向").selectOption("TB");
    await p.locator("aside .scroll").evaluate((el) => (el.scrollTop = 0));
    await wait("已儲存");
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/draft.png" });
    const raw = await exportScene("draft");
    assert.equal(raw.filter((e) => e.type === "freedraw").length, 7);
    await click("建立可編輯副本");
    await wait("已儲存");
    const result = await exportScene("flow");
    const fresh = result.filter((e) => e.customData?.flowCopy);
    const g = graph(fresh);
    assert.equal(g.nodes.length, 4);
    assert.equal(g.edges.length, 3);
    assert.deepEqual(
      g.edges.slice(1).map((e) => e.label),
      ["是", "否"],
    );
    assert.equal(fresh.filter((e) => e.type === "diamond").length, 1);
    const label = (id) => g.nodes.find((n) => n.id === id)?.label;
    assert.deepEqual(
      g.edges.map((e) => [label(e.from), label(e.to)]),
      [
        ["收到訂單", "庫存足夠？"],
        ["庫存足夠？", "安排出貨"],
        ["庫存足夠？", "通知補貨"],
      ],
    );
    assert.deepEqual(
      result.filter((e) => e.type === "freedraw").map((e) => e.points),
      raw.map((e) => e.points),
    );
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/flow.png" });
    await click("撤回這次改圖");
    await wait("已儲存");
    assert.equal((await exportScene()).length, 7);
    await click("↷ 重做");
    await wait("已儲存");
    assert.equal((await exportScene()).length, result.length);
    const cx = area.x + area.width / 2,
      cy = area.y + area.height / 2;
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 65, cy, { steps: 12 });
    await p.mouse.up();
    await wait("已儲存");
    const moved = (await exportScene()).filter((e) => e.customData?.flowCopy);
    const diamond = (xs) => xs.find((e) => e.type === "diamond");
    assert.ok(diamond(moved).x > diamond(fresh).x + 40);
    const firstArrow = (xs) => xs.find((e) => e.id === g.edges[0].id);
    assert.notDeepEqual(firstArrow(moved).points, firstArrow(fresh).points);
    assert.deepEqual(graph(moved), g);
    await p.locator("header button").first().click();
    await p.getByText("未命名白板").first().click();
    await p.locator("canvas").first().waitFor();
    assert.deepEqual(
      graph((await exportScene()).filter((e) => e.customData?.flowCopy)),
      g,
    );
    console.log("Freehand to editable flow passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(0, 500));
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/error.png" });
    throw e;
  }
} finally {
  await browser?.close();
  server.kill();
}
