import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("在白板逐题返回、取消、失败重试，配图进入试卷", async ({ page: p }) => {
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  const example = [
    {
      stem: "一束光照射到水平放置的平面镜上，入射光线与镜面成 55° 角。求反射角的大小。",
      topics: ["光的反射"],
      answer: "35°",
      solution: "{入射角}等于 90° − 55° = 35°，反射角等于入射角。",
      figure: { type: "upload", url: "https://invalid.test/pixel" },
    },
    {
      stem: "如图所示，用刻度尺测量一根细棒的长度。求细棒两端对应的读数和细棒的长度。",
      topics: ["长度与时间的测量"],
      answer: "5.50 cm",
      solution: "两端读数为 1.20 cm 和 6.70 cm，两者相减。",
      figure: { type: "ruler", start: 12, end: 67 },
    },
  ];
  const requests = [];
  const fake = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const input = JSON.parse(body);
    requests.push({ res, input });
    if (!input.stream) {
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(example) } }],
        }),
      );
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.flushHeaders();
  });
  await new Promise((resolve) => fake.listen(4199, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:4198";
  const svc = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4198",
      DATA_DIR: mkdtempSync(join(tmpdir(), "edu-stream-")),
      AI_BASE_URL: "http://127.0.0.1:4199/v1",
      AI_MODEL: "课堂模型",
      AI_API_KEY: "",
    },
  });
  try {
    await new Promise((ok, fail) => {
      svc.stdout.once("data", ok);
      svc.once("error", fail);
    });
    await p.goto(base);
    await p.getByTestId("新增空白页").click();
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    const begin = async () => {
      await button("知识点").click();
      await p
        .locator(".tp-workbench")
        .getByLabel("学科", { exact: true })
        .click();
      await p.getByRole("option", { name: "物理", exact: true }).click();
      await p.getByLabel("选择光的反射", { exact: true }).click();
      await p.getByLabel("选择长度与时间的测量", { exact: true }).click();
      await p.locator(".tp-submit button").click();
      await p.locator(".ui-dialog .ui-ok").click();
      await expect(p.locator(".pending-node.skeleton")).toHaveCount(2);
    };
    await begin();
    await expect.poll(() => requests.length).toBe(1);
    await button("取消整批").click();
    await expect(p.locator(".pending-node")).toHaveCount(0);
    await expect.poll(() => requests[0].res.destroyed).toBe(true);
    await begin();
    await expect.poll(() => requests.length).toBe(2);
    const ids = await p
      .locator(".skeleton")
      .evaluateAll((ns) => ns.map((n) => n.dataset.slot));
    const send = (s) =>
      requests
        .at(-1)
        .res.write(
          "data: " +
            JSON.stringify({ choices: [{ delta: { content: s } }] }) +
            "\r\n\r\n",
        );
    const first = JSON.stringify(example[0]);
    send("[" + first.slice(0, 23));
    send(first.slice(23) + ",");
    await expect(p.locator(".filled .q-figure")).toHaveCount(1);
    await expect(p.locator(".skeleton")).toHaveCount(1);
    await expect(p.locator(".task-node")).toHaveCount(0);
    const draft = (await (await p.request.get(base + "/api/state")).json())
      .current;
    expect(draft?.history?.length || 0).toBe(0);
    await p.waitForTimeout(300);
    await p.screenshot({ path: "test-results/generating.png" });
    send(JSON.stringify(example[1]) + "]");
    requests[1].res.end("data: [DONE]\n\n");
    const cards = p.locator(".task-node");
    await expect(cards).toHaveCount(2);
    expect(
      await cards.evaluateAll((ns) => ns.map((n) => n.dataset.node)),
    ).toEqual(ids);
    await expect(cards.locator(".q-figure")).toHaveCount(2);
    await cards
      .locator("img")
      .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
    expect(requests.length).toBe(2);
    await p.screenshot({ path: "test-results/figures.png" });
    await cards.first().getByTestId("编辑题卡").click();
    const editor = p.locator(".question-editor");
    await editor.getByLabel("移除配图").click();
    await expect(editor.locator("img")).toHaveCount(0);
    await editor.locator("input[type=file]").setInputFiles({
      name: "光路.png",
      mimeType: "image/png",
      buffer: await cards.first().locator("img").screenshot(),
    });
    await expect(editor.locator("img")).toHaveAttribute("src", /^\/images\//);
    await editor.getByText("按题干绘图").click();
    await button("确认核对并保存").click();
    await cards.last().locator(".verify").click();
    for (const card of await cards.all())
      await card.getByTestId("加入试卷").click();
    await p.getByTestId("组卷工作台").click();
    await p.getByLabel("只看有图题").check();
    await expect(p.locator(".ep-figure")).toHaveCount(2);
    await p
      .locator(".ep-figure")
      .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
    await button("卷面设置").click();
    await p
      .getByLabel("试卷标题", { exact: true })
      .fill("八年级物理 · 测量与光学练习");
    await button("完成").click();
    await p.screenshot({ path: "test-results/paper-figures.png" });
    await p.pdf({
      path: "test-results/figures-student.pdf",
      preferCSSPageSize: true,
    });
    await button("答题卡").click();
    await expect(p.locator(".ep-figure")).toHaveCount(0);
    await button("教师版").click();
    await expect(p.locator(".ep-figure")).toHaveCount(2);
    await p.waitForTimeout(660);
    await p.reload();
    await expect(cards.locator(".q-figure")).toHaveCount(2);
    await begin();
    await expect.poll(() => requests.length).toBe(3);
    requests[2].res.end("data: [DONE]\n\n");
    await button("重新生成").click();
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(cards).toHaveCount(4);
    expect(requests.map((r) => r.input.stream)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    await begin();
    await expect.poll(() => requests.length).toBe(5);
    send("[" + first + ",");
    await expect(p.locator(".pending-node.filled")).toHaveCount(1);
    requests[4].res.end("data: [DONE]\n\n");
    await button("保留已返回").click();
    await expect(cards).toHaveCount(5);
    expect(errors).toEqual([]);
  } finally {
    svc.kill();
    fake.closeAllConnections();
    fake.close();
  }
});
test("本地读数配图、纯文字出题与数学示意图", async ({ page }) => {
  const { offlineTopics } = await import("../src/offlineTopics.ts");
  const { autoFigure, figureSrc } = await import("../src/figures.ts");
  const spec = {
    stage: "初中",
    subject: "物理",
    topics: ["长度与时间的测量"],
    level: "适中",
    count: 5,
    format: "计算题",
    combine: false,
  };
  const items = offlineTopics(spec);
  for (const q of items) {
    expect(q.figure.type).toBe("ruler");
    expect(q.stem).toContain("如图");
    expect((q.figure.end - q.figure.start) / 10).toBe(parseFloat(q.answer));
  }
  expect(
    offlineTopics({ ...spec, illustrate: false }).every(
      (q) => !q.figure && !q.stem.includes("如图"),
    ),
  ).toBe(true);
  const images = [
    autoFigure("已知二次函数 y = x² − 4x + 3，求顶点坐标。"),
    autoFigure("直角三角形的两条直角边分别为 3 cm 和 4 cm，求斜边。"),
    autoFigure(
      "矩形花圃宽 3 m，长 4 m。沿对角线铺一条笔直小径，小径长多少米？",
    ),
    autoFigure("一束光照到平面镜上，入射角为 30°，求反射角。"),
    autoFigure(
      "一束光照到平面镜上，入射光线与反射光线的夹角为 70°，求反射角。",
    ),
    items[0].figure,
  ];
  expect(images.map((f) => f?.type)).toEqual([
    "parabola",
    "triangle",
    "rectangle",
    "reflection",
    "reflection",
    "ruler",
  ]);
  expect(autoFigure("画出二次函数 y=x²+1 的图像。")).toBeUndefined();
  expect(figureSrc({ type: "upload", url: "https://invalid.test/pixel" })).toBe(
    "",
  );
  await page.setViewportSize({ width: 1120, height: 410 });
  await page.evaluate(async (sources) => {
    for (const src of sources) {
      const img = new Image();
      img.src = src;
      await img.decode();
      document.body.append(img);
    }
  }, images.map(figureSrc));
  await page.screenshot({ path: "test-results/diagrams.png" });
});
