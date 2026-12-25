import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readReview } from "../question-review.mjs";
const tri =
  "如图，在三角形 ABC 中，∠C=90°，AC=3 cm，BC=4 cm，求斜边 AB 的长度。";
const sss = "在△PQR中，PQ=5，QR=4，PR=6，求面积。";
const linear = "一次函数 y=-2x+1，当 x=2 时，求函数值。";
const vertex = "已知二次函数y=2(x−1)²−4，求顶点坐标。";
const incline = "一个物块放在倾角为 30° 的斜面上，求重力沿斜面的分力。";
test("精确绘图按已知数据标注，不提前标答案，不推测复杂条件", async ({
  page: p,
}) => {
  const { autoFigure, figureSrc } = await import("../src/figures.ts");
  const cases = [
    tri,
    sss,
    linear,
    vertex,
    incline,
    "平面镜入射角为 42°，求反射角。",
  ];
  const figures = cases.map((s) => autoFigure(s));
  expect(figures[0]).toMatchObject({
    type: "namedTriangle",
    vertices: "CAB",
    base: 3,
    side: 4,
    unit: "cm",
  });
  expect(
    autoFigure(
      "如图，在 $\\triangle ABC$ 中，$\\angle ACB=90^{\\circ}$，AC=3 cm，BC=4 cm，求斜边。",
    ),
  ).toEqual(figures[0]);
  expect(figures[1]).toMatchObject({
    type: "namedTriangle",
    vertices: "PRQ",
    base: 6,
    side: 5,
    opposite: 4,
  });
  expect(figures[2]).toEqual({ type: "linear", k: -2, b: 1 });
  expect(figures[3]).toEqual({ type: "parabola", a: 2, b: -4, c: -2 });
  expect(figures[4]).toEqual({ type: "incline", angle: 30 });
  const src = figures.map((f) => figureSrc(f));
  expect(decodeURIComponent(src[0])).toContain("3cm");
  expect(decodeURIComponent(src[0])).not.toContain("5cm");
  expect(decodeURIComponent(src[4])).toContain("rotate(-30)");
  for (const s of [
    tri.replace("4 cm", "4 m"),
    tri.replace("∠C=90°，", ""),
    tri + "设 D 为 AB 的中点。",
    sss.replace("6", "12"),
    "请画出" + linear,
    linear + "再画 y=x+5。",
    incline + "物块还受到拉力。",
    incline.replace("30°", "0°"),
  ])
    expect(autoFigure(s), s).toBeUndefined();
  expect(figureSrc({ ...figures[0], vertices: "<X>" })).toBe("");
  await p.setViewportSize({ width: 1120, height: 415 });
  await p.setContent(
    '<body style="background:#eaedf3;display:grid;grid-template-columns:repeat(3,360px);gap:10px">' +
      src.map((url) => '<img src="' + url + '">').join("") +
      "</body>",
  );
  await p
    .locator("img")
    .evaluateAll((els) => Promise.all(els.map((el) => el.decode())));
  await p.screenshot({ path: "test-results/precision.png" });
});
test("本地复核可确定的答案，拒绝不完整模型结论", async () => {
  const { numericCheck } = await import("../src/verify.ts");
  const check = (stem, v) => numericCheck({ stem }, v);
  expect(check(tri, "6 cm")).toContain("5cm");
  expect(check(tri, "5 cm")).toBeUndefined();
  expect(check(tri, "50 mm")).toBeUndefined();
  expect(check(linear, "3")).toContain("-3");
  expect(check(vertex, "(1, 4)")).toContain("-4");
  expect(check(vertex, "(1, −4)")).toBeUndefined();
  expect(
    check("直角三角形两条直角边分别为 3 cm 和 4 cm，求面积。", "8 cm²"),
  ).toContain("6cm²");
  expect(
    check("直角三角形两条直角边分别为 3 cm 和 4 cm，求面积和周长。", "8"),
  ).toBeUndefined();
  expect(() => readReview('{"status":"clear","findings":["错"]}')).toThrow();
  expect(() => readReview("无法回答")).toThrow();
});
test("题目录入、授权复核单题图文、建议回填与过期、组卷疑点定位", async ({
  page: p,
}) => {
  const received = [];
  const fake = createServer(async (req, res) => {
    let body = "";
    for await (const s of req) body += s;
    const data = JSON.parse(body);
    received.push(data);
    const content = data.messages[0].content.includes("独立审题助手")
      ? JSON.stringify({
          status: "issues",
          findings: ["斜边计算错误，应为 5 cm。"],
          answer: "5 cm",
          solution: "由勾股定理，AB = √(3² + 4²) = 5 cm。",
        })
      : JSON.stringify([
          {
            stem: tri,
            answer: "6 cm",
            solution: "计算得 6 cm。",
            subject: "数学",
            format: "计算题",
            topics: ["勾股定理"],
          },
        ]);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  await new Promise((ok) => fake.listen(4261, "127.0.0.1", ok));
  const svc = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4262",
      DATA_DIR: mkdtempSync(join(tmpdir(), "review-")),
      AI_BASE_URL: "http://127.0.0.1:4261/v1",
      AI_MODEL: "local-fake",
      AI_API_KEY: "",
    },
  });
  try {
    await new Promise((resolve, reject) => {
      svc.stdout.once("data", resolve);
      svc.once("error", reject);
    });
    await p.goto("http://127.0.0.1:4262");
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    await btn("题目录入").click();
    await p.getByLabel("录入题干").fill(tri);
    await p.getByLabel("录入答案").fill("6 cm");
    await p.getByLabel("录入解析").fill("错误示例");
    await btn("按题干绘图").click();
    await expect(p.locator(".qr-box")).toContainText("5cm");
    await btn("连同题图复核").click();
    await p.locator(".ui-cancel").click();
    expect(received.length).toBe(0);
    await btn("连同题图复核").click();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".qr-report")).toContainText("斜边计算错误");
    const item = received[0].messages[1].content;
    expect(item[1].image_url.url).toMatch(/^data:image\/png;base64,/);
    expect(JSON.parse(item[0].text)).toEqual({
      stem: tri,
      choices: [],
      answer: "6 cm",
      solution: "错误示例",
    });
    await expect(p.getByLabel("录入答案")).toHaveValue("6 cm");
    await p.screenshot({ path: "test-results/review.png" });
    await btn("填入答案和解析").click();
    await expect(p.getByLabel("录入答案")).toHaveValue("5 cm");
    await expect(p.locator(".qr-note")).toHaveCount(0);
    await btn("AI 复核").click();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".qr-report")).toContainText("文字复核");
    expect(typeof received[1].messages[1].content).toBe("string");
    await p.getByLabel("录入题干").fill(tri.replace("4 cm", "5 cm"));
    await expect(p.locator(".qr-report")).toHaveCount(0);
    await expect(p.locator(".qr-box")).toContainText("原配图可能不一致");
    await p.getByLabel("录入题干").fill(tri);
    await p.getByLabel("录入答案").fill("6 cm");
    await btn("核对入库 · 1").click();
    await p.locator(".ui-ok").click();
    await p.locator(".sheet.bank .row button.soft").first().click();
    await p
      .locator(".sheet.bank")
      .getByText(/查看试卷/)
      .click();
    await btn("1 题有疑点").click();
    await expect(p.locator(".ex-window .qr-box")).toContainText("5cm");
    await expect(p.locator(".ex-paper .qr-box")).toHaveCount(0);
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    await btn("手动输入").click();
    await p.locator("textarea.source").fill("勾股定理");
    await btn("生成题目").click();
    const check = p.getByLabel("生成后逐题 AI 复核");
    await expect(check).not.toBeChecked();
    await check.check();
    await p.getByLabel(/有题图时一并发送/).check();
    await p.locator(".ui-ok").click();
    await expect(p.locator(".task-node img.q-figure")).toHaveCount(1);
    expect(received.length).toBe(4);
    expect(received[3].messages[1].content[1].image_url.url).toContain(
      "data:image/png",
    );
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    await btn("编辑题卡").click();
    await expect(p.locator(".qr-report")).toContainText("斜边计算错误");
    await btn("填入答案和解析").click();
    await expect(p.locator(".qr-report")).toHaveCount(0);
    await btn("确认核对并保存").click();
    await expect(p.locator(".task-node .verified")).toBeVisible();
  } finally {
    svc.kill();
    fake.closeAllConnections();
    fake.close();
  }
});
test("逐题复核遇到无效响应即停止，取消不再发出后续请求", async () => {
  const { auditBatch, currentAudit } = await import("../src/audit.ts");
  const original = globalThis.fetch;
  const make = () =>
    [1, 2, 3].map((i) => ({
      id: String(i),
      stem: tri,
      answer: "5 cm",
      solution: "计算",
      choices: [],
    }));
  let calls = 0;
  const config = { revision: "fixture", images: false, enabled: true };
  try {
    globalThis.fetch = async () => {
      calls++;
      return calls === 1
        ? Response.json({ status: "clear", findings: [] })
        : Response.json({ error: "无效报告" }, { status: 502 });
    };
    const list = make();
    await auditBatch(list, config, new AbortController().signal, () => {});
    expect(calls).toBe(2);
    expect(currentAudit(list[0])?.status).toBe("clear");
    expect(currentAudit({ ...list[0], answer: "6 cm" })).toBeUndefined();
    expect(currentAudit(list[1]).findings[0]).toContain("复核失败");
    expect(currentAudit(list[2]).findings[0]).toContain("尚未复核");
    const controller = new AbortController(),
      other = make();
    globalThis.fetch = async () => {
      calls++;
      controller.abort();
      return Response.json({ status: "clear", findings: [] });
    };
    await expect(
      auditBatch(other, config, controller.signal, () => {}),
    ).rejects.toThrow();
    expect(calls).toBe(3);
    expect(other.some((q) => q.audit)).toBe(false);
  } finally {
    globalThis.fetch = original;
  }
});
