import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.goto("http://localhost:3111");
  const d = await PDFDocument.create();
  for (let i = 1; i <= 120; i++)
    d.addPage([500, 700]).drawText("Report page " + i, { x: 40, y: 400 });
  await d.attach(new TextEncoder().encode("Meeting notes"), "notes.txt");
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "long.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await d.save()),
    });
  await p.getByLabel("View mode").selectOption("Continuous");
  await p.locator(".spreadPage").last().scrollIntoViewIfNeeded();
  await p.waitForTimeout(700);
  const stats = await p
    .locator("article canvas")
    .evaluateAll((items) => items.map((c) => c.width));
  console.log("Page canvases allocated:", stats.filter(Boolean).length);
  assert.equal(stats.length, 120);
  assert.ok(
    stats[119] > 0 && stats[0] === 0 && stats.filter(Boolean).length < 8,
  );
  await p.keyboard.press("Control+f");
  await p.getByPlaceholder("Find text").fill("page 119");
  await p.locator(".hit").first().click();
  await p.getByText("Search", { exact: true }).click();
  await p.getByText("Attachments", { exact: true }).click();
  await p.getByText("notes.txt").waitFor();
  await p.getByText("Bookmarks", { exact: true }).click();
  p.once("dialog", (d) => d.accept("Review"));
  await p.getByText("Edit session bookmark for page 119").click();
  await p.locator(".hit").getByText("Review").waitFor();
  console.log("Long document, navigation, attachments and bookmarks passed");
} finally {
  await b.close();
}
