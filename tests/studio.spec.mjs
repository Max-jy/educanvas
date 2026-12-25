import { test, expect } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
const base = "http://127.0.0.1:4197";
const headers = { origin: base, "x-educanvas": "1" };
test("对话修改、整卷预览、录入与本机识别", async ({
  page: p,
  request,
  browser,
}) => {
  test.setTimeout(100000);
  p.setDefaultTimeout(5200);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const data = async () =>
    (await (await request.get("/api/state")).json()).current;
  await p.goto("/");
  await expect(p.locator(".status")).toContainText("已保存");
  const before = await data();
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const snap = (s) => p.screenshot({ path: "test-results/st-" + s + ".png" });
  try {
    await btn("对话组卷").click();
    await snap("chat");
    await p
      .getByLabel("组卷要求", { exact: true })
      .fill("人教版高二数学期末考试");
    await btn("发送组卷要求").click();
    await expect(p.locator(".pc-message.assistant")).toContainText("150 分");
    await p
      .getByLabel("组卷要求", { exact: true })
      .fill("改成 90 分钟，满分 100 分");
    await btn("发送组卷要求").click();
    await expect(p.locator(".pc-message.assistant").last()).toContainText(
      "100 分，90 分钟",
    );
    await btn("生成整套试卷").click();
    await expect(p.locator(".pc .ep-stem")).toHaveCount(18);
    await btn("查看答案").click();
    await expect(p.locator(".pc .ep-solution")).toHaveCount(18);
    await snap("preview");
    await btn("进入组卷").click();
    await expect(p.locator(".ex-unit")).toHaveCount(18);
    await expect(p.locator(".ex-stats")).toContainText("100 分");
    await p.getByTestId("编辑卷内题目").first().click();
    await p.locator(".ex-window input[type=checkbox]").check();
    await btn("保存并入库").click();
    await expect(p.locator(".ex-unit").first()).toContainText("已核对");
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    await btn("题目录入").click();
    await p.getByLabel("录入题干").fill("已知 $x^2=4$，求 x。");
    await p.getByLabel("录入答案").fill("±2");
    await p.getByLabel("录入解析").fill("两边开平方。");
    await btn("学科图库").click();
    await snap("gallery");
    await btn("植物细胞").click();
    await expect(p.locator(".in-paper img")).toHaveCount(1);
    await btn("移除配图").click();
    await btn("粘贴文本").click();
    const content =
      "1. 下面哪个数是偶数？\nA. 1 B. 2 C. 3 D. 5\n答案：B\n解析：2 是偶数。\n2. 二加二等于多少？\n答案：4\n解析：2 + 2 = 4。";
    await p.getByLabel("待拆分文字").fill(content);
    await btn("拆分为草稿").click();
    await expect(p.getByLabel("选项 B")).toHaveValue("2");
    await snap("split");
    await btn("核对入库 · 3").click();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".sheet.bank")).toContainText("二加二等于多少");
    await p.locator(".sheet.bank").getByText("题目录入").click();
    await btn("文件识别").click();
    await snap("upload");
    const input = p.locator(".intake input[multiple]");
    const xml =
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>1. Word 文档题目</w:t></w:r></w:p></w:body></w:document>';
    await input.setInputFiles({
      name: "练习题.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: Buffer.from(zipSync({ "word/document.xml": strToU8(xml) })),
    });
    await expect(p.getByLabel("待拆分文字")).toHaveValue("1. Word 文档题目");
    const src = await browser.newPage({
      viewport: { width: 1050, height: 720 },
    });
    await src.setContent(
      '<div style="padding:100px;font:40px Microsoft YaHei">1. 已知三角形的面积为多少？<br/><br/>2. 求图中三角形的周长。<br/><svg width="300" height="180"><path d="M10 10V160H260Z" fill="none" stroke="black" stroke-width="4"/></svg></div>',
    );
    const png = await src.screenshot();
    const pdf = await src.pdf();
    await input.setInputFiles({
      name: "text.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });
    await p.locator(".ui-ok").click();
    await expect(p.getByLabel("待拆分文字")).toHaveValue(/三角形/);
    await src.setContent(
      '<img style="width:690px" src="data:image/png;base64,' +
        png.toString("base64") +
        '"/>',
    );
    await src.locator("img").evaluate((img) => img.decode());
    const scan = await src.pdf();
    await input.setInputFiles({
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: scan,
    });
    await p.locator(".ui-ok").click();
    await btn("识别此页").click();
    await expect(p.getByLabel("待拆分文字")).toHaveValue(/三角形/, {
      timeout: 22000,
    });
    await btn("拆分为草稿").click();
    await expect(btn("核对入库 · 2")).toBeVisible();
    await btn("下一题").click();
    const bounds = await p.locator(".in-image").boundingBox();
    await p.mouse.move(bounds.x + 35, bounds.y + 144);
    await p.mouse.down();
    await p.mouse.move(bounds.x + 206, bounds.y + 240, { steps: 10 });
    await p.mouse.up();
    await btn("设为本题配图").click();
    await expect(p.locator(".in-edit img")).toHaveAttribute(
      "src",
      /^\/images\//,
    );
    await snap("crop");
    await input.setInputFiles({
      name: "习题.png",
      mimeType: "image/png",
      buffer: png,
    });
    await p.locator(".ui-ok").click();
    await expect(p.locator(".in-image img")).toBeVisible();
    await src.close();
    await expect(p.locator(".status")).toContainText("已保存");
    expect(errors).toEqual([]);
  } finally {
    await p.close();
    const state = await data();
    if (before)
      await request.put("/api/state", {
        headers,
        data: { rev: state.rev, doc: before.doc },
      });
  }
});
test("地理与生物图库可显示，临时页面无横向溢出", async ({ page: p }) => {
  const { plates, plateSrc } = await import("../src/plates.ts");
  await p.setViewportSize({ width: 1100, height: 660 });
  await p.evaluate(async (items) => {
    for (const src of items) {
      const i = new Image();
      i.width = 520;
      i.src = src;
      await i.decode();
      document.body.append(i);
    }
  }, Object.keys(plates).map(plateSrc));
  await p.screenshot({ path: "test-results/st-plates.png", fullPage: true });
  for (const [view, selector] of [
    ["", "header"],
    ["exam", ".ex-bar"],
    ["chat", ".pc-grid"],
    ["intake", ".in-grid"],
  ]) {
    await p.goto("/?view=" + view);
    const el = p.locator(selector).first();
    await el.waitFor();
    for (const width of [1440, 1280, 1100, 1024, 850, 390, 360]) {
      await p.setViewportSize({ width, height: 800 });
      const v = await el.evaluate((e) => e.scrollWidth - e.clientWidth);
      if (v > 1) console.log(view, width, v);
      expect.soft(v).toBeLessThanOrEqual(1);
    }
  }
});
test("模拟远程方案、分节出卷和原图转录，未确认不发送", async ({ page: p }) => {
  const { createServer } = await import("node:http");
  const { spawn } = await import("node:child_process");
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const calls = [];
  const fake = createServer(async (req, res) => {
    let data = "";
    for await (const part of req) data += part;
    const { messages } = JSON.parse(data);
    calls.push(messages);
    const prompt = messages[0].content;
    const content = prompt.includes("上轮组卷")
      ? JSON.stringify({
          title: "初中生物读图",
          subject: "生物",
          grade: "初一",
          edition: "通用",
          minutes: 30,
          scope: "植物细胞和生态系统",
          level: "基础",
          sections: [
            { format: "单选题", count: 1, points: 4 },
            { format: "简答题", count: 1, points: 6 },
          ],
        })
      : prompt.includes("转录")
        ? "1. 模拟转录的题目"
        : JSON.stringify([
            calls.length === 2
              ? {
                  stem: "图中②是什么？",
                  choices: ["液泡", "细胞壁", "细胞核", "叶绿体"],
                  answer: "C",
                  solution: "②指向细胞核。",
                  figure: { type: "plate", key: "cell" },
                }
              : {
                  stem: "图中生产者是什么？",
                  answer: "草",
                  solution: "草通过光合作用制造有机物。",
                  figure: { type: "plate", key: "web" },
                },
          ]);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  await new Promise((r) => fake.listen(4199, "127.0.0.1", r));
  const svc = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4198",
      DATA_DIR: mkdtempSync(join(tmpdir(), "edu-chat-")),
      AI_BASE_URL: "http://127.0.0.1:4199/v1",
      AI_API_KEY: "",
      AI_MODEL: "studio-test",
    },
  });
  try {
    await new Promise((resolve, reject) => {
      svc.stdout.once("data", resolve);
      svc.once("error", reject);
    });
    const url = "http://127.0.0.1:4198/";
    await p.goto(url + "?view=chat");
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await p.getByLabel("组卷要求", { exact: true }).fill("出一份生物试卷");
    await btn("发送组卷要求").click();
    await p.locator(".ui-cancel").click();
    expect(calls.length).toBe(0);
    await btn("发送组卷要求").click();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".pc-message.assistant")).toContainText("10 分");
    await btn("生成整套试卷").click();
    await expect(p.locator(".ui-dialog")).toContainText("2 次");
    await p.locator(".ui-ok").click();
    await expect(p.locator(".pc .ep-figure")).toHaveCount(2);
    expect(calls.length).toBe(3);
    expect(calls[2][1].content).toContain("图中②是什么");
    expect(calls[2][1].content).not.toContain("②指向细胞核");
    await p.screenshot({ path: "test-results/st-biology.png" });
    await p.goto(url + "?view=intake");
    await p.locator(".intake input[multiple]").setInputFiles({
      name: "page.png",
      mimeType: "image/png",
      buffer: await p.screenshot(),
    });
    await p.getByLabel("识别方式").click();
    await p.getByRole("option", { name: "AI 识图模型" }).click();
    await btn("识别此页").click();
    expect(calls.length).toBe(3);
    await p.locator(".ui-ok").click();
    await expect(p.getByLabel("待拆分文字")).toHaveValue("1. 模拟转录的题目");
    expect(calls[3][1].content[0].image_url.url).toMatch(/^data:image\/png/);
    await p.goto(url);
    await p.locator('input[aria-label="选择出题素材图"]').setInputFiles({
      name: "diagram.png",
      mimeType: "image/png",
      buffer: await p.screenshot(),
    });
    await expect(p.getByRole("switch", { name: "沿用原图" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await btn("生成题目").click();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".task-node img.q-figure").first()).toHaveAttribute(
      "src",
      /^\/images\//,
    );
    expect(calls[4][0].content).toContain("原图");
  } finally {
    svc.kill();
    fake.closeAllConnections();
    fake.close();
  }
});
