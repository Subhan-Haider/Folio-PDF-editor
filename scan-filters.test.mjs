import { chromium } from "playwright";
import assert from "node:assert/strict";
import { PDFDocument, PDFRawStream, PDFName } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import sharp from "sharp";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto("http://localhost:3111");
  await page.getByTitle("Camera", { exact: true }).first().click();
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 500;
    const ctx = c.getContext("2d");
    const fill = ctx.createLinearGradient(0, 0, 800, 0);
    fill.addColorStop(0, "#ada99c");
    fill.addColorStop(1, "#fff9e5");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 800, 500);
    ctx.fillStyle = "#33323a";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("Folio   /   Library card", 58, 75);
    ctx.fillStyle = "#615a52";
    for (let i = 0; i < 110; i++)
      ctx.fillRect(60 + i * 6, 115, i % 3 === 0 ? 4 : 2, 83);
    ctx.font = "22px sans-serif";
    ctx.fillText("Sample document   •   Scan quality test", 60, 256);
    ctx.fillStyle = "rgba(20,20,20,.21)";
    ctx.fillRect(50, 300, 700, 4);
    ctx.font = "17px sans-serif";
    ctx.fillText("Fine print under uneven lighting", 60, 355);
    ctx.fillStyle = "#4136b9";
    ctx.fillRect(58, 410, 110, 15);
    return c.toDataURL().split(",")[1];
  });
  const dialog = page.locator("dialog.capture");
  await dialog.locator("input[type=file]").setInputFiles({
    name: "card.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  const click = (name) =>
    dialog.getByRole("button", { name, exact: true }).click();
  await click("Full image");
  const preview = dialog.getByLabel("Corrected preview");
  const scores = {};
  for (const look of [
    "Original",
    "Auto",
    "Whiten",
    "Black & white",
    "Grayscale",
    "Vivid",
    "Natural",
    "Sharpen",
    "Clear text",
    "No shadow",
    "Enhance",
  ]) {
    await click(look);
    await page.waitForFunction(
      () =>
        document.querySelector('[aria-label="Corrected preview"]').width ===
        800,
    );
    const values = await preview.evaluate((c) => {
      const ctx = c.getContext("2d");
      const gray = (x, y) => ctx.getImageData(x, y, 1, 1).data[1];
      return [
        gray(100, 280) - gray(100, 301),
        gray(690, 280) - gray(690, 301),
        gray(64, 155) - gray(61, 155),
        gray(100, 280),
        gray(690, 280),
      ];
    });
    scores[look] = values;
  }
  console.log(scores);
  const enhanced = await preview.evaluate((c) => c.toDataURL());
  await click("Compare original");
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Corrected preview"]').width === 800,
  );
  const compared = await preview.evaluate((c) => c.toDataURL());
  assert.notEqual(compared, enhanced);
  await click("Compare original");
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Corrected preview"]').width === 800,
  );
  assert.equal(await preview.evaluate((c) => c.toDataURL()), enhanced);
  await dialog.getByLabel("Filter strength").fill("50");
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Corrected preview"]').width === 800,
  );
  await dialog.getByLabel("Filter strength").fill("0");
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Corrected preview"]').width === 800,
  );
  const zero = await preview.evaluate((c) => c.toDataURL());
  assert.equal(compared, zero);
  await click("Original");
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Corrected preview"]').width === 800,
  );
  assert.equal(await preview.evaluate((c) => c.toDataURL()), zero);
  await dialog.locator("input[type=file]").setInputFiles({
    name: "second.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await dialog.getByText("Photo 2").waitFor();
  await click("Full image");
  await click("Enhance");
  await click("Add scans");
  await dialog.waitFor({ state: "detached" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTitle("Download PDF", { exact: true }).click(),
  ]);
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  const image = pdf.context
    .enumerateIndirectObjects()
    .map(([, obj]) => obj)
    .find(
      (obj) =>
        obj instanceof PDFRawStream &&
        obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"),
    );
  const original = await sharp(Buffer.from(data, "base64"))
    .removeAlpha()
    .raw()
    .toBuffer();
  assert.ok(inflateSync(image.contents).equals(original));
  const jpeg = pdf.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .find(
      (o) =>
        o instanceof PDFRawStream &&
        o.contents[0] === 255 &&
        o.contents[1] === 216,
    );
  const pixels = await sharp(jpeg.contents).greyscale().raw().toBuffer();
  for (let i = 0; i < 110; i++) {
    const bar = 155 * 800 + 60 + i * 6;
    assert.ok(pixels[bar + 5] - pixels[bar + 1] > 80);
  }
  assert.ok(pixels[280 * 800 + 100] - pixels[301 * 800 + 100] > 50);
  for (const look of [
    "Auto",
    "Whiten",
    "Black & white",
    "Enhance",
    "Clear text",
  ]) {
    for (const i of [0, 1])
      assert.ok(scores[look][i] > scores.Original[i], look);
    assert.ok(scores[look][2] > 90, look);
  }
  assert.ok(
    scores.Whiten[4] - scores.Whiten[3] <
      scores.Original[4] - scores.Original[3],
  );
  assert.ok(Math.abs(scores["No shadow"][4] - scores["No shadow"][3]) < 15);
} finally {
  await browser.close();
}
