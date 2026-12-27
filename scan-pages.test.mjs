import { chromium } from "playwright";
import { PDFDocument, rgb } from "pdf-lib";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(10000);
  await p.goto("http://localhost:3111");
  const pdf = await PDFDocument.create();
  for (let i = 1; i <= 2; i++) {
    const page = pdf.addPage([480, 600]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: 480,
      height: 600,
      color: rgb(0.25, 0.25, 0.25),
    });
    page.drawRectangle({
      x: 40,
      y: 50,
      width: 400,
      height: 500,
      color: rgb(1, 1, 1),
    });
    page.drawText("Scan test " + i, { x: 100, y: 440 });
  }
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    });
  const open = () => p.locator('[data-tool="Scan"]').tap();
  await open();
  const scan = p.locator("dialog[data-task=Scan]");
  const tap = (name) => scan.getByRole("button", { name, exact: true }).tap();
  const range = scan.getByLabel("Page ranges");
  await range.fill("9");
  assert.ok(await scan.getByText("Preview changes").isDisabled());
  await tap("All pages");
  const session = await p.context().newCDPSession(p);
  for (const [type, x] of [
    ["touchStart", 290],
    ["touchMove", 180],
    ["touchEnd", 0],
  ])
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y: 185 }] : [],
    });
  await scan
    .locator(".scanPager")
    .getByText(/Page 2/)
    .waitFor();
  await tap("Current page");
  assert.equal(await range.inputValue(), "2");
  await tap("Preview changes");
  await tap("Compare");
  await scan.getByLabel("Compare original and result").fill("30");
  await tap("Result");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [390, 844],
    [1280, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(160);
    const pager = await scan.locator(".scanPager").boundingBox();
    assert.ok(
      pager.y + pager.height <= height,
      "pager outside viewport " + width,
    );
    assert.ok(
      await scan.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await tap("Apply changes");
  await scan.waitFor({ state: "detached" });
  await open();
  await tap("Camera or gallery");
  const camera = p.locator("dialog.capture");
  await camera.waitFor();
  await camera.getByLabel("Close scanner").tap();
  console.log(
    "Mobile Scan selection, swipe, correction, comparison, apply and camera passed.",
  );
} finally {
  await b.close();
}
