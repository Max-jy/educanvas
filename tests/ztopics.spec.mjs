import { test, expect } from "@playwright/test";
test("空白板按知识点出题、融合、组卷与本地恢复", async ({
  page: p,
  request,
}) => {
  test.setTimeout(60000);
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => p.getByRole("button", { name, exact: true });
  const label = (name) =>
    p.locator('[role="dialog"]').getByLabel(name, { exact: true });
  const title = (name) => p.getByTestId(name);
  const state = async () =>
    (await (await request.get("/api/state")).json()).current;
  const saved = () => expect(p.locator(".status")).toContainText("已保存");
  await p.goto("/");
  await saved();
  const initial = await state();
  try {
    const fresh = await request.put("/api/state", {
      headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
      data: {
        rev: initial.rev,
        doc: {
          name: "八年级物理 · 声光与运动",
          active: "lesson",
          pages: [{ id: "lesson", items: [] }],
          grid: "dots",
          bank: [],
          paper: [],
          history: [],
        },
      },
    });
    expect(fresh.ok()).toBeTruthy();
    await p.reload();
    await title("新增空白页").click();
    await button("知识点").click();
    await label("学科").click();
    await p.getByRole("option", { name: "物理", exact: true }).click();
    await title("收藏光的反射").click();
    await button("自定义知识点").click();
    await label("知识点名称").fill("校园运动会的计时误差");
    await button("添加").click();
    await button("移除校园运动会的计时误差").click();
    await p.locator(".tp-tabs button").first().click();
    for (const t of ["速度", "回声", "光的反射"])
      await button("选择" + t).click();
    await label("题型").click();
    await p.getByRole("option", { name: "单选题", exact: true }).click();
    await button("切换出题模型").click();
    await p.locator('.settings [data-hint="关闭"]').click();
    await expect(p.locator(".tp-picked-list button")).toHaveCount(3);
    await p.locator(".tp-scroll").evaluate((el) => (el.scrollTop = 0));
    await p.screenshot({ path: "test-results/topics.png" });
    await label("生成题目").click();
    await expect(p.locator(".task-node")).toHaveCount(3);
    await expect(p.locator(".task-node .choice")).toHaveCount(12);
    await p.locator(".group-node").getByTestId("按这些知识点出题").click();
    await expect(p.locator(".tp-picked-list button")).toHaveCount(3);
    await p.locator(".tp-options").getByText("融合出题").click();
    await label("题型").click();
    await p.getByRole("option", { name: "计算题", exact: true }).click();
    await label("生成题目").click();
    await expect(p.locator(".task-node")).toHaveCount(4);
    await expect(p.locator(".group-node")).toHaveCount(2);
    await p.getByText("题卡全览", { exact: true }).click();
    await p.waitForTimeout(350);
    await p.screenshot({ path: "test-results/points-board.png" });
    for (const card of (await p.locator(".task-node").all()).slice(0, 3)) {
      await card.locator(".verify").click();
      if (await p.locator(".question-editor").count())
        await button("确认核对并保存").click();
    }
    await p
      .locator(".group-node")
      .first()
      .getByTestId("按这些知识点出题")
      .click();
    await button("按考点组卷").click();
    await expect(label("知识点筛选")).toContainText("任一");
    await p.locator(".ex-batch button").click();
    await expect(p.locator(".ex-unit")).toHaveCount(3);
    await title("核对并加入").click();
    await p.locator(".ex-window input[type=checkbox]").check();
    await button("确认加入").click();
    await label("单选题统一分值").fill("5");
    await label("第 4 题分值").fill("15");
    await expect(p.locator(".ex-stats")).toContainText("30 分");
    const first = await p.locator(".ex-cut").first().textContent();
    await title("下移").first().click();
    await expect(p.locator(".ex-cut").nth(1)).toHaveText(first);
    await button("卷面设置").click();
    await label("试卷标题").fill("初中物理 · 声光与运动专项练习");
    await label("副标题").fill("八年级物理 · 单元巩固");
    await button("完成").click();
    await p.locator(".exam-sheets").evaluate((el) => (el.scrollTop = 0));
    await expect(p.locator(".ex-toast")).toHaveCount(0);
    await p.screenshot({ path: "test-results/exam.png" });
    await expect(p.locator(".ep-answer")).toHaveCount(0);
    await p.pdf({ path: "test-results/student.pdf", preferCSSPageSize: true });
    await button("教师版").click();
    await expect(p.locator(".ep-answer")).toHaveCount(4);
    await p.pdf({ path: "test-results/teacher.pdf", preferCSSPageSize: true });
    const sheetCount = await p.locator(".ep-frame").count();
    await p.setViewportSize({ width: 390, height: 844 });
    await button("学生版").click();
    await button("教师版").click();
    await button("纸面预览").click();
    await expect(p.locator(".ep-frame")).toHaveCount(sheetCount);
    await expect(p.locator(".ep-solution").last()).toBeVisible();
    await p.setViewportSize({ width: 1440, height: 900 });
    await title("复制试卷").click();
    await title("编辑卷内题目").first().click();
    await p.locator(".ex-window textarea").first().fill("仅在副本中更改此题");
    await p.locator(".ex-window input[type=checkbox]").check();
    await button("保存副本").click();
    await expect(p.locator(".exam-sheets")).toContainText("仅在副本中");
    await button("卷面设置").click();
    await p.locator(".ex-window .ui-select").first().click();
    await p
      .getByRole("option", { name: "A3 横版 · 双栏", exact: true })
      .click();
    await button("完成").click();
    await expect(p.locator(".ep-seal").first()).toBeVisible();
    await p.pdf({ path: "test-results/dual.pdf", preferCSSPageSize: true });
    await label("切换试卷").click();
    await p.getByRole("option").first().click();
    await expect(p.locator(".exam-sheets")).not.toContainText("仅在副本中");
    await saved();
    await p.reload();
    await title("组卷工作台").click();
    await label("切换试卷").click();
    await expect(p.getByRole("option")).toHaveCount(2);
    await p.keyboard.press("Escape");
    await expect(p.locator(".ex-unit")).toHaveCount(4);
    await expect(p.locator(".ep-header")).toContainText("满分 30 分");
    await label("搜索题目与知识点").fill("回声");
    await expect(p.locator(".ex-src")).toHaveCount(2);
    await title("回到白板").click();
    await button("知识点").click();
    await expect(title("取消收藏光的反射")).toHaveCount(1);
    await p.locator(".tp-tabs button").last().click();
    await expect(button("选择校园运动会的计时误差")).toBeVisible();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: "test-results/mobile-topics.png" });
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.keyboard.press("Escape");
    await saved();
    const snapshot = await state(),
      doc = snapshot.doc;
    const old = doc.pages.at(-1).items.find((i) => i.q).q;
    delete old.topics;
    delete old.requestedTopics;
    old.stem = "光的反射定律中，入射角为 30°，反射角为多少？";
    old.answer = "30°";
    old.solution = "根据光的反射定律，因此为 60°。";
    delete old.choices;
    doc.bank = doc.bank.filter((t) => t.id !== old.id);
    const stale = await request.put("/api/state", {
      headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
      data: snapshot,
    });
    expect(stale.ok()).toBeTruthy();
    await p.goto("/?view=research");
    await button("目录匹配").click();
    const input = p.locator(".tp-infer input");
    await expect(input).toHaveValue(/光的反射/);
    await input.fill("光路可逆，光的反射");
    await button("确认补全").click();
    await title("关闭").click();
    await expect(p.locator(".task-node").first()).toContainText("光路可逆");
    await expect(p.locator(".task-node").first().locator(".flag")).toHaveCount(
      1,
    );
    expect(errors).toEqual([]);
  } catch (e) {
    await p.screenshot({ path: "test-results/feature-error.png" });
    throw e;
  } finally {
    await saved();
    if (initial)
      await request.put("/api/state", {
        headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
        data: { rev: (await state()).rev, doc: initial.doc },
      });
  }
});
