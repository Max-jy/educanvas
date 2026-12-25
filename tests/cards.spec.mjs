import { test, expect } from "@playwright/test";
test("知识点分组、题卡联动和授课保护", async ({ page: p }) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await expect(p.locator(".status")).toContainText("已保存");
  const initial = (await (await p.request.get("/api/state")).json()).current;
  const named = (s) => p.getByText(s, { exact: true }).first();
  const gear = (s) => p.getByTestId(s).first();
  await named("教研台").click();
  await named("打开物理示例").click();
  const cards = p.locator(".task-node"),
    first = cards.first();
  await expect(cards).toHaveCount(3);
  await expect(first.locator(".choice")).toHaveCount(4);
  await p.keyboard.press("v");
  await expect(p.locator(".map-nav")).toBeVisible();
  for (const width of [1440, 851, 620, 390, 320]) {
    await p.setViewportSize({ width, height: 840 });
    const layout = await p.locator(".map-nav").evaluate((nav) => {
      const bar = nav.getBoundingClientRect();
      const undo = document.querySelector(".undo").getBoundingClientRect();
      return {
        fits: [...nav.querySelectorAll("button")].every(
          (b) => b.scrollWidth <= b.clientWidth + 1,
        ),
        clear: bar.left >= undo.right || bar.bottom <= undo.top,
      };
    });
    expect(layout, "导航栏宽度 " + width).toEqual({ fits: true, clear: true });
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForTimeout(460);
  await p.screenshot({ path: "test-results/physics.png" });
  const prev = await first.boundingBox();
  const h = await first.locator(".node-head").boundingBox();
  await p.mouse.move(h.x + 80, h.y + 8);
  await p.mouse.down();
  await p.mouse.move(h.x + 118, h.y + 30, { steps: 6 });
  await p.mouse.up();
  expect((await first.boundingBox()).x - prev.x).toBeGreaterThan(25);
  await p.locator(".group-node").getByText("收起").click();
  await expect(cards).toHaveCount(0);
  await p.locator(".group-node").getByText("展开").click();
  await first.locator(".answer-bar").click();
  await expect(first.locator(".q-answer")).toContainText("55°");
  await first.locator(".verify").click();
  await first.getByTestId("加入试卷").click();
  await expect(first.locator(".in-paper")).toContainText("卷");
  await named("开始授课").click();
  await expect(p.locator(".q-answer")).toHaveCount(0);
  await expect(p.locator(".answer-bar")).toHaveCount(1);
  await named("退出授课").click();
  await first.getByTestId("编辑题卡").click();
  await p.locator(".question-editor textarea").first().fill("已修改的测试题");
  await named("确认核对并保存").click();
  await gear("组卷工作台").click();
  await expect(p.locator(".print")).not.toContainText("已修改的测试题");
  await gear("同步原题").click();
  await expect(p.locator(".print")).toContainText("已修改的测试题");
  await expect(p.locator(".print")).toContainText("B. 55°");
  await expect(p.locator(".print")).not.toContainText("反射定律");
  await gear("回到白板").click();
  await expect(p.locator(".status")).toContainText("已保存");
  await p.reload();
  await expect(cards).toHaveCount(3);
  await expect(first.locator(".q-body")).toContainText("已修改");
  await first.locator(".derive").click();
  await expect(p.locator("textarea.source")).toHaveValue(/已修改/);
  await expect(p.locator(".options .pick").first()).toContainText("变式题");
  expect(errors).toEqual([]);
  const rev = (await (await p.request.get("/api/state")).json()).current.rev;
  await p.request.put("/api/state", {
    headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
    data: { rev, doc: initial.doc },
  });
});
