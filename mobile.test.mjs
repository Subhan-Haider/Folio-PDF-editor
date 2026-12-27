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
  for (const width of [320, 390, 768, 844]) {
    await p.setViewportSize({ width, height: width === 844 ? 390 : 740 });
    await check("editor");
    if (width < 680) {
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
      await scanner
        .locator("input[type=file]")
        .setInputFiles("public/folio-180.png");
      await scanner.getByText("Photo 1").waitFor();
      await check("Scan review");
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
