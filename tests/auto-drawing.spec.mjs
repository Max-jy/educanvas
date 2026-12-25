import { drawingBrief, readDrawingPlan } from "../image-plan.mjs";
import { test, expect } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { createServer } from "node:http";

test("自动配图按需调用、标注校对、开关、知识点重试与整卷", async ({
  page: p,
  request,
}) => {
  test.setTimeout(85000);
  const root = "http://127.0.0.1:4198",
    provider = "http://127.0.0.1:4199/v1";
  const png = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 350;
    return c.toDataURL().split(",")[1];
  });
  const textQ = {
    stem: "说明植物叶片光合作用的意义。",
    answer: "合成有机物",
    solution: "叶绿体利用光能合成有机物。",
    needsImage: false,
  };
  const localQ = {
    stem: "如图所示，用刻度尺读出木块的长度。",
    answer: "2 cm",
    solution: "两端差为2厘米。",
    figure: { type: "ruler", start: 12, end: 32 },
    needsImage: true,
  };
  const complex = {
    stem: "请指出人体心脏中甲所指结构的名称。",
    answer: "答案不外发",
    solution: "解析不外发",
    needsImage: true,
    imageBrief: "心脏正面剖视，甲指向左心房。",
  };
  const implicit = {
    ...complex,
    needsImage: undefined,
    imageBrief: undefined,
    stem: "如图所示，请指出甲代表的血管。",
  };
  let questions = [textQ, localQ, complex],
    fail = false,
    hold = false;
  const drawings = [],
    plans = [],
    generations = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const fake = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const input = JSON.parse(body);
    res.setHeader("Content-Type", "application/json");
    if (req.url.endsWith("/images/generations")) {
      drawings.push(input);
      if (hold) return;
      if (fail) {
        res.statusCode = 429;
        res.end("{}");
        return;
      }
      res.end(JSON.stringify({ data: [{ b64_json: png }] }));
      return;
    }
    const prompt = input.messages[0].content;
    let content;
    if (prompt.includes("上轮组卷")) {
      content = {
        title: "自动配图测试卷",
        subject: "生物",
        grade: "初一",
        edition: "通用",
        minutes: 30,
        scope: "心脏",
        level: "基础",
        sections: [{ format: "简答题", count: 2, points: 5 }],
      };
    } else if (prompt.includes("教材插图编辑")) {
      plans.push(input);
      content = {
        prompt: "人体心脏正面剖视图，绘制静脉与心房的连接。",
        labels: [{ text: "甲", target: "左心房", x: 68, y: 30 }],
        note: "核对标注",
      };
    } else {
      generations.push(input);
      content = questions;
    }
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(content) } }],
      }),
    );
  });
  await new Promise((ok) => fake.listen(4199, "127.0.0.1", ok));
  const app = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4198",
      DATA_DIR: mkdtempSync(join(tmpdir(), "education-auto-")),
      AI_BASE_URL: provider,
      AI_API_KEY: "",
      AI_MODEL: "text-test",
    },
  });
  const btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const ok = () => p.locator(".ui-ok").click();
  const settings = async () => {
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
  };
  const manual = async () => {
    await p.getByText("手动输入", { exact: true }).first().click();
    await p.locator("textarea.source").fill("生成练习");
    await p.getByText("生成题目", { exact: true }).click();
  };
  try {
    await new Promise((ok, fail) => {
      app.stdout.once("data", ok);
      app.once("error", fail);
    });
    await p.goto(root);
    await settings();
    await p.getByLabel("生图服务地址").fill(provider);
    await p.getByLabel("生图模型 ID").fill("image-test");
    await expect(p.getByLabel("AI 出题时按需自动生图")).toBeChecked();
    await expect(p.getByLabel("默认配图风格")).toContainText("黑白线稿");
    await p
      .locator(".sheet.settings")
      .screenshot({ path: "test-results/auto-image-settings.png" });
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    await p.getByTestId("新增空白页").click();
    await manual();
    await expect(p.locator(".ui-dialog")).toContainText("最多 3 张");
    await p.locator(".ui-cancel").click();
    expect(generations).toHaveLength(0);
    await p.getByText("生成题目", { exact: true }).click();
    await ok();
    await expect(p.locator(".task-node")).toHaveCount(3);
    await expect(p.locator(".task-node img.q-figure")).toHaveCount(2);
    expect(generations[0].messages[0].content).toContain("needsImage");
    expect(plans.length).toBe(1);
    expect(drawings.length).toBe(1);
    expect(JSON.stringify(plans[0])).toContain("甲指向左心房");
    expect(JSON.stringify(plans[0])).not.toContain("不外发");
    expect(drawings[0].prompt).toContain("黑白线描");
    expect(drawings[0].prompt).toContain("甲指向左心房");
    expect(drawings[0].prompt).not.toContain("不外发");
    await expect(p.locator(".task-node img.ai-picture")).toHaveCount(1);
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    const heart = p.locator(".task-node").filter({ hasText: "心脏" });
    await heart.locator(".im-launch").click();
    await expect(p.locator(".im-paper canvas")).toBeVisible();
    await expect(p.getByLabel("标注文字 1")).toHaveValue("甲");
    await expect(p.getByLabel("题干条件")).toHaveValue(/甲指向左心房/);
    await p.getByLabel("已核对图与题干").check();
    await btn("替换原图").click();
    await expect(p.locator(".im-cover")).toHaveCount(0);
    expect(drawings).toHaveLength(1);
    await settings();
    await p.getByLabel("默认配图风格").click();
    await p.getByRole("option", { name: "彩色示意图" }).click();
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    const topic = async () => {
      await btn("知识点").click();
      await p
        .locator(".tp-workbench")
        .getByLabel("学科", { exact: true })
        .click();
      await p.getByRole("option", { name: "物理", exact: true }).click();
      await p.getByLabel("选择光的反射", { exact: true }).click();
      await p.locator(".tp-submit button").click();
      await expect(p.locator(".ui-dialog")).toContainText("彩色示意图");
      await ok();
    };
    questions = [implicit];
    fail = true;
    await topic();
    await expect(btn("重试配图")).toBeVisible();
    expect(drawings.at(-1).prompt).toContain("少量颜色");
    fail = false;
    await btn("重试配图").click();
    await ok();
    await expect(p.locator(".task-node")).toHaveCount(4);
    expect(generations).toHaveLength(2);
    expect(drawings).toHaveLength(3);
    await expect(p.locator(".status")).toContainText("已保存");
    questions = [textQ, complex];
    await p.goto(root + "/?view=chat");
    await p.getByLabel("组卷要求", { exact: true }).fill("出一份生物试卷");
    await btn("发送组卷要求").click();
    await ok();
    await expect(p.locator(".pc-message.assistant")).toContainText("10 分");
    await btn("生成整套试卷").click();
    await expect(p.locator(".ui-dialog")).toContainText("最多 2 张");
    await ok();
    await expect(p.locator(".pc .ep-figure.ai-picture")).toHaveCount(1);
    expect(drawings).toHaveLength(4);
    await p.goto(root);
    await p.getByTestId("新增空白页").click();
    questions = [implicit];
    hold = true;
    await manual();
    await ok();
    await expect.poll(() => drawings.length).toBe(5);
    await btn("停止配图").click();
    await expect(p.locator(".task-node")).toHaveCount(1);
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    await settings();
    await p.getByLabel("AI 出题时按需自动生图").uncheck();
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    await p.reload();
    questions = [complex];
    await manual();
    await expect(p.locator(".ui-dialog")).not.toContainText("按需配图");
    await ok();
    await expect(p.locator(".task-node")).toHaveCount(2);
    expect(drawings).toHaveLength(5);
    expect(errors).toEqual([]);
  } finally {
    app.kill();
    fake.close();
    fake.closeAllConnections();
  }
});
test("自动绘图保留出题模型已指定的标号指向", () => {
  const ctx = drawingBrief({
    source: "心脏正面图中甲和乙分别指什么？",
    imageBrief: "甲是左心室，乙是右心房",
  });
  const plan = readDrawingPlan(
    {
      prompt: "人体心脏正面剖视图。",
      labels: [
        { text: "甲", target: "右心房", x: 30, y: 20 },
        { text: "乙", target: "左心室", x: 75, y: 70 },
      ],
    },
    ctx,
  );
  expect(plan.labels.map((l) => l.target)).toEqual(["左心室", "右心房"]);
  expect(plan.labels[0].x).toBeGreaterThan(50);
  expect(plan.labels[1].x).toBeLessThan(50);
});
test("题干优先，清理错配边长、计算值、反向箭头及重复标注", () => {
  const brief = drawingBrief({
    source:
      "如图，三角形ABC，AB=8 cm，AC=6 cm，箭头从左向右。求BC长。已知sin 37°=0.6。",
    imageBrief: "AB=6 cm，箭头从右向左。",
  });
  expect(brief.system).not.toContain("DEF");
  const p = readDrawingPlan(
    {
      prompt: "一个三角形。AB=6 cm，AC=8 cm，箭头从右向左。sin37°=0.6。",
      labels: ["8 cm", "10 cm", "sin37°=0.6", "8 cm"].map((text) => ({
        text,
        target: "AB",
        x: 20,
        y: 50,
      })),
    },
    brief,
  );
  expect(p.conditions).toContain("AB=8 cm");
  expect(p.conditions).toContain("从左向右");
  expect(p.conditions + p.prompt).not.toMatch(/从右向左|AB=6|AC=8|sin|求BC/);
  expect(p.labels.map((t) => t.text)).toEqual(["8 cm"]);
  expect(p.note).toContain("核对");
  const revised = drawingBrief({ source: p.prompt, conditions: p.conditions });
  expect(JSON.parse(revised.content).source).toBe(p.conditions);
  expect(
    readDrawingPlan({ prompt: "三角形，AB=7 cm。", labels: [] }, revised)
      .prompt,
  ).not.toContain("7 cm");
});
test("单界面折射按给定折射率作图，缺少条件、全反射及复杂场景不套图", async ({
  page,
}) => {
  const { autoFigure, figureSrc } = await import("../src/figures.ts");
  const stem =
    "水下作业人员用激光束从水中斜射向空气。激光在水中的入射角为 37°，水的折射率 n水 = 4/3，空气的折射率取 1.0，已知 sin 37° = 0.6、cos 37° = 0.8。求折射角。";
  const f = autoFigure(stem);
  expect(f).toEqual({
    type: "refraction",
    angle: 37,
    fromWater: true,
    air: 1,
    water: 4 / 3,
  });
  const reversed = autoFigure(
    "光由空气斜射入水中，入射角为45°，水的折射率为1.33。求折射角。",
  );
  expect(reversed?.fromWater).toBe(false);
  expect(autoFigure(stem.replace("37°", "60°"))).toBeUndefined();
  expect(autoFigure(stem.replace("4/3", "未知"))).toBeUndefined();
  expect(
    autoFigure("如图，竖直平面镜紧贴山崖，入射角为 35°，听到回声。"),
  ).toBeUndefined();
  const src = figureSrc(f);
  expect(decodeURIComponent(src)).toContain("37°");
  expect(decodeURIComponent(src)).not.toContain("53°");
  const outgoing = decodeURIComponent(src).match(/L180 92L([\d.]+) ([\d.]+)/);
  expect(
    (Math.atan2(+outgoing[1] - 180, 92 - outgoing[2]) * 180) / Math.PI,
  ).toBeCloseTo(53.36, 1);
  await page.setContent(
    '<img src="' + src + '"><img src="' + figureSrc(reversed) + '">',
  );
  await page.setViewportSize({ width: 750, height: 212 });
  await page.screenshot({ path: "test-results/refraction.png" });
});
test("对照实验不把读数当位置，统计图仍允许展示数据", () => {
  const ctx = drawingBrief({
    source:
      "将植物根细胞置于含 K+ 的培养液中，培养液中 K+ 浓度低于细胞内。测得有氧条件下根细胞吸收 K+ 的速率为 2.0 μmol/(g·h)；加入呼吸抑制剂后，吸收速率降为 0.5 μmol/(g·h)。请判断根细胞吸收 K+ 的主要方式。",
  });
  const result = readDrawingPlan(
    {
      prompt: "根细胞居中，吸收速率为2.0 μmol/(g·h)的区域在细胞内。",
      labels: [{ text: "2.0 μmol/g", x: 40, y: 10 }],
    },
    ctx,
  );
  expect(result.conditions).toContain("浓度低于细胞内");
  expect(result.conditions).toContain("左右对照");
  expect(result.labels.map((l) => l.text)).toEqual([
    "有氧条件",
    "加入抑制剂后",
  ]);
  expect(JSON.stringify(result)).not.toContain("μmol");
  const graph = drawingBrief({
    source: "请画根细胞吸收速率的柱状图，吸收速率为2.0 μmol/(g·h)。",
  });
  expect(
    readDrawingPlan(
      { prompt: "绘制柱状图。吸收速率为2.0 μmol/(g·h)。", labels: [] },
      graph,
    ).prompt,
  ).toContain("μmol");
});
test("地图地点代号、中文数量和方向以题干为准", () => {
  const ctx = drawingBrief({
    source: "地形图中有两条河流，自西向东流，图中甲、乙所指的地形分别是什么？",
    imageBrief: "甲指向山谷，乙指向山脊。",
  });
  const plan = readDrawingPlan(
    {
      prompt: "画地形图，三条河流，从东往西流。",
      labels: [
        { text: "甲", target: "山脊", x: 12, y: 20 },
        { text: "乙", target: "山谷", x: 80, y: 70 },
      ],
    },
    ctx,
  );
  expect(plan.prompt).not.toMatch(/三条|东往西/);
  expect(plan.labels.map((t) => t.target)).toEqual(["山谷", "山脊"]);
  expect(plan.conditions).toContain("两条河流");
});
