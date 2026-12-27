import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage({ viewport: { width: 1300, height: 910 } });
p.setDefaultTimeout(7000);
try {
  await p.goto("http://localhost:3111");
  await p.getByText("New blank PDF").click();
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Organize");
  await p.getByLabel("Operation", { exact: true }).selectOption("Crop");
  await p.locator(".bench .sample").first().click();
  const handle = p.getByLabel("Crop top left");
  await handle.scrollIntoViewIfNeeded();
  const r = await handle.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await p.mouse.move(r.x + 62, r.y + 52, { steps: 6 });
  await p.mouse.up();
  assert.ok(+(await p.getByLabel("Left %").inputValue()) > 10);
  await click("Preview changes");
  await click("Apply changes");
  await click("Filters");
  assert.equal(
    await p.getByLabel("Operation", { exact: true }).inputValue(),
    "Auto",
  );
  const bar = p.getByLabel("Compare original and result");
  await bar.waitFor();
  assert.equal(await bar.inputValue(), "0");
  await click("Original");
  assert.equal(await bar.inputValue(), "100");
  await click("Compare");
  assert.equal(await bar.inputValue(), "50");
  await click("Filtered");
  await p.getByLabel("Operation", { exact: true }).selectOption("Invert");
  await p.waitForFunction(
    () => {
      const c = document.querySelectorAll(".proofStack canvas")[1];
      return (
        c &&
        c.getContext("2d").getImageData(40, 40, 1, 1).data.join() ===
          "0,0,0,255"
      );
    },
    null,
    { timeout: 7000 },
  );
  await p.getByLabel("Operation", { exact: true }).selectOption("Grayscale");
  const brightness = p.getByLabel(/^Brightness/);
  await brightness.fill("-30");
  await brightness.fill("-75");
  await bar.fill("78");
  assert.equal(await bar.inputValue(), "78");
  await p.waitForFunction(() => {
    const c = document.querySelectorAll(".proofStack canvas")[1];
    return c && c.getContext("2d").getImageData(40, 40, 1, 1).data[0] === 180;
  });
  await click("Preview changes");
  await click("Apply changes");
  await p.locator(".bench").waitFor({ state: "detached" });
  console.log("Interactive crop, debounced filter and comparison tests passed");
} finally {
  await b.close();
}
