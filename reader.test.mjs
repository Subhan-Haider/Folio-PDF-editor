import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  p.on("requestfailed", (r) => console.log(r.url().slice(0, 90)));
  await p.goto("http://localhost:3111");
  const url = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 600;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, 1200, 600);
    g.fillStyle = "black";
    g.font = "64px Arial";
    g.fillText("Summer Library Report", 130, 170);
    g.fillText("The weather is sunny today.", 130, 310);
    return c.toDataURL();
  });
  const pdf = await PDFDocument.create(),
    img = await pdf.embedPng(url);
  pdf.addPage([600, 300]).drawImage(img, { width: 600, height: 300 });
  pdf.addPage([500, 650]).drawText("Example second page");
  const input = p.locator("main>input[type=file]").first();
  await input.setInputFiles({
    name: "image.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).last().click();
  await click("OCR");
  await click("Recognize text");
  await p
    .locator(".reader .hit")
    .waitFor()
    .catch(async (e) => {
      console.log(await p.locator(".reader").innerText());
      throw e;
    });
  assert.match(await p.locator(".hit").innerText(), /Summer Library Report/i);
  await click("Close navigator");
  await p.getByLabel("View mode").selectOption("Continuous");
  assert.equal(await p.locator("article .paper").count(), 2);
  await p.getByLabel("View mode").selectOption("Facing");
  await p.locator(".spreadPage").last().click();
  await click("Search");
  await p.getByPlaceholder("Find text").fill("summer");
  await p.locator(".hit").click();
  await p.getByTitle("New document tab").click();
  await click("New blank PDF");
  await p.locator(".tablist button").first().click();
  await click("Export");
  await click("Prepare PDF");
  await p.locator(".bench .compare").first().waitFor();
  await click("Close tool");
  await click("Organize");
  await p.getByLabel("Operation", { exact: true }).selectOption("Crop");
  await p.locator(".bench .sample").first().click();
  await click("Preview changes");
  await click("Apply changes");
  await p.locator(".bench").waitFor({ state: "detached" });
  const pending = p.waitForEvent("download");
  await p.getByTitle("Download PDF").click();
  const data = await readFile(await (await pending).path());
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: new Uint8Array(data) }).promise;
  const txt = await (await doc.getPage(1)).getTextContent();
  assert.match(txt.items.map((t) => t.str).join(" "), /Library/);
  assert.equal(
    txt.items
      .map((t) => t.str)
      .join(" ")
      .match(/Library/g)?.length,
    1,
  );
  await doc.destroy();
  await p.getByLabel("View mode").selectOption("Single");
  await click("Sign");
  await p.locator("dialog").getByText("Type", { exact: true }).click();
  await p.locator("textarea").fill("Signature");
  await click("Insert signature");
  p.once("dialog", (d) => d.accept());
  await click("Save signature on device");
  await p.getByText("Use saved signature").waitFor();
  p.once("dialog", (d) => d.accept("2"));
  await click("Copy to other pages");
  await p.getByTitle("Next page").click();
  await p.locator('article img[alt="Signature"]').waitFor();
  await click("Use saved signature");
  assert.equal(await p.locator('article img[alt="Signature"]').count(), 2);
  await p.getByTitle("Forget saved signature").click();
  await p.getByText("Use saved signature").waitFor({ state: "detached" });
  console.log("OCR, text-layer extraction, search and reading modes passed");
} finally {
  await b.close();
}
