import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(6000);
  await page.goto("http://localhost:3111");
  await page.getByTitle("Camera", { exact: true }).first().tap();
  const dialog = page.locator("dialog.capture");
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const click = (name) => button(name).tap();
  const events = () => page.evaluate(() => window.events);
  const start = async (kind) => {
    await page.evaluate((kind) => {
      window.events = [];
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 480;
        const ctx = c.getContext("2d");
        const stream = c.captureStream(24);
        const track = stream.getVideoTracks()[0];
        let torch = false;
        const paint = () => {
          ctx.fillStyle = "#243046";
          ctx.fillRect(0, 0, 640, 480);
          ctx.fillStyle = torch ? "white" : "#bbb";
          ctx.fillRect(95, 70, 445, 331);
        };
        const timer = setInterval(paint, 40);
        track.getCapabilities = () => ({ torch: kind === "torch" });
        track.getSettings = () => ({ torch, deviceId: "mock" });
        track.applyConstraints = async ({ advanced }) => {
          torch = advanced.at(-1).torch;
          window.events.push(torch);
          paint();
        };
        const stop = track.stop.bind(track);
        track.stop = () => {
          clearInterval(timer);
          window.events.push("stop");
          stop();
        };
        window.ImageCapture = class {
          async getPhotoCapabilities() {
            return { fillLightMode: kind === "still" ? ["off", "flash"] : [] };
          }
          async takePhoto(settings) {
            window.events.push(settings.fillLightMode ?? "still");
            if (settings.fillLightMode === "flash") {
              torch = true;
              paint();
            }
            return new Promise((resolve) => c.toBlob(resolve));
          }
        };
        return stream;
      };
    }, kind);
    await click("Start camera");
    await dialog.locator(".liveEdges polygon").waitFor();
  };
  await start("unsupported");
  await dialog.getByText("Unavailable on this camera").waitFor();
  await click("Stop camera");
  await start("torch");
  assert.equal(await button("Off").getAttribute("aria-pressed"), "true");
  await click("Stay on");
  await click("Off");
  await click("Stay on");
  await click("Stop camera");
  assert.deepEqual(await events(), [true, false, true, "stop"]);
  await start("torch");
  await click("On capture");
  assert.deepEqual(await events(), []);
  await dialog.getByLabel("Auto capture when steady").check();
  await dialog.getByText("Photo 1").waitFor();
  assert.deepEqual(await events(), [true, "still", "stop"]);
  const checkLight = async () => {
    await click("Original");
    await page.waitForFunction(() => {
      const c = document.querySelector('[aria-label="Corrected preview"]');
      return (
        c?.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1)
          .data[0] === 255
      );
    });
  };
  await checkLight();
  await dialog.getByLabel("Remove photo").tap();
  await start("still");
  await dialog.getByLabel("Auto capture when steady").uncheck();
  assert.ok(await button("Stay on").isDisabled());
  await click("On capture");
  await click("Take picture");
  await dialog.getByText("Photo 1").waitFor();
  assert.deepEqual(await events(), ["flash", "stop"]);
  await checkLight();
  await dialog.getByLabel("Remove photo").tap();
  await start("still");
  await click("Take picture");
  await dialog.getByText("Photo 1").waitFor();
  assert.deepEqual(await events(), ["off", "stop"]);
  console.log(
    "Flash modes, video torch, still flash, auto capture and cleanup passed.",
  );
} finally {
  await browser.close();
}
