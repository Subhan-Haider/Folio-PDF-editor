import { chromium } from "playwright";
import { PDFDocument, degrees } from "pdf-lib";
import { PNG } from "pngjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage({
  viewport: { width: 1440, height: 1500 },
  hasTouch: true,
});
p.setDefaultTimeout(5000);
p.on("pageerror", (e) => {
  console.error(e);
  process.exitCode = 1;
});
p.on("dialog", (d) => d.accept());
const click = (t) => p.getByTitle(t, { exact: true }).click();
const obj = p.locator("article [data-id]").first(),
  paper = p.locator("article .paper");
const upload = async (bytes) => {
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(bytes),
    });
  await p.locator("article canvas[width]").waitFor();
};
async function drag(el, dx, dy) {
  const r = await el.boundingBox(),
    x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y + dy, { steps: 8 });
  await p.mouse.up();
}
async function download() {
  const wait = p.waitForEvent("download");
  await click("Download PDF");
  return readFile(await (await wait).path());
}
function compare(a, b) {
  const x = PNG.sync.read(a),
    y = PNG.sync.read(b);
  assert.equal(x.width, y.width);
  let err = 0,
    total = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    err += Math.abs(x.data[i] - y.data[i]);
    total += 255 - x.data[i];
  }
  function centroid(img) {
    let sx = 0,
      sy = 0,
      weight = 0;
    for (let i = 0; i < img.width * img.height; i++) {
      if (
        i % img.width < 4 ||
        i % img.width >= img.width - 4 ||
        i < img.width * 4 ||
        i >= img.width * (img.height - 4)
      )
        continue;
      const ink = 255 - img.data[i * 4];
      sx += (i % img.width) * ink;
      sy += Math.floor(i / img.width) * ink;
      weight += ink;
    }
    return [sx / weight, sy / weight];
  }
  const [u, v] = centroid(x),
    [r, s] = centroid(y);
  assert.ok(Math.hypot(u - r, v - s) < 1.5);
  console.log("Signature centroid error, pixels", Math.hypot(u - r, v - s));
  assert.ok(total > 10000 && err / total < 0.24);
}
try {
  await p.goto("http://localhost:3111");
  const d = await PDFDocument.create();
  const pg = d.addPage([510, 710]);
  pg.setCropBox(20, 25, 440, 620);
  pg.setRotation(degrees(90));
  d.addPage([500, 500]);
  await upload(await d.save());
  await click("Signature");
  await p.locator("dialog").getByText("Type", { exact: true }).click();
  await p.locator("textarea").fill("J. Smith");
  await p.getByText("Insert signature", { exact: true }).click();
  await obj.waitFor();
  const before = await obj.boundingBox();
  await drag(obj, 50, 40);
  assert.ok(Math.abs((await obj.boundingBox()).x - before.x - 50) < 1);
  await drag(p.locator(".br"), 35, 20);
  assert.ok((await obj.boundingBox()).width > before.width + 20);
  await drag(p.locator(".rotate"), 42, 12);
  assert.ok((await obj.boundingBox()).height > before.height + 20);
  await click("Zoom in");
  await p.keyboard.press("Escape");
  for (let i = 0; i < Number(process.env.COUNT || 4); i++) {
    await p.waitForTimeout(300);
    const preview = await paper.screenshot();
    const bytes = await download();
    const other = await b.newPage({ viewport: { width: 1440, height: 1500 } });
    await other.goto("http://localhost:3111");
    await other.locator("input[type=file]").first().setInputFiles({
      name: "out.pdf",
      mimeType: "application/pdf",
      buffer: bytes,
    });
    await other.locator("article canvas[width]").waitFor();
    await other.getByTitle("Zoom in", { exact: true }).click();
    await other.waitForTimeout(450);
    compare(preview, await other.locator("article .paper").screenshot());
    await other.close();
    await click("Rotate right");
  }
  await obj.click();
  await click("Duplicate object");
  await p.keyboard.press("Control+a");
  await p.getByText("Group", { exact: true }).click();
  await p.getByLabel("Move to page").selectOption({ value: "1" });
  await p.waitForTimeout(200);
  assert.equal(await p.locator("article [data-id]").count(), 2);
  await p.locator("article [data-id]").last().click();
  await click("Delete object");
  assert.equal(await p.locator("article [data-id]").count(), 0);
  await click("Undo");
  await click("Text");
  await p.locator("article .overlay").click({ position: { x: 120, y: 100 } });
  await p.locator("textarea").fill("Hello");
  await p.getByText("Insert text", { exact: true }).click();
  await p.locator('article img[alt="Text"]').dblclick();
  await p.locator("textarea").fill("Edited");
  await p.getByText("Save changes").click();
  await p.getByLabel("Insert object").selectOption("Form field");
  const pdf = await PDFDocument.load(await download());
  assert.equal(pdf.getForm().getFields().length, 1);
  await p.getByLabel("Autosave on this device").check();
  await p.waitForTimeout(700);
  await p.reload();
  await p.getByText("Restore test.pdf").click();
  await obj.waitFor();
  assert.equal(await p.locator("article [data-id]").count(), 4);
  const field = p.locator('article img[alt="Form field"]');
  await field.click();
  const x0 = (await field.boundingBox()).x;
  await p.keyboard.press("ArrowRight");
  assert.ok((await field.boundingBox()).x > x0);
  await click("Lock");
  await p.keyboard.press("Delete");
  assert.equal(await field.count(), 1);
  await click("Unlock");
  await p.getByTitle("Hide layer", { exact: true }).first().click();
  assert.equal(await field.count(), 0);
  await click("Show layer");
  await field.click();
  await p.keyboard.press("Control+x");
  assert.equal(await field.count(), 0);
  await p.keyboard.press("Control+v");
  assert.equal(await field.count(), 1);
  await click("Send backward");
  await click("Bring forward");
  await p.keyboard.press("Control+z");
  await p.keyboard.press("Control+y");
  console.log("Object tests passed");
} finally {
  await b.close();
}
