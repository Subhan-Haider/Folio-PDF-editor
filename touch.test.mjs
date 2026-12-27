import { chromium } from "playwright";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
const b = await chromium.launch({ channel: "msedge" }),
  p = await b.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 820 },
  });
p.on("pageerror", (e) => {
  console.log(e);
  process.exitCode = 1;
});
p.setDefaultTimeout(6000);
try {
  await p.goto("http://localhost:3111");
  await p.getByText("New blank PDF").tap();
  await p.getByTitle("Signature", { exact: true }).tap();
  const session = await p.context().newCDPSession(p);
  const touch = (type, ...touchPoints) =>
    session.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints,
    });
  async function swipe(el, dx, dy) {
    const r = await el.boundingBox(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await touch("Start", { x, y });
    for (let i = 1; i <= 8; i++)
      await touch("Move", { x: x + (i / 8) * dx, y: y + (i / 8) * dy });
    await touch("End");
    await p.waitForTimeout(300);
  }
  await swipe(p.locator("dialog canvas"), 100, 35);
  await p.getByText("Insert signature").tap();
  const mark = p.locator("article img").first();
  await mark.waitFor();
  const r = await mark.boundingBox();
  await swipe(mark, 34, 55);
  assert.ok(Math.abs((await mark.boundingBox()).x - r.x - 34) < 2);
  await swipe(p.locator(".br"), 20, 12);
  assert.ok((await mark.boundingBox()).width > r.width);
  await touch("Start", { x: 120, y: 180 }, { x: 220, y: 180 });
  await touch("Move", { x: 80, y: 180 }, { x: 260, y: 180 });
  await touch("End");
  await p.waitForTimeout(300);
  await p.waitForTimeout(180);
  assert.notEqual(await p.getByTitle("Reset zoom").textContent(), "100%");
  await p.getByTitle("Reset zoom").tap();
  await p.locator(".dock").getByText("Text", { exact: true }).tap();
  const paper = p.locator("article .paper").first();
  const start = await paper.boundingBox();
  const cx = start.x + start.width * 0.6,
    cy = start.y + start.height * 0.42;
  await touch("Start", { x: cx - 42, y: cy }, { x: cx + 42, y: cy });
  await touch("Move", { x: cx - 84, y: cy }, { x: cx + 84, y: cy });
  await p.waitForTimeout(200);
  await touch("End");
  assert.equal(await p.locator("dialog[open]").count(), 0);
  const end = await paper.boundingBox();
  assert.ok(end.width > start.width * 1.8);
  assert.ok(Math.abs(end.x + end.width * 0.6 - cx) < 2);
  assert.ok(Math.abs(end.y + end.height * 0.42 - cy) < 2);
  await p.getByTitle("Reset zoom").tap();
  await p.getByTitle("Select", { exact: true }).tap();
  await p.getByTitle("Signature", { exact: true }).tap();
  await p.getByText("Upload", { exact: true }).tap();
  const png = new PNG({ width: 50, height: 25 });
  png.data.fill(0);
  for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;
  const image = {
    name: "logo.png",
    mimeType: "image/png",
    buffer: PNG.sync.write(png),
  };
  await p.locator("dialog input").setInputFiles(image);
  await p.getByText("Insert signature").tap();
  await p.locator("article img").nth(1).waitFor();
  await p.locator("main>input[type=file]").nth(1).setInputFiles(image);
  await p.getByText(/Tap or click to place/).waitFor();
  await p.locator("article .overlay").tap({ position: { x: 50, y: 70 } });
  await p.locator("article img[alt=Image]").waitFor();
  for (const k of [
    "Rectangle",
    "Ellipse",
    "Arrow",
    "Line",
    "Stamp",
    "Watermark",
    "Comment",
    "QR code",
    "Initials",
    "Date",
    "Time",
  ]) {
    await p.getByLabel("Insert object").selectOption(k);
    if (["Stamp", "Watermark", "Comment", "QR code", "Initials"].includes(k)) {
      if (k === "Initials")
        await p.locator("dialog").getByText("Type", { exact: true }).tap();
      await p.locator("textarea").fill("AB");
      await p.getByText("Insert " + k.toLowerCase(), { exact: true }).tap();
    }
    await p.locator('article img[alt="' + k + '"]').waitFor();
  }
  const dl = p.waitForEvent("download");
  await p.getByTitle("Download PDF").tap();
  assert.ok(await (await dl).path());
  console.log("Touch and insert tests passed");
} finally {
  await b.close();
}
