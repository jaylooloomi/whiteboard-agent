import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";

const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DB: ":memory:", PORT: 3857, OPENAI_API_KEY: "" },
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
  const requests = new Set();
  p.on("request", (req) => {
    if (req.url().endsWith(".ogg")) requests.add(req.url());
  });
  await p.addInitScript(() => {
    window.tracks = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.tracks.push(this);
      return original.apply(this, args);
    };
  });
  try {
    await p.goto("http://127.0.0.1:3857");
    await p.getByRole("button", { name: "免費開始" }).click();
    await p.locator("[name=name]").fill("test");
    await p.locator("[name=password]").fill("test12345");
    await click("註冊");
    await click("＋ 新增白板");
    await p.locator("canvas").first().waitFor();
    await click("♪ 音景");
    assert.equal(requests.size, 0);
    assert.ok(
      (
        await p.locator(".sound-option[aria-pressed=true]").innerText()
      ).includes("午後咖啡"),
    );
    await click("播放");
    const titles = ["午後咖啡", "窗邊留白", "潮汐之間", "林間手稿", "夜色節點"];
    for (const [i, title] of titles.entries()) {
      if (i)
        await p.locator(".sound-option").filter({ hasText: title }).click();
      await wait("播放中 · " + title);
      const state = await p.evaluate(() =>
        window.tracks.slice(-2).map((s) => ({
          playing: s.context.state,
          loop: s.loop,
          length: s.buffer.duration,
          signal: s.buffer.getChannelData(0).some((x) => Math.abs(x) > 0.001),
        })),
      );
      assert.equal(state.length, 2);
      state.forEach((t, k) => {
        assert.equal(t.playing, "running");
        assert.ok(t.loop && t.signal);
        assert.ok(Math.abs(t.length - (k ? 22 : 46)) < 0.01);
      });
    }
    assert.equal(requests.size, 10);
    await p.getByLabel("配樂", { exact: true }).fill("0");
    await p.getByLabel("環境音", { exact: true }).fill("31");
    await click("停止");
    await click("播放");
    await wait("播放中 · 夜色節點");
    await p.keyboard.press("Escape");
    await p.locator("header button").first().click();
    await p.waitForFunction(() =>
      window.tracks.every((s) => s.context.state === "closed"),
    );
    await p.getByText("未命名白板").first().click();
    await click("♪ 音景");
    await wait("播放");
    assert.equal(await p.getByLabel("配樂", { exact: true }).inputValue(), "0");
    assert.equal(
      await p.getByLabel("環境音", { exact: true }).inputValue(),
      "31",
    );
    assert.ok(
      (
        await p.locator(".sound-option[aria-pressed=true]").innerText()
      ).includes("夜色節點"),
    );
    console.log(
      "5 soundscapes, 10 audio buffers, looping, stop/restart, persistence and close passed",
    );
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(0, 400));
    throw e;
  }
} finally {
  await browser?.close();
  server.kill();
}
