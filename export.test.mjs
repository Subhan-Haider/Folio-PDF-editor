import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  await p.goto("http://localhost:3111");
  const d = await PDFDocument.create();
  const img = await d.embedPng(await readFile("public/folio-180.png"));
  for (let i = 0; i < 2; i++) {
    const page = d.addPage([330, 400]);
    page.drawText("Report", { x: 40, y: 350 });
    page.drawImage(img, { x: 40, y: 60 });
  }
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "report.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await d.save()),
    });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Export");
  const dialog = p.locator("dialog[open]");
  for (const width of [375, 1280]) {
    await p.setViewportSize({ width, height: 850 });
    assert.ok(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  const pages = p.getByLabel("Page ranges");
  await pages.fill("1");
  for (const [format, signature] of Object.entries({
    png: "89504e47",
    jpg: "ffd8",
    docx: "504b",
    xlsx: "504b",
    pptx: "504b",
    webp: "52494646",
    bmp: "424d",
    tiff: "",
    svg: "",
    html: "",
    txt: "",
    images: "504b",
    PDF: "25504446",
  })) {
    await dialog.locator('[data-format="' + format + '"]').click();
    const ext = format === "images" ? "zip" : format.toLowerCase();
    await click("Prepare " + (format === "jpg" ? "JPEG" : ext.toUpperCase()));
    await dialog
      .getByRole("button", { name: "Download " + ext.toUpperCase() })
      .waitFor();
    assert.equal(await dialog.locator(".exportActions .primary").count(), 1);
    if (format === "png") {
      await dialog.getByAltText("Converted page").waitFor();
      for (const width of [375, 900, 1280]) {
        await p.setViewportSize({ width, height: 850 });
        assert.ok(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
      }
    }
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      click("Download " + ext.toUpperCase()),
    ]);
    assert.equal(download.suggestedFilename(), "report." + ext);
    const bytes = await readFile(await download.path());
    assert.ok(bytes.length && bytes.toString("hex").startsWith(signature));
    if (["docx", "pptx", "xlsx", "zip"].includes(ext))
      assert.ok(Object.keys(unzipSync(bytes)).length);
    console.log(ext, bytes.length);
  }
  await click("PNG");
  await pages.fill("1-2");
  await click("Prepare PNG");
  const [zip] = await Promise.all([
    p.waitForEvent("download"),
    click("Download ZIP"),
  ]);
  assert.equal(
    Object.keys(unzipSync(await readFile(await zip.path()))).length,
    2,
  );
} finally {
  await browser.close();
}
