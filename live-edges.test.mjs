import { chromium } from "playwright";
import { PDFDocument, PDFRawStream } from "pdf-lib";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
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
      if (window.useStill) {
        stream.getVideoTracks()[0].getSettings = () => ({
          deviceId: "simulated-camera",
        });
        window.ImageCapture = class {
          async takePhoto() {
            const still = document.createElement("canvas");
            still.width = 1280;
            still.height = 960;
            still.getContext("2d").drawImage(c, 0, 0, 1280, 960);
            return new Promise((resolve) => still.toBlob(resolve));
          }
        };
      }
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
  const selected = () =>
    dialog.locator(".scanLooks [aria-pressed=true]").innerText();
  const pixel = () =>
    dialog
      .getByLabel("Corrected preview")
      .evaluate((c) =>
        Array.from(c.getContext("2d").getImageData(50, 60, 1, 1).data),
      );
  assert.equal(await selected(), "Auto");
  await click("Original");
  const color = await pixel();
  assert.notEqual(color[0], color[2]);
  await click("Grayscale");
  await page.waitForFunction(() => {
    const d = document
      .querySelector('[aria-label="Corrected preview"]')
      .getContext("2d")
      .getImageData(50, 60, 1, 1).data;
    return d[0] === d[2];
  });
  assert.ok(
    Math.abs(parseFloat(await corner.evaluate((el) => el.style.left)) - 16.4) <
      2,
  );
  await page.setViewportSize({ width: 390, height: 840 });
  await page.evaluate(() => {
    window.blank = true;
    window.useStill = true;
  });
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
  await page.waitForFunction(
    () => document.querySelector(".capPhoto canvas")?.width === 1280,
  );
  assert.equal(await selected(), "Auto");
  await click("Photo 1");
  assert.equal(await selected(), "Grayscale");
  await click("Apply filter to all");
  await click("Photo 2");
  assert.equal(await selected(), "Grayscale");
  assert.equal(await poly.count(), 0);
  await page.setViewportSize({ width: 1150, height: 850 });
  await click("Add scans");
  await dialog.waitFor({ state: "detached" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTitle("Download PDF", { exact: true }).click(),
  ]);
  const doc = await PDFDocument.load(await readFile(await download.path()));
  assert.equal(doc.getPageCount(), 2);
  const photos = doc.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter(
      (o) =>
        o instanceof PDFRawStream &&
        o.contents[0] === 255 &&
        o.contents[1] === 216,
    );
  assert.ok(photos.length);
  for (const photo of photos) {
    const rgb = await sharp(photo.contents).removeAlpha().raw().toBuffer();
    for (let i = 0; i < rgb.length; i += 3) assert.equal(rgb[i], rgb[i + 2]);
  }
  console.log(
    "Live outline, manual shutter, motion guard and steady capture passed",
  );
} finally {
  await browser.close();
}
