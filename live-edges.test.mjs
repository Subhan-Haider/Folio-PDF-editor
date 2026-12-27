import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({
    viewport: { width: 1150, height: 850 },
  });
  page.setDefaultTimeout(6000);
  await page.goto("http://localhost:3111");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 480;
      const ctx = c.getContext("2d");
      const stream = c.captureStream(20);
      const timer = setInterval(() => {
        if (!stream.active) {
          clearInterval(timer);
          return;
        }
        ctx.fillStyle = "#283748";
        ctx.fillRect(0, 0, 640, 480);
        if (window.blank) return;
        const shift = window.moving
          ? Math.sin(performance.now() / 200) * 85
          : 0;
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(105 + shift, 82, 430, 275);
        ctx.fillStyle = "#5543cf";
        ctx.fillRect(135 + shift, 120, 48, 48);
        ctx.fillStyle = "#192133";
        ctx.font = "bold 29px Arial";
        ctx.fillText("Folio Studio", 201 + shift, 155);
        ctx.font = "19px Arial";
        ctx.fillText("Visitor pass", 136 + shift, 221);
        ctx.fillStyle = "#d1d5e0";
        ctx.fillRect(136 + shift, 246, 185, 9);
        ctx.fillRect(136 + shift, 269, 280, 9);
      }, 45);
      stream
        .getVideoTracks()[0]
        .addEventListener("ended", () => clearInterval(timer));
      return stream;
    };
  });
  await page.getByTitle("Camera", { exact: true }).first().click();
  const dialog = page.locator("dialog.capture");
  const click = (name) =>
    dialog.getByRole("button", { name, exact: true }).click();
  await click("Start camera");
  const poly = dialog.locator(".liveEdges polygon");
  await poly.waitFor();
  await click("Take picture");
  const corner = dialog.locator(".corner").first();
  await corner.waitFor();
  assert.ok(
    Math.abs(parseFloat(await corner.evaluate((el) => el.style.left)) - 16.4) <
      2,
  );
  await page.setViewportSize({ width: 390, height: 840 });
  await page.evaluate(() => (window.blank = true));
  await click("Start camera");
  await dialog.getByLabel("Auto capture when steady").check();
  await page.waitForTimeout(1600);
  assert.equal(await poly.count(), 0);
  await page.evaluate(() => {
    window.blank = false;
    window.moving = true;
  });
  await poly.waitFor();
  await page.waitForTimeout(1800);
  assert.ok(await poly.isVisible());
  await page.evaluate(() => (window.moving = false));
  await dialog.getByText("Photo 2").waitFor();
  assert.equal(await poly.count(), 0);
  console.log(
    "Live outline, manual shutter, motion guard and steady capture passed",
  );
} finally {
  await browser.close();
}
