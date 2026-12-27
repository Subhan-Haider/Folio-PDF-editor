import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(7000);
  await p.goto("http://localhost:3111");
  await p.getByTitle("Camera", { exact: true }).first().tap();
  const dialog = p.locator("dialog.capture");
  const [picker] = await Promise.all([
    p.waitForEvent("filechooser"),
    dialog.getByRole("button", { name: "Choose from gallery" }).tap(),
  ]);
  const page = [
    [122, 65],
    [533, 102],
    [492, 421],
    [87, 382],
  ];
  const small = [
    [348, 97],
    [470, 86],
    [476, 157],
    [355, 167],
  ];
  const tilted = [
    [230, 45],
    [578, 166],
    [463, 432],
    [104, 288],
  ];
  const cases = [
    ["light desk", "#e8e7e5", "#f9f8f7", page, true],
    ["dark card", "#878787", "#484848", tilted, true],
    ["similar luminance", "#638482", "#83845f", page, false],
    ["small card", "#a9a396", "#425bad", small, false],
    ["portrait EXIF", "#2a2b2d", "#deddde", page, false, 6],
    ["soft shadow", "#a9a69b", "#efefeb", page, false],
    [
      "rounded",
      "#9e9d9d",
      "#46568b",
      [
        [130, 100],
        [494, 100],
        [494, 335],
        [130, 335],
      ],
      false,
    ],
    ["plain frame", "#888888", "#888888", null, false],
  ];
  const files = await Promise.all(
    cases.map(async ([name, bg, fg, quad, texture, orientation]) => {
      const lines = Array.from(
        { length: 25 },
        (_, i) =>
          '<path d="M' +
          (i * 30 - 80) +
          ' 0 l100 480" stroke="#171923" stroke-width="3"/>',
      ).join("");
      const print = Array.from(
        { length: 9 },
        (_, i) =>
          '<rect x="240" y="' +
          (183 + i * 15) +
          '" width="189" height="4" fill="#252525"/>',
      ).join("");
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1440" viewBox="0 0 640 480"><rect width="640" height="480" fill="' +
        bg +
        '"/>' +
        (texture ? lines : "") +
        (name === "soft shadow"
          ? '<polygon points="' +
            quad.join(" ") +
            '" fill="#706e68" transform="translate(12 18)"/>'
          : "") +
        (name === "rounded"
          ? '<rect x="130" y="100" width="364" height="235" rx="16" fill="' +
            fg +
            '"/>'
          : quad
            ? '<polygon points="' +
              quad.join(" ") +
              '" fill="' +
              fg +
              '"/>' +
              (quad === small ? "" : print)
            : "") +
        "</svg>";
      return {
        name: name + ".jpg",
        mimeType: "image/jpeg",
        buffer: await sharp(Buffer.from(svg))
          .blur(name === "soft shadow" ? 3 : 0.5)
          .withMetadata({ orientation: orientation || 1 })
          .jpeg({ quality: 88 })
          .toBuffer(),
      };
    }),
  );
  await picker.setFiles(files);
  await dialog.locator(".corner").first().waitFor();
  assert.equal(
    await dialog
      .getByRole("button", { name: "Crop", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  const failures = [];
  for (const [i, [name, , , quad, , orientation]] of cases.entries()) {
    await dialog.getByText("Photo " + (i + 1), { exact: true }).tap();
    const got = await dialog
      .locator(".corner")
      .evaluateAll((els) =>
        els.map((el) => [
          parseFloat(el.style.left) / 100,
          parseFloat(el.style.top) / 100,
        ]),
      );
    const expected = quad
      ? quad.map(([x, y]) =>
          orientation === 6 ? [1 - y / 480, x / 640] : [x / 640, y / 480],
        )
      : [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
    if (orientation === 6) expected.unshift(expected.pop());
    const error = Math.max(
      ...got.map(([x, y], j) =>
        Math.hypot(x - expected[j][0], y - expected[j][1]),
      ),
    );
    console.log(name, error.toFixed(3));
    if (got.length !== 4 || error > 0.012) failures.push(name);
  }
  assert.deepEqual(failures, []);
  await dialog.getByText("Photo 4", { exact: true }).tap();
  const first = dialog.locator(".corner").first();
  await dialog.getByRole("button", { name: "Full image" }).tap();
  assert.equal(await first.evaluate((e) => e.style.left), "0%");
  await dialog.getByRole("button", { name: "Detect edges" }).tap();
  assert.ok(
    Math.abs(
      (await first.evaluate((e) => parseFloat(e.style.left) / 100)) -
        small[0][0] / 640,
    ) < 0.012,
  );
  await dialog.getByRole("button", { name: "Preview", exact: true }).tap();
  await dialog.getByLabel("Corrected preview").waitFor();
  assert.ok(
    await dialog
      .getByLabel("Corrected preview")
      .evaluate((c) => c.width > 330 && c.width < 410),
  );
} finally {
  await b.close();
}
