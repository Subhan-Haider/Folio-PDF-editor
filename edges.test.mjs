import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage();
  await p.goto("http://localhost:3111");
  await p.getByTitle("Camera", { exact: true }).click();
  const widget = p.locator("dialog.capture");
  const cases = [
    [238, 253],
    [230, 42],
    [30, 110],
    [25, 252],
    [70, 210],
    [120, 120],
    [112, 112],
    [100, 232],
  ];
  const failures = [];
  for (const [i, [bg, fg]] of cases.entries()) {
    const points =
      i === 4
        ? [
            [245, 25],
            [550, 164],
            [400, 455],
            [70, 305],
          ]
        : [
            [86, 50],
            [560, 83],
            [515, 432],
            [57, 394],
          ];
    const url = await p.evaluate(
      ({ bg, fg, points, i }) => {
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 480;
        const ctx = c.getContext("2d");
        const gray = (n) => "rgb(" + [n, n, n].join(",") + ")";
        ctx.fillStyle = gray(bg);
        ctx.fillRect(0, 0, 640, 480);
        if (i >= 6) {
          ctx.fillStyle = "#343945";
          for (let x = 15; x < 640; x += 52) ctx.fillRect(x, 0, 3, 480);
        }
        const gradient = ctx.createLinearGradient(30, 0, 620, 0);
        gradient.addColorStop(0, gray(fg));
        gradient.addColorStop(1, gray(i === 4 ? 110 : fg));
        ctx.fillStyle = i === 6 ? "rgb(32,112,192)" : gradient;
        ctx.beginPath();
        points.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.fill();
        if (i !== 5) {
          ctx.fillStyle = gray(80);
          for (let j = 0; j < 8; j++) ctx.fillRect(192, 170 + 16 * j, 208, 4);
        }
        ctx.fillStyle = "white";
        ctx.fillRect(3, 2, 14, 10);
        return c.toDataURL();
      },
      { bg, fg, points, i },
    );
    await widget.locator("input[type=file]").setInputFiles({
      name: "sheet.png",
      mimeType: "image/png",
      buffer: Buffer.from(url.split(",")[1], "base64"),
    });
    await widget.getByText("Photo " + (i + 1), { exact: true }).waitFor();
    const got = await widget
      .locator(".corner")
      .evaluateAll((els) =>
        els.map((el) => [
          parseFloat(el.style.left) * 6.4,
          parseFloat(el.style.top) * 4.8,
        ]),
      );
    const expected =
      i === 5
        ? [
            [0, 0],
            [640, 0],
            [640, 480],
            [0, 480],
          ]
        : points;
    const err = Math.max(
      ...got.map(([x, y], j) =>
        Math.hypot(x - expected[j][0], y - expected[j][1]),
      ),
    );
    console.log(i, "max corner error", err.toFixed(1));
    if (!(err < 13)) failures.push(i);
  }
  assert.deepEqual(failures, []);
} finally {
  await b.close();
}
