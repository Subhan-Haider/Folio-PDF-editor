import { chromium } from "playwright";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    viewport: { width: 1904, height: 922 },
    hasTouch: true,
  });
  p.setDefaultTimeout(6000);
  await p.goto("http://localhost:3111");
  const d = await PDFDocument.create();
  d.addPage([1200, 1200]);
  d.addPage([400, 660]);
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "Square.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await d.save()),
    });
  const bar = p.getByRole("toolbar", { name: "Document tools" });
  const edit = bar.getByRole("button", { name: "Edit", exact: true });
  await edit.click();
  assert.ok(!(await p.locator("#edit-tools").isVisible()));
  await edit.click();
  await p.keyboard.press("ArrowRight");
  assert.ok(
    await p
      .getByTitle("Signature", { exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  await p.keyboard.press("End");
  assert.equal(
    await p.evaluate(() => document.activeElement.innerText),
    "Export",
  );
  await p.keyboard.press("Enter");
  await p.getByRole("dialog", { name: "Export" }).waitFor();
  await p.keyboard.press("Escape");
  assert.equal(
    await p.evaluate(() => document.activeElement.innerText),
    "Export",
  );
  await p.getByTitle("Fit page", { exact: true }).click();
  const page = await p.locator("article .paper").boundingBox(),
    area = await p.locator("article").boundingBox();
  assert.ok(page.height <= area.height && page.width <= area.width);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "Phone.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await d.save()),
    });
  await p.locator("article .paper").waitFor();
  const session = await p.context().newCDPSession(p);
  for (const [type, x] of [
    ["touchStart", 295],
    ["touchMove", 195],
    ["touchMove", 95],
    ["touchEnd", 0],
  ])
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y: 300 }] : [],
    });
  await p.waitForFunction(
    () => document.querySelector("footer input").value === "2",
  );
  console.log("Task toolbar, focus return, fit page and phone swipe passed");
} finally {
  await browser.close();
}
