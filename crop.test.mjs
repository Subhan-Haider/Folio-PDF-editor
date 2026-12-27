import { chromium } from "playwright";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.goto("http://localhost:3111");
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]).drawText("Keep");
  doc.addPage([500, 800]).drawText("Crop me", { x: 100, y: 150 });
  await page
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "crop.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await doc.save()),
    });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Next page");
  await click("Crop");
  const range = page.getByLabel("Page ranges");
  assert.equal(await range.inputValue(), "2");
  await click("All pages");
  assert.equal(await range.inputValue(), "1-2");
  await click("Current page");
  await click("Reset margins");
  await page.getByLabel("Left %").fill("20");
  await click("Preview changes");
  await click("Apply changes");
  await page.locator(".bench").waitFor({ state: "detached" });
  async function widths() {
    const dl = page.waitForEvent("download");
    await page.getByTitle("Download PDF").click();
    const out = await PDFDocument.load(await readFile(await (await dl).path()));
    return out.getPages().map((p) => p.getWidth());
  }
  assert.deepEqual(await widths(), [400, 400]);
  await click("Undo");
  assert.deepEqual(await widths(), [400, 500]);
  console.log("Direct crop, page selection, export and undo passed");
} finally {
  await browser.close();
}
