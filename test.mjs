import { chromium } from "playwright";
import { PDFDocument, degrees } from "pdf-lib";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge" }),
  p = await b.newPage();
p.on("pageerror", console.error);
p.setDefaultTimeout(12000);
try {
  await p.goto("http://localhost:3111");
  const click = (t) => p.getByTitle(t, { exact: true }).click();
  await p.getByText("Drop a PDF here").waitFor();
  assert.equal(await p.locator("canvas").count(), 0);
  await p.getByText("New blank PDF").click();
  await p.waitForSelector("article canvas[width]");
  await p.waitForTimeout(600);
  await p.screenshot({ path: "screen.png" });
  assert.equal(await p.locator(".thumbs .tile").count(), 1);
  const d = await PDFDocument.create();
  d.addPage([400, 500]).setRotation(degrees(90));
  d.addPage([600, 900]);
  const upload = (buffer) =>
    p
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "test.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(buffer),
      });
  await upload(await d.save());
  await p.getByText("test.pdf").waitFor();
  await click("Rotate right");
  await click("Duplicate");
  await click("Undo");
  await click("Redo");
  await click("Highlight");
  await p.locator("article .overlay").click();
  const dl = p.waitForEvent("download");
  await click("Download PDF");
  const out = await PDFDocument.load(await readFile(await (await dl).path()));
  assert.equal(out.getPageCount(), 3);
  assert.equal(out.getPage(1).getRotation().angle, 180);
  await p.setViewportSize({ width: 390, height: 800 });
  p.on("dialog", (d) => d.accept());
  await upload("bad");
  await p
    .locator(".toast")
    .filter({ hasText: /invalid/i })
    .waitFor();
  console.log("Passed");
} finally {
  await b.close();
}

