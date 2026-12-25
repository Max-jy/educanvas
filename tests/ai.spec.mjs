import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("模拟视觉模型，确认发送范围和草稿返回", async ({ page: p }) => {
  let received;
  const fake = createServer(async (req, res) => {
    let body = "";
    for await (const s of req) body += s;
    received = JSON.parse(body);
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify([
                {
                  stem: "测试题目",
                  subject: "物理",
                  format: "单选题",
                  topics: ["光的反射"],
                  choices: ["3米", "4米", "5米", "6米"],
                  answer: "C",
                  solution: "小明的身高为1.8米，所以结果是3米。",
                },
              ]),
            },
          },
        ],
      }),
    );
  });
  await new Promise((resolve) => fake.listen(4199, "127.0.0.1", resolve));
  const svc = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4198",
      DATA_DIR: mkdtempSync(join(tmpdir(), "edu-mock-")),
      AI_BASE_URL: "http://127.0.0.1:4199/v1",
      AI_MODEL: "test-only",
      AI_API_KEY: "",
    },
  });
  try {
    await new Promise((ok, fail) => {
      svc.stdout.once("data", ok);
      svc.once("error", fail);
    });
    await p.goto("http://127.0.0.1:4198");
    await p.getByText("圈选白板内容").click();
    await p.getByText("套索", { exact: true }).click();
    await p.mouse.move(130, 273);
    await p.mouse.down();
    for (const [x, y] of [
      [480, 274],
      [490, 410],
      [130, 408],
      [130, 276],
    ])
      await p.mouse.move(x, y, { steps: 6 });
    await p.mouse.up();
    await expect(p.locator(".source img")).toBeVisible();
    await p.getByText("遮挡", { exact: true }).click();
    const pad = await p.locator(".mask-pad").boundingBox();
    await p.mouse.move(pad.x + 4, pad.y + 4);
    await p.mouse.down();
    await p.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2, {
      steps: 6,
    });
    await p.mouse.up();
    await p.getByText("应用遮挡").click();
    const sent = await p.locator(".source img").getAttribute("src");
    const pixel = await p.locator(".source img").evaluate(async (img) => {
      await img.decode();
      const cn = document.createElement("canvas");
      const ctx = cn.getContext("2d");
      ctx.drawImage(img, 0, 0, 100, 100);
      return [...ctx.getImageData(25, 25, 1, 1).data];
    });
    expect(pixel).toEqual([32, 35, 55, 255]);
    await p.getByText("生成题目").click();
    await p.locator(".ui-dialog .ui-cancel").click();
    expect(received).toBeUndefined();
    await p.getByText("生成题目").click();
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(p.locator(".task-node").getByText("测试题目")).toBeVisible();
    await expect(p.locator("article").getByText("测试题目")).toBeVisible();
    await expect(p.locator(".task-node .flag")).toHaveText("2");
    await p.locator(".task-node .flag").click();
    await expect(p.locator(".task-node .issue")).toHaveCount(2);
    expect(received.messages[1].content[1].image_url.url).toBe(sent);
    expect(received.messages[1].content[1].image_url.url).toMatch(
      /^data:image\/png/,
    );
    expect(received.messages[1].content[0].text).not.toContain("二次函数");
    await p.locator(".task-node .fusion").click();
    await p.getByLabel("选择回声", { exact: true }).click();
    const send = p.locator(".tp-submit button");
    await send.click();
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(p.locator(".task-node")).toHaveCount(2);
    const fused = received.messages[1].content;
    expect(fused).toContain("测试题目");
    expect(fused).toContain("5米");
    expect(fused).toContain("回声");
    expect(fused).not.toContain("1.8米");
    await p.getByRole("button", { name: "知识点", exact: true }).click();
    await p
      .locator(".tp-workbench")
      .getByLabel("学科", { exact: true })
      .click();
    await p.getByRole("option", { name: "物理", exact: true }).click();
    await p.getByLabel("选择光的反射", { exact: true }).click();
    await p
      .getByLabel("补充要求", { exact: true })
      .last()
      .fill("请讨论镜面角度");
    await send.click();
    await p.locator(".ui-dialog .ui-cancel").click();
    expect(received.messages[1].content).toBe(fused);
    await send.click();
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(p.locator(".task-node")).toHaveCount(3);
    const prompt = received.messages[1].content;
    expect(prompt).toContain("光的反射");
    expect(prompt).toContain("请讨论镜面角度");
    expect(prompt).not.toContain("测试题目");
    expect(prompt).not.toContain("image_url");
  } finally {
    svc.kill();
    fake.closeAllConnections();
    fake.close();
  }
});
