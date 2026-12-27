import { PDFDocument, PDFName, PDFString, PDFBool } from "pdf-lib";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Single physical placeholder page, with the actual form in XDP packets.
async function fixture() {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Adobe Reader required");
  const packets = [
    ["preamble", '<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/">'],
    [
      "template",
      `<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/">
      <subform name="Survey" layout="tb">
        <pageSet><pageArea><medium short="8.5in" long="11in"/>
          <contentArea x="1in" y="1in" w="6.5in" h="9in"/>
        </pageArea></pageSet>
        <field name="Title" w="4in" h="0.5in">
          <ui><textEdit/></ui><value><text/></value>
        </field>
        <field name="Notes" w="4in" h="0.8in">
          <ui><textEdit multiLine="1"/></ui><value><text/></value>
        </field>
      </subform></template>`,
    ],
    [
      "datasets",
      `<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/">
      <xfa:data><Survey><Title>Report</Title><Notes>Draft</Notes></Survey></xfa:data></xfa:datasets>`,
    ],
    ["postamble", "</xdp:xdp>"],
  ];
  const XFA = packets.flatMap(([name, xml]) => [
    PDFString.of(name),
    pdf.context.register(pdf.context.flateStream(xml)),
  ]);
  pdf.catalog.set(PDFName.of("NeedsRendering"), PDFBool.True);
  pdf.catalog.set(
    PDFName.of("AcroForm"),
    pdf.context.register(pdf.context.obj({ Fields: [], XFA })),
  );
  return Buffer.from(await pdf.save());
}

const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 760 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(5500);
  const url = "http://localhost:3111";
  const uploads = [];
  await page.route("**/*", (route) => {
    const request = route.request();
    if (request.method() !== "GET" || new URL(request.url()).origin !== url) {
      uploads.push(request.url());
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(url);
  const open = (buffer) =>
    page
      .locator('input[type=file][accept*=".pdf"]')
      .first()
      .setInputFiles({
        name: "survey.pdf",
        mimeType: "application/pdf",
        buffer,
      });
  const dialog = page.getByRole("dialog", { name: "Dynamic PDF form" });
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const download = async (name) => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button(name).tap(),
    ]);
    const bytes = await readFile(await file.path());
    await file.delete();
    return bytes;
  };
  const original = await fixture();
  await open(original);
  const title = dialog.locator("input").first();
  const notes = dialog.locator("textarea").first();
  await title.waitFor();
  assert.equal(await title.inputValue(), "Report");
  assert.ok(await button("Save draft").isDisabled());
  await title.fill("Updated");
  await notes.fill("Testing 123");
  await button("Zoom in").tap();
  assert.equal(await notes.inputValue(), "Testing 123");
  assert.ok((await download("Original")).equals(original));
  const saved = await download("Save draft");
  await button("Close form").tap();
  await open(saved);
  await title.waitFor();
  assert.equal(await title.inputValue(), "Updated");
  assert.equal(await notes.inputValue(), "Testing 123");
  await button("Close form").tap();
  assert.deepEqual(uploads, []);
  console.log(
    "XFA rendering, editing, original bytes and local draft round trip passed.",
  );
} finally {
  await browser.close();
}
