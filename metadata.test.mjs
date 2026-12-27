import { chromium } from "playwright";
import { PDFDocument, PDFName } from "pdf-lib";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  await p.goto("http://localhost:3111");
  const doc = await PDFDocument.create();
  doc.addPage([400, 600]);
  doc.setAuthor("Original Author");
  const original = Buffer.from(await doc.save());
  await p.locator("main>input[type=file]").first().setInputFiles({
    name: "Annual Review.pdf",
    mimeType: "application/pdf",
    buffer: original,
  });
  async function download(button = p.getByTitle("Download PDF")) {
    const pending = p.waitForEvent("download");
    await button.click();
    return readFile(await (await pending).path());
  }
  const read = (b) => PDFDocument.load(b, { updateMetadata: false });
  const result = await read(await download());
  assert.equal(result.getAuthor(), "Original Author");
  assert.equal(result.getTitle(), "Annual Review");
  assert.equal(result.getCreator(), "Folio PDF Editor");
  assert.ok(result.getModificationDate());
  await p.locator(".pdfMeta summary").click();
  const fields = p.locator(".pdfMeta");
  await fields.getByLabel("Add metadata on export").uncheck();
  assert.deepEqual(await download(), original);
  await fields.getByLabel("Add metadata on export").check();
  await fields.getByLabel("Title", { exact: true }).fill("Résumé");
  await fields.getByLabel("Keywords").fill("one, two");
  const url = fields.getByLabel("Website URL");
  await url.fill("javascript:alert(0)");
  await fields.getByRole("alert").waitFor();
  await url.fill("example.com/folio");
  await p.getByTitle("Rotate right").click();
  const exported = await download();
  const edited = await read(exported);
  const website = (pdf) =>
    pdf.context
      .lookup(pdf.context.trailerInfo.Info)
      ?.get(PDFName.of("Website"))
      ?.decodeText();
  assert.equal(website(edited), "https://example.com/folio");
  assert.equal(edited.getTitle(), "Résumé");
  assert.equal(edited.getKeywords(), "one, two");
  assert.equal(edited.getPage(0).getRotation().angle, 90);
  await p.getByRole("button", { name: "Export", exact: true }).click();
  await p
    .getByLabel("Operation", { exact: true })
    .selectOption("Remove metadata");
  await p.getByText("Prepare PDF").click();
  const clean = await read(
    await download(p.locator(".bench").getByText("Download PDF")),
  );
  assert.equal(clean.getTitle(), undefined);
  assert.equal(clean.getAuthor(), undefined);
  assert.equal(website(clean), undefined);
  await p.getByLabel("Close tool").click();
  p.once("dialog", (d) => d.accept());
  await p
    .locator("main>input[type=file]")
    .first()
    .setInputFiles({
      name: "reopen.pdf",
      mimeType: "application/pdf",
      buffer: exported,
    });
  await p.getByText("reopen.pdf", { exact: true }).waitFor();
  assert.equal(await url.inputValue(), "https://example.com/folio");
  await url.fill("");
  assert.equal(website(await read(await download())), undefined);
  console.log("Metadata and website checks passed");
} finally {
  await browser.close();
}
