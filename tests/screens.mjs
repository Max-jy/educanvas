import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
p.on("pageerror", console.log);
p.on("console", (m) => console.log(m.text().slice(0, 180)));
await p.goto("http://127.0.0.1:4169");
for (const [width, height, name] of [
  [1440, 900, "wide"],
  [1280, 720, "small"],
  [390, 844, "mobile"],
]) {
  await p.setViewportSize({ width, height });
  await p.reload();
  await p.waitForTimeout(750);
  await p.screenshot({ path: "test-results/" + name + ".png" });
}
await b.close();
