import { chromium } from "playwright";
import { PNG } from "pngjs";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: "msedge",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const p = await browser.newPage({ viewport: { width: 1200, height: 930 } });
p.setDefaultTimeout(7000);
p.on("pageerror", (e) => {
  console.error(e);
  process.exitCode = 1;
});
try {
  await p.goto("http://localhost:3111");
  await p.getByText("New blank PDF").click();
  await p.locator("article canvas").waitFor();
  await p.getByTitle("Camera", { exact: true }).first().click();
  const widget = p.locator("dialog.capture");
  const click = (name) =>
    widget.getByRole("button", { name, exact: true }).click();
  await widget.getByRole("button", { name: "Capture", exact: true }).waitFor();
  await p.waitForFunction(
    () => document.querySelector(".capture video")?.videoWidth > 0,
  );
  await click("Capture");
  await widget.locator(".corner").first().waitFor();
  assert.equal(
    await widget
      .locator("video")
      .evaluate((v) => v.srcObject.getTracks()[0].readyState),
    "ended",
  );
  const image = new PNG({ width: 400, height: 300 });
  for (let y = 0; y < 300; y++)
    for (let x = 0; x < 400; x++) {
      const i = (400 * y + x) * 4;
      const light =
        y > 30 && y < 280 && x > 40 + y * 0.12 && x < 365 - y * 0.03;
      image.data.fill(light ? 250 : 5, i, i + 3);
      image.data[i + 3] = 255;
    }
  await widget.locator("input[type=file]").setInputFiles([
    {
      name: "page.png",
      mimeType: "image/png",
      buffer: PNG.sync.write(image),
    },
  ]);
  await widget.getByText("Photo 2").waitFor();
  const corner = widget.locator(".corner").first();
  const r = await corner.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  const lens = widget.locator(".cropLens");
  await lens.waitFor();
  assert.ok((await lens.boundingBox()).x > r.x + r.width);
  const pixels = () => lens.locator("canvas").evaluate((c) => c.toDataURL());
  const initial = await pixels();
  await p.mouse.move(r.x + 45, r.y + 30, { steps: 6 });
  assert.notEqual(await pixels(), initial);
  await p.mouse.up();
  await lens.waitFor({ state: "detached" });
  assert.ok((await corner.boundingBox()).x > r.x + 20);
  await click("Detect edges");
  const preview = widget.locator("canvas").last();
  assert.ok(
    await preview.evaluate(
      (c) =>
        c.width < 360 &&
        c.width > 280 &&
        c.getContext("2d").getImageData(50, 50, 1, 1).data[0] > 240,
    ),
  );
  await widget.getByLabel("Scan mode").selectOption("Book spread");
  await click("Add scans");
  await widget.waitFor({ state: "detached" });
  const wait = p.waitForEvent("download");
  await p.getByTitle("Download PDF", { exact: true }).click();
  const doc = await PDFDocument.load(await readFile(await (await wait).path()));
  assert.equal(doc.getPageCount(), 4);
  await p.getByTitle("Camera", { exact: true }).first().click();
  await widget.getByRole("button", { name: "Capture", exact: true }).waitFor();
  await click("Stop camera");
  await p.setViewportSize({ width: 375, height: 820 });
  for (const [kind, message] of [
    ["NotFoundError", "No camera found"],
    ["NotAllowedError", "Camera access is blocked"],
  ]) {
    await p.evaluate((name) => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Unavailable", name);
      };
    }, kind);
    await click("Start camera");
    await widget.getByText(message, { exact: false }).waitFor();
    assert.ok(
      await widget.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  const [picker] = await Promise.all([
    p.waitForEvent("filechooser"),
    click("Choose from gallery"),
  ]);
  await picker.setFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: PNG.sync.write(image),
  });
  await widget.getByText("Photo 1").waitFor();
  await click("Close scanner");
  console.log("Camera and perspective tests passed.");
} finally {
  await browser.close();
}
