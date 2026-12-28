import { chromium, firefox, webkit } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import JSZip from "jszip";
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: 3859, DB: ":memory:", OPENAI_API_KEY: "" },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
try {
  for (const browserType of process.env.ALL_BROWSERS
    ? [chromium, firefox, webkit]
    : [chromium]) {
    const browser = await browserType.launch(
      browserType === chromium
        ? {
            executablePath: process.env.CHROME || "/usr/bin/chromium",
            args: ["--no-sandbox"],
          }
        : browserType === webkit && process.env.WEBKIT
          ? { executablePath: process.env.WEBKIT }
          : {},
    );
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    const txt = (s) => p.getByText(s, { exact: true }).first();
    const click = (s) => txt(s).click();
    const watch = (s) => txt(s).waitFor();
    try {
      await p.goto("http://127.0.0.1:3859");
      await watch("開始畫圖");
      for (const width of [320, 390, 900, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "Landing overflow at " + width,
        );
      }
      await click("看下一個示範");
      await watch("週末旅行");
      await click("架構圖");
      await watch("API 服務");
      await click("流程圖");
      await watch("顧客點餐");
      await click("開始使用需要 API 金鑰嗎？");
      await p.locator("details[open] p").waitFor();
      await click("開始畫圖");
      await p.keyboard.press("Escape");
      await p.locator("dialog").waitFor({ state: "hidden" });
      await p.getByRole("button", { name: "免費開始" }).click();
      await p.locator("[name=name]").fill(browserType.name());
      await p.locator("[name=password]").fill("test12345");
      await click("註冊");
      await click("登出");
      await click("登入");
      const form = p.locator("dialog form");
      await form.locator("[name=name]").fill(browserType.name());
      await form.locator("[name=password]").fill("incorrect-pass");
      await form.getByRole("button", { name: "登入", exact: true }).click();
      await form.getByRole("alert").waitFor();
      await form.locator("[name=password]").fill("test12345");
      await form.getByRole("button", { name: "登入", exact: true }).click();
      await click("＋ 新增白板");
      await p.locator("canvas").first().waitFor();
      await p.locator("footer textarea").fill("購物車 → 付款 → 登入");
      await click("送出 ↑");
      await watch("送出 ↑");
      await watch("已儲存");
      await click("工作室");
      await click("檢查");
      await watch("請確認失敗或不足時的處理方式");
      await click("離線五角色檢查");
      await watch("「付款」缺少替代路徑，請模擬逾時或拒絕。");
      await click("返回流程檢查");
      await click("補完");
      await watch("接受建議");
      await p.locator(".ghostLayer").waitFor();
      if (process.env.SHOTS && browserType === chromium)
        await p.screenshot({ path: process.env.SHOTS + "/ghost.png" });
      await click("接受建議");
      await watch("已儲存");
      await click("推演");
      await click("下一步 → 付款");
      await watch("購物車 → 付款");
      if (browserType === chromium) {
        const animation = p.waitForEvent("download");
        await p.getByLabel("速度").selectOption("4");
        await click("匯出路徑動畫");
        if (process.env.SHOTS)
          await (
            await animation
          ).saveAs(
            process.env.SHOTS +
              "/flow." +
              (await animation).suggestedFilename().split(".").pop(),
          );
        assert.ok(readFileSync(await (await animation).path()).length > 500);
      }
      await click("外觀");
      await click("Midnight");
      await click("套用風格");
      await watch("已儲存");
      if (process.env.SHOTS && browserType === chromium)
        await p.screenshot({ path: process.env.SHOTS + "/studio.png" });
      await click("版本");
      await watch("建立分支");
      await click("建立分支");
      await watch("已建立分支，返回我的白板即可開啟");
      await click("協作");
      await p.locator(".studio textarea").fill("測試記憶");
      await click("保存記憶");
      await watch("已儲存");
      if (browserType === chromium) {
        const peer = await browser.newPage();
        await peer.goto(p.url());
        await peer.getByRole("button", { name: "免費開始" }).click();
        await peer.locator("[name=name]").fill("guest");
        await peer.locator("[name=password]").fill("test12345");
        await peer.getByText("註冊", { exact: true }).click();
        await peer.getByText("我的白板", { exact: true }).waitFor();
        await p.getByPlaceholder("已註冊的帳號").fill("guest");
        p.once("dialog", (d) => d.accept());
        await click("加入協作者");
        await watch("撤銷 guest");
        await peer.reload();
        await peer.getByText("未命名白板").first().click();
        await peer.getByLabel("標題", { exact: true }).fill("同步測試");
        await p.waitForFunction(
          () => document.querySelector("header input").value === "同步測試",
        );
        await peer.close();
      }
      await click("交付");
      for (const fmt of ["SVG", "PNG", "PDF", "SPEC", "下載開發套件 ZIP"]) {
        const item = p.waitForEvent("download");
        await click(fmt);
        const buf = readFileSync(await (await item).path());
        assert.ok(buf.length > 100);
        if (fmt === "PDF") assert.equal(buf.toString("ascii", 0, 4), "%PDF");
        if (fmt === "SPEC") assert.ok(buf.toString().includes("測試記憶"));
        if (fmt.endsWith("ZIP")) {
          if (process.env.SHOTS && browserType === chromium)
            writeFileSync(process.env.SHOTS + "/whiteboard-example.zip", buf);
          const zip = await JSZip.loadAsync(buf);
          assert.ok(
            zip.file("AGENTS.md") &&
              zip.file("diagrams/architecture.excalidraw"),
          );
          new Function(
            (await zip.file("publish.mjs").async("string")).replace(
              /^import .*$/gm,
              "",
            ),
          );
        }
      }
      await click("專注");
      await click("開始番茄鐘");
      await click("離開專注");
      await p.setViewportSize({ width: 390, height: 844 });
      await click("工作室");
      await watch("導航");
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(errors, []);
      console.log(browserType.name(), browser.version(), "studio passed");
    } catch (e) {
      console.log((await p.locator("body").innerText()).slice(0, 550));
      throw e;
    } finally {
      await browser.close();
    }
  }
} finally {
  server.kill();
}
