import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 690 },
  });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:3111");
  await p.getByText("New blank PDF").tap();
  await p.locator("article canvas").waitFor();
  const names = await p.locator(".toolstrip button").allTextContents();
  const check = async (name) => {
    const overflow = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          "main,header,footer,.dock,dialog[open],dialog fieldset,.tools,.row,.panelHead,.command,aside",
        ),
      ]
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className || e.tagName, e.scrollWidth - e.clientWidth]),
    );
    assert.deepEqual(overflow, [], name);
  };
  const dock = (name) =>
    p.locator(".dock").getByRole("button", { name, exact: true }).tap();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await check("editor");
    const pageArea = () =>
      p.locator("article").evaluate((el) => el.clientHeight);
    const before = await pageArea();
    await p.getByTitle("Reading mode").tap();
    assert.ok((await pageArea()) > before + 80);
    await check("reading mode");
    await p.getByTitle("Exit reading mode").tap();
    if (height < width) {
      await p.getByTitle("Toggle page tools").tap();
      const props = await p.locator("aside.tools").boundingBox();
      assert.ok(props.height >= height - 1 && props.width < width);
      await check("Landscape properties");
      await p.getByTitle("Close properties").tap();
    }
    if (width < 680 && height > width) {
      for (const [button, selector] of [
        ["Pages", "aside[aria-label='Document pages']"],
        ["Properties", ".tools"],
      ]) {
        await dock(button);
        await p.locator(selector).waitFor();
        await check(button);
        await dock(button);
        await p.locator(selector).waitFor({ state: "hidden" });
      }
      await dock("Tools");
      await p.locator(".palette").waitFor();
      await check("Tools");
      assert.equal(
        await p
          .locator(".finder input")
          .evaluate((e) => e === document.activeElement),
        false,
      );
      await p.locator(".finder input").fill("Export");
      await p.locator(".command button").first().tap();
      await p.locator("dialog[data-task=Export]").waitFor();
      const pages = p.getByLabel("Page ranges");
      assert.ok((await pages.boundingBox()).width > 100);
      await pages.fill("1");
      if (width === 390) {
        await p.locator("[data-format=png]").tap();
        await p.getByText("Prepare PNG", { exact: true }).tap();
        const [download] = await Promise.all([
          p.waitForEvent("download"),
          p.getByText("Download PNG", { exact: true }).tap(),
        ]);
        assert.match(download.suggestedFilename(), /\.png$/);
      }
      await p.getByLabel("Close tool", { exact: true }).tap();
      await dock("Capture");
      const scanner = p.locator("dialog.capture");
      await scanner.getByRole("button", { name: "ID card", exact: true }).tap();
      assert.equal((await scanner.boundingBox()).height, height);
      await scanner
        .locator("input[type=file]")
        .setInputFiles("public/folio-180.png");
      await scanner.getByText("Photo 1").waitFor();
      assert.equal(
        await scanner.getByLabel("Scan mode", { exact: true }).inputValue(),
        "ID card",
      );
      await check("Scan review");
      await scanner.getByRole("button", { name: "Crop", exact: true }).tap();
      await scanner.locator(".corner").first().waitFor();
      assert.equal(
        await scanner.getByLabel("Corrected preview").isVisible(),
        false,
      );
      await scanner.getByRole("button", { name: "Preview", exact: true }).tap();
      await scanner.getByLabel("Corrected preview").waitFor();
      await scanner.getByLabel("Zoom in on scan").tap();
      assert.ok(
        await scanner
          .locator("[data-zoom=true]")
          .evaluate((el) => el.scrollWidth > el.clientWidth * 2),
      );
      await scanner.getByLabel("Fit scan").tap();
      assert.equal(await scanner.locator(".corner").first().isVisible(), false);
      await scanner.getByText("Natural", { exact: true }).tap();
      await scanner.getByLabel("Filter strength").fill("50");
      await scanner.getByLabel("Close scanner").tap();
    }
    for (const name of names) {
      if (name === "Edit") continue;
      const trigger = p
        .locator(".toolstrip button")
        .filter({ hasText: name })
        .first();
      await trigger.evaluate((e) => e.scrollIntoView({ inline: "center" }));
      await trigger.tap();
      await p.locator("dialog[open]").waitFor();
      await check(width + " " + name);
      if (name === "Crop") {
        const handle = await p.getByLabel("Crop top left").boundingBox();
        assert.equal(handle.width, handle.height);
      }
      await p.keyboard.press("Escape");
      await p.locator("dialog[open]").waitFor({ state: "detached" });
    }
    console.log("Mobile tools passed", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
