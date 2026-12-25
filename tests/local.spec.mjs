import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
test("本地千问实际推理生成中文练习", async ({ page: p }) => {
  test.skip(!existsSync(".local-ai/qwen15.gguf"), "未下载本机模型");
  test.setTimeout(175000);
  await p.goto("/");
  await p.getByTestId("设置").click();
  await p.getByText("本机千问", { exact: true }).click();
  await p.getByText("切换使用", { exact: true }).click();
  await expect(p.locator(".model-name")).toContainText("本机千问");
  try {
    await p.getByText("手动输入").click();
    await p
      .locator("textarea.source")
      .fill("小明有三支铅笔，老师又给他两支。一共有几支铅笔？");
    await p.getByText("生成题目", { exact: true }).click();
    await expect(
      p.locator(".results article,.foot .error").first(),
    ).toBeVisible({
      timeout: 155000,
    });
    await expect(p.locator(".foot .error")).toHaveCount(0);
    await p.locator(".results summary").first().click();
    console.log(await p.locator(".results article").first().innerText());
    await p.getByRole("button", { name: "知识点", exact: true }).click();
    await p
      .locator(".tp-workbench")
      .getByLabel("学科", { exact: true })
      .click();
    await p.getByRole("option", { name: "物理", exact: true }).click();
    await p.getByLabel("选择光的反射", { exact: true }).click();
    await p.locator(".tp-workbench").getByLabel("生成题目").click();
    await expect(p.locator(".tp-workbench")).toHaveCount(0, { timeout: 95000 });
    await expect(p.locator(".task-node")).toHaveCount(2, { timeout: 95000 });
    const last = p.locator(".task-node").last();
    await expect(last.locator(".tag-row")).toContainText("光的反射");
    await last.locator(".answer-bar").click();
    console.log(await last.innerText());
    const { ai } = await (await p.request.get("/api/state")).json();
    const rsp = await p.request.post("/api/classify", {
      headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
      data: {
        revision: ai.revision,
        stems: ["光照到平面镜上，入射角为30°，反射角是多少？"],
      },
      timeout: 65000,
    });
    expect(rsp.ok()).toBeTruthy();
    const tags = await rsp.json();
    console.log(tags);
    expect(tags[0].length).toBeGreaterThan(0);
  } finally {
    if (await p.locator(".tp-workbench").count())
      await p.keyboard.press("Escape");
    await p.getByTestId("设置").click();
    await p.getByText("本地模板", { exact: true }).click();
    await p.getByText("切换使用", { exact: true }).click();
    await expect(p.locator(".sheet")).toHaveCount(0);
  }
});
