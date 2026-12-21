import { chromium } from "playwright";
import { PDFDocument, degrees } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" }),
  p = await b.newPage({ viewport: { width: 1450, height: 1050 } });
p.on("pageerror", (e) => {
  console.log(e);
  process.exitCode = 1;
});
p.on("dialog", (d) => d.accept());
p.setDefaultTimeout(9000);
async function doc(name, sizes) {
  const d = await PDFDocument.create();
  for (const [w, h, a] of sizes) {
    const pg = d.addPage([w, h]);
    pg.drawText(name + " " + w, { x: 30, y: 120 });
    pg.setRotation(degrees(a));
  }
  return {
    name: name + ".pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await d.save()),
  };
}
const btn = (t) => p.getByRole("button", { name: t, exact: true });
const click = (t) => btn(t).click();
const download = async (t) => {
  const dl = p.waitForEvent("download", { timeout: 15000 });
  await (t === "Download PDF" && !(await p.locator("dialog").count())
    ? p.getByTitle("Download PDF").click()
    : click(t));
  return readFile(await (await dl).path());
};
const close = () => click("Close tool");
const mode = (t) => p.getByLabel("Operation", { exact: true }).selectOption(t);
const load = p.locator("main>input[type=file]").first();
try {
  await p.goto("http://localhost:3111");
  await load.setInputFiles(
    await doc("main", [
      [400, 500, 0],
      [520, 640, 90],
    ]),
  );
  await p.getByTitle("Highlight", { exact: true }).click();
  await p.locator("article .overlay").click({ position: { x: 120, y: 150 } });
  await click("Merge");
  await p.locator(".bench input[type=file]").setInputFiles([
    await doc("extra", [
      [600, 700, 90],
      [610, 720, 0],
    ]),
    await doc("end", [[350, 500, 0]]),
  ]);
  await p.locator(".bench .sample").nth(1).click();
  await p.getByLabel("Insert position").selectOption({ value: "1" });
  await click("Merge selected pages");
  await p.locator(".bench").waitFor({ state: "detached" });
  const out = await PDFDocument.load(await download("Download PDF"));
  assert.deepEqual(
    out.getPages().map((pg) => pg.getWidth()),
    [400, 600, 350, 520],
  );
  assert.equal(out.getPage(1).getRotation().angle, 90);
  await click("Split");
  await mode("Ranges");
  await p.getByLabel("Page ranges").fill("1-2;3,4");
  const zip = unzipSync(await download("Download ZIP"));
  assert.equal(Object.keys(zip).length, 2);
  for (const bytes of Object.values(zip))
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 2);
  await mode("After selected pages");
  await click("After 1");
  assert.equal(await p.locator(".groupRow").count(), 2);
  await close();
  await click("Organize");
  const tiles = p.locator(".bench .sample");
  await tiles.nth(0).click();
  await tiles.nth(1).click();
  const from = await p.locator(".bench .grip").first().boundingBox(),
    to = await tiles.last().boundingBox();
  await p.mouse.move(from.x + 10, from.y + 10);
  await p.mouse.down();
  await p.mouse.move(to.x + 15, to.y + 35, { steps: 18 });
  await p.mouse.up();
  await close();
  assert.deepEqual(
    (await PDFDocument.load(await download("Download PDF")))
      .getPages()
      .map((pg) => pg.getWidth()),
    [350, 520, 400, 600],
  );
  await click("Undo");
  await click("Organize");
  await click("Reverse");
  await p.locator(".bench .sample").first().click();
  await click("Rotate selection right");
  await mode("Crop");
  await click("Preview changes");
  await click("Apply changes");
  await p.locator(".bench").waitFor({ state: "detached" });
  const cropped = await PDFDocument.load(await download("Download PDF"));
  assert.equal(cropped.getPage(0).getWidth(), 468);
  await click("Compress");
  await click("Compress PDF");
  assert.equal(
    (await PDFDocument.load(await download("Download PDF"))).getPageCount(),
    4,
  );
  await close();
  await click("Convert");
  await mode("txt");
  await click("Convert files");
  assert.match((await download("Download TXT")).toString(), /main/);
  await close();
  await click("Protect");
  await p.getByLabel("New password").fill("demo123");
  await click("Prepare PDF");
  const secured = await download("Download PDF");
  assert.ok(
    (await PDFDocument.load(secured, { ignoreEncryption: true })).isEncrypted,
  );
  await close();
  await load.setInputFiles({
    name: "locked.pdf",
    mimeType: "application/pdf",
    buffer: secured,
  });
  await p.locator("dialog input[type=password]").fill("demo123");
  await click("Unlock");
  await p.getByText("locked.pdf", { exact: true }).waitFor();
  await click("Organize");
  await click("Insert blank");
  await p.locator(".bench .sample").nth(4).waitFor();
  await close();
  await click("Undo");
  assert.equal(
    (await PDFDocument.load(await download("Download PDF"))).getPageCount(),
    4,
  );
  await click("Organize");
  await click("Select all");
  await mode("Page numbers");
  await click("Preview changes");
  await click("Apply changes");
  await p.locator("article img[alt=Text]").first().waitFor();
  await click("Filters");
  await p.getByLabel("Page ranges").fill("1");
  await click("Preview changes");
  await click("Apply changes");
  await p.locator(".bench").waitFor({ state: "detached" });
  assert.equal(await p.locator("article img[alt=Text]").count(), 1);
  await click("Export");
  await mode("Flatten annotations");
  await click("Prepare PDF");
  assert.equal(
    (await PDFDocument.load(await download("Download PDF"))).getPageCount(),
    4,
  );
  await close();
  console.log("Workspace tests passed");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 750));
  throw e;
} finally {
  await b.close();
}
