import { expect, test } from "@playwright/test";
test("本地出题、审核、组卷和恢复", async ({ page: p }) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  await expect(p.locator("canvas")).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  await click("圈选白板内容");
  await p.mouse.move(136, 273);
  await p.mouse.down();
  await p.mouse.move(526, 410, { steps: 10 });
  await p.mouse.up();
  await expect(p.locator(".box img")).toBeVisible();
  await click("生成题目");
  await expect(p.locator("article")).toHaveCount(3);
  await click("审核入库");
  await click("确认入库");
  await click("题库");
  await click("加入试卷");
  await click("查看试卷（1）");
  expect(await p.locator(".print").textContent()).not.toContain("解析");
  await click("教师版");
  expect(await p.locator(".print").textContent()).toContain("解析");
  await p.getByTestId("回到白板").click();
  await expect(p.locator(".status")).toContainText("已保存");
  await p.reload();
  await click("组卷");
  await expect(p.locator(".exam-outline .ex-unit")).toHaveCount(1);
  await p.getByTestId("回到白板").click();
  await click("手动输入");
  await p.locator("textarea.source").fill("二次函数");
  await click("变式题");
  await click("生成题目");
  await expect(p.locator("article")).toHaveCount(3);
  expect(errors).toEqual([]);
});
test("板书回退、公式、文件和冲突检测", async ({ page: p, request }) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await p.getByTestId("新增空白页").click();
  await p.mouse.move(280, 250);
  await p.mouse.down();
  await p.mouse.move(507, 456, { steps: 18 });
  await p.mouse.up();
  await p.getByTestId("撤销 Ctrl+Z").click();
  await p.getByTestId("重做 Ctrl+Y").click();
  await p.getByLabel("插入公式").click();
  await expect(p.locator(".katex")).toBeVisible();
  await p.getByText("插入白板", { exact: true }).click();
  await expect(p.locator(".modal")).toHaveCount(0, { timeout: 10000 });
  await expect(p.locator(".status")).toContainText("已保存");
  const { current } = await (await request.get("/api/state")).json();
  const last = current.doc.pages.at(-1);
  expect(last.items.map((i) => i.type)).toEqual(["pen", "image"]);
  const url = last.items.at(-1).src;
  expect((await (await request.get(url)).body()).length).toBeGreaterThan(900);
  const stale = await request.put("/api/state", {
    headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
    data: { ...current, rev: 0 },
  });
  expect(stale.status()).toBe(409);
  await p.reload();
  await p.waitForTimeout(450);
  await p.getByText("开始授课").click();
  await expect(p.locator("aside")).not.toBeVisible();
  await p.getByText("退出授课").click();
  expect(errors).toEqual([]);
});
test("屏幕适配", async ({ page: p }) => {
  await p.goto("/");
  await expect(p.locator("aside")).toBeVisible();
  for (const height of [720, 768, 800, 850, 851, 900, 980, 1024, 1080]) {
    await p.setViewportSize({ width: 1366, height });
    const overflow = await p
      .locator("aside")
      .evaluate((el) => el.scrollHeight - el.clientHeight);
    expect.soft(overflow, "height=" + height).toBeLessThanOrEqual(1);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await expect(p.locator("canvas")).toBeVisible();
  await expect(p.locator("aside")).not.toBeVisible();
  await p.locator(".reopen").click();
  await expect(p.locator("aside")).toBeVisible();
});
test("选题型、延伸变式、分支和撤销", async ({ page: p }) => {
  await p.goto("/");
  await p.getByTestId("新增空白页").click();
  await p.getByText("手动输入", { exact: true }).click();
  await p.locator("textarea.source").fill("二次函数");
  await p.locator(".parameters .ui-select").last().click();
  await p.getByRole("option", { name: "单选题", exact: true }).click();
  await p.locator(".counter button").first().click();
  await p.locator(".counter button").first().click();
  await p.locator(".generate").click();
  await expect(p.locator(".task-node .choice")).toHaveCount(4);
  const first = p.locator(".task-node").first();
  await first.locator(".derive").click();
  await expect(p.locator("textarea.source")).toHaveValue(/二次函数/);
  await p.locator(".generate").click();
  await expect(p.locator(".task-node")).toHaveCount(2);
  await expect(p.locator(".group-node")).toHaveCount(2);
  await p.getByTestId("撤销 Ctrl+Z").click();
  await expect(p.locator(".task-node")).toHaveCount(1);
  await p.getByTestId("重做 Ctrl+Y").click();
  await expect(p.locator(".task-node")).toHaveCount(2);
  await p.getByText("题卡全览", { exact: true }).click();
  await p.locator(".group-node").first().getByText("收起").click();
  await expect(p.locator(".task-node")).toHaveCount(0);
});
