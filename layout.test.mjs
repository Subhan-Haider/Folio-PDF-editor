import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage();
  const failures = [];
  p.on("pageerror", (e) => failures.push(String(e)));
  p.setDefaultTimeout(5000);
  const d = await PDFDocument.create();
  d.addPage().drawText("First page content", { x: 50, y: 650 });
  d.addPage().drawText("Second page content", { x: 50, y: 650 });
  const pdf = {
    name: "Reading.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await d.save()),
  };
  const checkWidth = async () =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  const key = async (key) => p.keyboard.press(key);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: width > 800 ? 900 : 740 });
    await p.goto(process.env.FOLIO_URL || "http://localhost:3111");
    await p.locator("main>input[type=file]").first().setInputFiles(pdf);
    const article = p.locator("article");
    await article
      .getByText("First page content", { exact: true })
      .waitFor({ state: "attached" });
    assert.match(await article.ariaSnapshot(), /First page content/);
    await checkWidth();
    await key("ArrowRight");
    await article
      .getByText("Second page content", { exact: true })
      .waitFor({ state: "attached" });
    await key("Control+f");
    const dialog = p.getByRole("dialog", { name: "Document navigator" });
    await dialog.waitFor();
    await key("Tab");
    assert.equal(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
      true,
    );
    await key("Escape");
    await dialog.waitFor({ state: "detached" });
    for (const [trigger, label] of [
      ["Signature", "Signature"],
      ["Camera", "Scan pages"],
    ]) {
      const control = p.getByTitle(trigger, { exact: true });
      await control.focus();
      await key("Enter");
      const modal = p.getByRole("dialog", { name: label, exact: true });
      await modal.waitFor();
      assert.ok(
        await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await key("Escape");
      await modal.waitFor({ state: "detached" });
    }
    await checkWidth();
    console.log("Layout and keyboard passed at", width);
  }
  assert.deepEqual(failures, []);
} finally {
  await b.close();
}
