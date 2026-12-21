import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => {
    console.log(e);
    process.exitCode = 1;
  });
  await page.goto("http://localhost:3111");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const mode = (v) =>
    page.getByLabel("Operation", { exact: true }).selectOption(v);
  await click("New blank PDF");
  await click("Convert");
  const files = [];
  for (const kind of ["webp", "bmp", "tiff", "svg"]) {
    await mode(kind);
    await click("Convert files");
    if (kind !== "tiff")
      await page.waitForFunction(
        () =>
          document.querySelector('img[alt="Converted page"]')?.naturalWidth > 0,
      );
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      click("Download " + kind.toUpperCase()),
    ]);
    if (kind !== "svg")
      files.push({
        name: "photo." + kind,
        mimeType: "image/" + kind,
        buffer: await readFile(await d.path()),
      });
  }
  await click("Close tool");
  await page.locator("main>input[type=file]").first().setInputFiles(files);
  await page.locator(".thumbs .tile").nth(2).waitFor();
  await click("Filters");
  const range = page.getByLabel("Page ranges");
  for (const filter of ["Enhanced", "Whiten", "Reduce shadows", "Denoise"]) {
    await range.fill("1");
    await mode(filter);
    await page.getByLabel(/Saturation/).fill("1.5");
    await page.getByLabel(/Sharpness/).fill("0.5");
    await click("Preview changes");
    await page.getByRole("button", { name: "Apply changes" }).waitFor();
    await page.getByLabel("Compare original and result").waitFor();
    await range.fill("999");
    await page
      .getByLabel("Compare original and result")
      .waitFor({ state: "detached" });
    assert.ok(await page.locator(".notice").isVisible());
  }
  console.log("Workbench image and filter UI passed");
} finally {
  await browser.close();
}
