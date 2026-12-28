// Connect only to an explicitly USB-authorized phone. Use an isolated in-memory server.
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
const adb = (...args) =>
  execFileSync("adb", ["-d", ...args], { encoding: "utf8" }).trim();
const prop = (k) => adb("shell", "getprop", k);
const emulate = process.argv.includes("--emulate");
if (!emulate)
  assert.notEqual(prop("ro.kernel.qemu"), "1", "Use a physical USB device");
const model = emulate ? "Pixel 7" : prop("ro.product.model");
const child = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    DB: ":memory:",
    HOST: "127.0.0.1",
    PORT: "3878",
    OPENAI_API_KEY: "",
    SECURE_COOKIE: "0",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser,
  page,
  port,
  reverse = false;
try {
  await once(child.stdout, "data");
  if (emulate) {
    browser = await chromium.launch({
      executablePath: process.env.CHROME || "/usr/bin/chromium",
      args: ["--no-sandbox"],
    });
    page = await browser.newPage(devices[model]);
  } else {
    adb("reverse", "--no-rebind", "tcp:3878", "tcp:3878");
    reverse = true;
    port = adb("forward", "tcp:0", "localabstract:chrome_devtools_remote");
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    page = await browser.contexts()[0].newPage();
  }
  await page.goto("http://127.0.0.1:3878");
  assert.ok(await page.evaluate(() => navigator.maxTouchPoints > 0));
  const tap = async (text) => {
    const el = page.getByText(text, { exact: true }).first();
    await el.scrollIntoViewIfNeeded();
    const b = await el.boundingBox();
    const session = await page.context().newCDPSession(page);
    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    } finally {
      await session.detach();
    }
  };
  await tap("免費開始");
  await page.locator("[name=name]").fill("phone");
  await page.locator("[name=password]").fill("phone-test");
  await tap("註冊");
  await tap("＋ 新增白板");
  await page.locator("footer textarea").fill("購物車 → 付款 → 完成");
  await tap("送出 ↑");
  await page.getByText("已儲存", { exact: true }).waitFor();
  await tap("工作室");
  await tap("檢查");
  await tap("離線五角色檢查");
  await page
    .getByText("「付款」缺少替代路徑，請模擬逾時或拒絕。", { exact: true })
    .waitFor();
  console.log(
    emulate ? "Touch emulation passed" : "Android USB passed",
    model,
    browser.version(),
  );
} finally {
  child.kill();
  await page?.close().catch(() => {});
  await browser?.close();
  if (port) adb("forward", "--remove", "tcp:" + port);
  if (reverse) adb("reverse", "--remove", "tcp:3878");
}
