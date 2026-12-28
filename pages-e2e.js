import { chromium } from "playwright";
import express from "express";
import assert from "node:assert/strict";
const app = express();
app.use("/whiteboard-agent", express.static("dist-pages"));
const local = app.listen(0, "127.0.0.1");
await new Promise((resolve) => local.once("listening", resolve));
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + local.address().port + "/whiteboard-agent/";
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 910 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("request", (req) => {
      if (!req.url().startsWith(url) || req.url().includes("/api/"))
        errors.push(req.url());
    });
    page.on("response", (r) => {
      if (!r.ok()) errors.push(r.url());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const result = await page.goto(url);
    assert.equal(result.status(), 200);
    await page.getByText("顧客點餐", { exact: true }).waitFor();
    await page.waitForFunction(
      () =>
        document.images.length > 0 &&
        [...document.images].every((i) => i.naturalWidth > 0),
    );
    assert.equal(await page.locator("form,input").count(), 0);
    assert.equal(
      await page.locator(".ink-source").getAttribute("href"),
      "https://github.com/jaylooloomi/whiteboard-agent",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.SHOTS) {
      await page.waitForTimeout(1350);
      await page.screenshot({
        path: process.env.SHOTS + "/pages-" + width + ".png",
        fullPage: true,
      });
    }
    await page.getByText("看下一個示範").click();
    await page.getByText("週末旅行", { exact: true }).waitFor();
    await page.getByText("架構圖", { exact: true }).click();
    await page.getByText("API 服務", { exact: true }).waitFor();
    await page.locator("summary").first().click();
    await page.locator("details[open] p").waitFor();
    assert.deepEqual(errors, []);
    console.log(result.status(), url, width, "passed");
    await page.close();
  }
} finally {
  await browser?.close();
  local.close();
}
