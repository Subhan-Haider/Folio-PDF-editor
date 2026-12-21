import { chromium } from "playwright";
import { PDFDocument, rgb } from "pdf-lib";
import assert from "node:assert/strict";
const doc = await PDFDocument.create();
const bold = await doc.embedFont("Helvetica-Bold");
for (let i = 0; i < 4; i++) {
  const p = doc.addPage([600, 795]),
    ink = rgb(0.09, 0.13, 0.23),
    iris = rgb(0.35, 0.24, 0.88);
  const rect = (x, y, w, h, color) =>
    p.drawRectangle({ x, y: 795 - y - h, width: w, height: h, color });
  function text(t, x, y, size = 12, color = ink, font = bold) {
    p.drawText(t, { x, y: 795 - y, size, color, font });
  }
  text("Forma   /   Studio", 44, 54, 16);
  text("IMPACT REPORT     /     2025", 401, 54, 10);
  rect(44, 78, 512, 1, ink);
  text(
    ["Annual overview", "Key indicators", "Our people", "Outlook"][i],
    42,
    160,
    51,
  );
  text("A year of growth across our design practice", 45, 196, 18, iris);
  rect(44, 233, 512, 255, rgb(0.93, 0.92, 0.995));
  for (let j = 0; j < 12; j++) {
    const h = 36 + Math.sin(j * 1.4) * 22 + j * 12;
    rect(79 + j * 38, 447 - h, 25, h, j === 11 ? ink : iris);
  }
  text("Projects delivered", 75, 270, 16);
  text("JAN", 78, 468, 9);
  text("DEC", 497, 468, 9);
  text("Year in numbers", 45, 553, 25);
  ["142", "36", "18"].forEach((v, j) => {
    text(v, 45 + 176 * j, 635, 42, iris);
    text(["Projects", "Partners", "Markets"][j], 45 + 176 * j, 661, 14);
  });
  rect(44, 716, 512, 1, ink);
  text("FORMA     /     2025", 44, 748, 10);
  text("0" + (i + 1), 536, 748, 11);
}
const bytes = Buffer.from(await doc.save());
const b = await chromium.launch({ channel: "msedge" });
try {
  for (const [width, height, key] of [
    [1440, 944, "desktop"],
    [390, 844, "mobile"],
    [820, 1080, "tablet"],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      hasTouch: width < 900,
    });
    p.setDefaultTimeout(7000);
    p.on("pageerror", console.log);
    await p.goto("http://localhost:3111");
    await p.getByText("Drop a PDF here").waitFor();
    await p.evaluate(() => document.fonts.ready);
    const shot = async (name) => {
      await p.waitForTimeout(450);
      await p.screenshot({ path: "design/" + name + "-" + key + ".png" });
    };
    await shot("home");
    await p
      .locator("main>input[type=file]")
      .first()
      .setInputFiles({
        name: "Annual report.pdf",
        mimeType: "application/pdf",
        buffer: bytes,
      });
    await p.locator("article canvas[width]").waitFor();
    await shot("editor");
    await p.keyboard.press("Control+k");
    await p.getByTitle("Favorite Convert", { exact: true }).click();
    await p.getByPlaceholder("Find a tool or action").fill("Convert");
    await p.keyboard.press("Enter");
    await p.locator(".benchTitle").waitFor();
    await p.keyboard.press("Escape");
    await p.keyboard.press("Control+k");
    assert.equal(
      await p
        .locator(".command button")
        .first()
        .innerText()
        .then((t) => t.includes("Convert")),
      true,
    );
    await p.keyboard.press("Escape");
    await p.getByTitle("Toggle theme").click();
    if (width === 1440) await shot("dark");
    await p.close();
  }
} finally {
  await b.close();
}
