import { drawingBrief, readDrawingPlan } from "../image-plan.mjs";
import { imageRoute } from "../src/imageRoute.mjs";
import { drawImage, checkImageConnection } from "../illustrations.mjs";
const nativePath = "/api/v1/services/aigc/multimodal-generation/generation";
const tokenBase =
  "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1";
import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("独立生图配置、审核替换、编号、题库和卷面", async ({
  page: p,
  request,
}) => {
  test.setTimeout(60000);
  const baseURL = "http://127.0.0.1:4195",
    base = "http://127.0.0.1:4196/v1";
  const dir = mkdtempSync(join(tmpdir(), "edu-images-"));
  const png = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 660;
    c.height = 480;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#5147aa";
    ctx.lineWidth = 3;
    ctx.strokeRect(126, 88, 382, 280);
    ctx.font = "24px Arial";
    ctx.fillStyle = "#5147aa";
    ctx.fillText("TEST", 300, 310);
    return c.toDataURL().split(",")[1];
  });
  const calls = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let mode = "base64",
    imgKey;
  const probes = [];
  const provider = createServer(async (req, res) => {
    if (req.method === "GET" && req.url.endsWith("/models")) {
      probes.push({ path: req.url, key: req.headers.authorization });
      res.setHeader("Content-Type", "application/json");
      if (mode === "refused") res.statusCode = 403;
      if (mode === "absent") res.statusCode = 404;
      res.end(
        JSON.stringify({
          data: [{ id: "test-illustrator" }, { id: "wan2.7-image" }],
        }),
      );
      return;
    }
    if (req.url === "/asset.png") {
      imgKey = req.headers.authorization || null;
      res.end(Buffer.from(png, "base64"));
      return;
    }
    let text = "";
    for await (const chunk of req) text += chunk;
    calls.push({
      path: req.url,
      key: req.headers.authorization,
      body: JSON.parse(text),
    });
    res.setHeader("Content-Type", "application/json");
    if (mode === "hang") return;
    if (req.url === "/v1/chat/completions") {
      const plan = {
        prompt:
          "人体心脏的正面剖视图。四腔轮廓清楚，画面右侧显示厚壁心室，画面左侧显示薄壁心室，箭头表示血流方向。",
        labels: [
          { text: "甲", target: "画面右侧偏下的心室", x: 65, y: 63 },
          { text: "乙", target: "画面左侧偏下的心室", x: 35, y: 65 },
        ],
        note: "请核对两个心室与血管的连接。",
      };
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  mode === "badplan"
                    ? "broken"
                    : "```json\n" + JSON.stringify(plan) + "\n```",
              },
            },
          ],
        }),
      );
      return;
    }
    if (req.url === nativePath) {
      if (mode === "denied") {
        res.statusCode = 401;
        res.end(
          JSON.stringify({
            code: "InvalidApiKey",
            message: "mock-private-message",
          }),
        );
      } else
        res.end(
          JSON.stringify({
            output: {
              choices: [
                {
                  message: {
                    content: [
                      { text: "test" },
                      { image: "/asset.png", type: "image" },
                    ],
                  },
                },
              ],
            },
          }),
        );
      return;
    }
    res.end(
      JSON.stringify({
        data: [
          mode === "url"
            ? { url: "/asset.png" }
            : { b64_json: mode === "base64" ? png : "invalid" },
        ],
      }),
    );
  });
  await new Promise((ok) => provider.listen(4196, "127.0.0.1", ok));
  const svc = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: "4195",
      DATA_DIR: dir,
      AI_MODEL: "",
      AI_BASE_URL: "",
      AI_API_KEY: "",
    },
  });
  const btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const confirm = () => p.locator(".ui-ok").click();
  const state = async () =>
    (await (await request.get(baseURL + "/api/state")).json()).ai;
  const post = (path, data) =>
    request.post(baseURL + "/api/" + path, {
      data,
      headers: { origin: baseURL, "x-educanvas": "1" },
    });
  try {
    await new Promise((ok, fail) => {
      svc.stdout.once("data", ok);
      svc.once("error", fail);
    });
    const before = await state();
    await p.goto(baseURL);
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
    await p.getByLabel("生图服务地址").fill(base + "/images/generations");
    await p.locator("#image-key").fill("test-only-paint-secret");
    await p.getByLabel("生图模型 ID").fill("test-illustrator");
    await btn("测试连接").click();
    await expect(p.locator(".ui-dialog")).toContainText(base + "/models");
    await confirm();
    await expect(p.locator(".im-result")).toContainText("未生成图片");
    expect(probes[0]).toEqual({
      path: "/v1/models",
      key: "Bearer test-only-paint-secret",
    });
    expect(calls).toHaveLength(0);
    await p.getByLabel("生图模型 ID").fill("not-listed");
    await expect(p.locator(".im-result")).toHaveCount(0);
    await btn("测试连接").click();
    await confirm();
    await expect(p.locator(".im-result")).toContainText("没有找到");
    mode = "refused";
    await btn("测试连接").click();
    await confirm();
    await expect(p.locator(".image-config .model-alert")).toContainText("403");
    mode = "absent";
    await btn("测试连接").click();
    await confirm();
    await expect(p.locator(".im-result")).toContainText("404");
    expect(calls).toHaveLength(0);
    mode = "base64";
    await p.getByLabel("生图模型 ID").fill("test-illustrator");
    await btn("测试生图").click();
    await confirm();
    await expect(p.locator(".im-sample img")).toBeVisible();
    expect(calls[0].path).toBe("/v1/images/generations");
    expect(calls[0].key).toBe("Bearer test-only-paint-secret");
    expect(calls[0].body.prompt).toContain("三棱镜");
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    const info = await state();
    expect(info.active).toEqual(before.active);
    expect(info.image).toMatchObject({
      base,
      model: "test-illustrator",
      hasKey: true,
    });
    expect(JSON.stringify(info)).not.toContain("test-only-paint-secret");
    expect(readFileSync(join(dir, "models.dpapi"), "utf8")).not.toContain(
      "test-only-paint-secret",
    );
    expect(
      (
        await post("illustrate", { revision: before.revision, prompt: "stale" })
      ).status(),
    ).toBe(409);
    expect(
      (
        await post("models", {
          revision: info.revision,
          action: "imageSave",
          model: "test-illustrator",
          base: base + "/other",
          keepKey: true,
        })
      ).ok(),
    ).toBe(false);
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
    await expect(p.locator("#image-key")).toHaveValue("");
    await p
      .locator(".sheet.settings")
      .screenshot({ path: "test-results/image-settings.png" });
    await p.goto(baseURL + "/?view=intake");
    await p
      .getByLabel("录入题干")
      .fill("观察人体心脏剖面图，写出图中编号 1 所指结构的名称。");
    await p.getByLabel("录入答案").fill("答案不外发");
    await p.getByLabel("录入解析").fill("解析不外发");
    await p.locator(".figure-edit .im-launch").click();
    await expect(p.getByLabel("绘图要求")).toHaveValue(/心脏/);
    await btn("彩色示意图").click();
    await p
      .locator(".im-window")
      .screenshot({ path: "test-results/ai-paint.png" });
    await btn("生成预览").click();
    await p.locator(".ui-cancel").click();
    expect(calls.length).toBe(1);
    mode = "url";
    await btn("生成预览").click();
    await confirm();
    const canvas = p.locator(".im-paper canvas");
    await expect(canvas).toBeVisible();
    expect(imgKey).toBeNull();
    expect(calls[1].body).toMatchObject({ model: "test-illustrator", n: 1 });
    expect(calls[1].body.prompt).toContain("心脏");
    expect(calls[1].body.prompt).not.toContain("不外发");
    expect(calls[1].key).toBe("Bearer test-only-paint-secret");
    expect(readdirSync(join(dir, "images"))).toHaveLength(0);
    const firstSize = await canvas.boundingBox();
    await btn("放大题图").click();
    expect((await canvas.boundingBox()).width).toBeGreaterThan(
      firstSize.width * 1.4,
    );
    await canvas.click();
    await btn("还原预览比例").click();
    expect(
      await canvas.evaluate((c) => {
        const area = c
          .getContext("2d")
          .getImageData(c.width / 2 - 8, c.height / 2 - 8, 16, 16);
        return area.data.some((value, i) => i % 4 === 0 && value < 80);
      }),
    ).toBe(true);
    await p.setViewportSize({ width: 390, height: 844 });
    expect(
      await p
        .locator(".im-window")
        .evaluate((n) => n.scrollWidth - n.clientWidth),
    ).toBeLessThanOrEqual(1);
    await p.setViewportSize({ width: 1440, height: 900 });
    await expect(p.locator(".im-caption")).toContainText("编号 2");
    await btn("撤销编号").click();
    await expect(p.locator(".im-caption")).toContainText("编号 1");
    await canvas.click();
    mode = "fail";
    await btn("重新生成").click();
    await confirm();
    await expect(p.locator(".im-window .model-alert")).toBeVisible();
    await expect(p.locator(".im-caption")).toContainText("编号 2");
    await expect(btn("使用此图")).toBeDisabled();
    await p.getByLabel("已核对图与题干").check();
    await btn("使用此图").click();
    await expect(p.locator(".in-paper img.ai-picture")).toHaveAttribute(
      "src",
      /^\/images\//,
    );
    const src = await p.locator(".in-paper img").getAttribute("src");
    await btn("入库并上板").click();
    await confirm();
    const card = p.locator(".task-node").first();
    await expect(card.locator("img.ai-picture")).toHaveAttribute("src", src);
    expect(
      await card
        .locator(".node-tools")
        .evaluate((n) => n.scrollWidth - n.clientWidth),
    ).toBeLessThanOrEqual(1);
    await card.locator(".im-launch").click();
    mode = "hang";
    await btn("生成预览").click();
    await confirm();
    await expect.poll(() => calls.length).toBe(4);
    await btn("取消生成").click();
    await expect(btn("生成预览")).toBeEnabled();
    await btn("关闭生图").click();
    await expect(card.locator("img")).toHaveAttribute("src", src);
    mode = "base64";
    await card.locator(".im-launch").click();
    await btn("生成预览").click();
    await confirm();
    await p.getByLabel("已核对图与题干").check();
    await btn("替换原图").click();
    await expect(card.locator("img")).not.toHaveAttribute("src", src);
    const replaced = await card.locator("img").getAttribute("src");
    await card.getByTestId("加入试卷").click();
    await p.getByTestId("组卷工作台").click();
    await expect(
      p.locator(".print img.ep-figure.ai-picture").first(),
    ).toHaveAttribute("src", replaced);
    await p.getByTestId("回到白板").click();
    await expect(p.locator(".status")).toContainText("已保存");
    await p.reload();
    await expect(card.locator("img")).toHaveAttribute("src", replaced);
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
    await btn("删除配置").click();
    await confirm();
    await expect(p.locator(".settings")).toHaveCount(0);
    expect((await state()).image).toBeNull();
    await card.locator(".im-launch").click();
    await expect(p.locator(".im-cover .image-config")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(card.locator("img")).toHaveAttribute("src", replaced);
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
    const endpoint = p.getByLabel("生图服务地址");
    await endpoint.fill(tokenBase);
    await p.getByLabel("生图模型 ID").fill("wan2.7-image");
    await expect(p.locator(".image-config [role=note]")).toContainText(
      "Token Plan",
    );
    await expect(btn("测试生图")).toBeDisabled();
    await btn("Token Plan · 北京").click();
    await expect(endpoint).toHaveValue(tokenBase);
    await p.locator("#image-key").fill("sk-sp-test-fixture");
    await expect(btn("测试生图")).toBeEnabled();
    await expect(btn("测试连接")).toBeEnabled();
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    expect((await state()).image).toMatchObject({
      base: tokenBase,
      hasKey: true,
      model: "wan2.7-image",
    });
    await p.getByTestId("设置").click();
    await p.locator(".im-nav").click();
    await expect(p.locator("#image-key")).toHaveValue("");
    await expect(btn("测试连接")).toBeEnabled();
    await p
      .locator(".sheet.settings")
      .screenshot({ path: "test-results/image-connection.png" });
    await p.setViewportSize({ width: 390, height: 844 });
    expect(
      await p
        .locator(".sheet.settings")
        .evaluate((n) => n.scrollWidth - n.clientWidth),
    ).toBeLessThanOrEqual(1);
    await p.setViewportSize({ width: 1440, height: 900 });
    await btn("百炼万相 2.7 · 北京").click();
    await expect(endpoint).toHaveValue("https://dashscope.aliyuncs.com");
    await expect(p.getByLabel("返回格式")).toHaveValue("图片链接 · 自动下载");
    await expect(btn("测试生图")).toBeDisabled();
    await p
      .locator(".sheet.settings")
      .screenshot({ path: "test-results/wan-settings.png" });
    const local = new URL(base).origin + nativePath;
    await endpoint.fill(local);
    await p.locator("#image-key").fill("test-dashscope");
    await btn("测试连接").click();
    await confirm();
    await expect(p.locator(".im-result")).toContainText("连接成功");
    expect(probes.at(-1).path).toBe("/compatible-mode/v1/models");
    await btn("测试生图").click();
    await expect(p.locator(".ui-dialog")).toContainText(local);
    await confirm();
    await expect(p.locator(".im-sample img")).toBeVisible();
    const call = calls.at(-1);
    expect(call.path).toBe(nativePath);
    expect(call.body).toEqual({
      model: "wan2.7-image",
      input: {
        messages: [
          {
            role: "user",
            content: [{ text: expect.stringContaining("三棱镜") }],
          },
        ],
      },
      parameters: { size: "1024*1024", n: 1 },
    });
    expect(call.key).toEqual("Bearer test-dashscope");
    expect(imgKey).toBeNull();
    mode = "denied";
    await btn("测试生图").click();
    await confirm();
    await expect(p.locator(".image-config .model-alert")).toContainText(
      "InvalidApiKey",
    );
    await expect(p.locator(".image-config")).not.toContainText(
      "mock-private-message",
    );
    await btn("保存并启用").click();
    await expect(p.locator(".settings")).toHaveCount(0);
    mode = "base64";
    const wan = await state();
    const actual = await post("illustrate", {
      revision: wan.revision,
      prompt: "测试正式生成路径",
    });
    expect(actual.ok()).toBeTruthy();
    expect((await actual.json()).image).toContain("data:image/png");
    expect(calls.at(-1).body.input.messages[0].content).toEqual([
      { text: "测试正式生成路径" },
    ]);
    const saved = await post("models", {
      action: "save",
      revision: wan.revision,
      base,
      model: "text-planner",
      key: "test-text-only",
    });
    expect(saved.ok()).toBeTruthy();
    await p.goto(baseURL + "/?view=intake");
    await p
      .getByLabel("录入题干")
      .fill(
        "如图，人体心脏剖面图中甲、乙表示的结构分别是什么？请用箭头表示血流方向。",
      );
    await p.getByLabel("录入答案").fill("答案不外发");
    await p.getByLabel("录入解析").fill("解析不外发");
    await p.locator(".figure-edit .im-launch").click();
    const previousCount = calls.length;
    await btn("AI 生成绘图要求").click();
    await expect(p.locator(".ui-dialog")).toContainText("text-planner");
    await p.locator(".ui-cancel").click();
    expect(calls.length).toBe(previousCount);
    await btn("AI 生成绘图要求").click();
    await confirm();
    await expect(p.getByLabel("绘图要求")).toHaveValue(/正面剖视图/);
    expect(calls.length).toBe(previousCount + 1);
    expect(calls.at(-1).key).toBe("Bearer test-text-only");
    expect(calls.at(-1).body.model).toBe("text-planner");
    expect(JSON.stringify(calls.at(-1).body)).not.toContain("不外发");
    await expect(p.getByLabel("标注文字 1")).toHaveValue("甲");
    await expect(p.getByLabel("标注文字 2")).toHaveValue("乙");
    await p
      .locator(".im-window")
      .screenshot({ path: "test-results/ai-description.png" });
    await p.getByLabel("题干条件").fill("心脏正面图，箭头从下向上");
    mode = "badplan";
    await btn("AI 再优化").click();
    await confirm();
    await expect(p.locator(".im-controls .model-alert")).toContainText("格式");
    await expect(p.getByLabel("绘图要求")).toHaveValue(/正面剖视图/);
    mode = "base64";
    await btn("生成预览").click();
    await confirm();
    await expect(canvas).toBeVisible();
    const generated = calls.at(-1).body.input.messages[0].content[0].text;
    expect(generated).toContain("正面剖视图");
    expect(generated).toContain("65%,63%");
    expect(generated).toContain("箭头从下向上");
    expect(generated).not.toContain("分别是什么");
    expect(generated).not.toContain("不外发");
    const count = calls.length;
    const pixels = () => canvas.evaluate((c) => c.toDataURL());
    await p
      .locator(".im-window")
      .screenshot({ path: "test-results/plan-mock.png" });
    const originalImage = await pixels();
    await p.getByLabel("已核对图与题干").check();
    await btn("调整标注位置 1").click();
    await canvas.click();
    await expect(btn("使用此图")).toBeDisabled();
    expect(await pixels()).not.toBe(originalImage);
    await p.getByLabel("标注文字 1").fill("A");
    await btn("移除标注 2").click();
    await btn("添加标注").click();
    await canvas.click({ position: { x: 80, y: 110 } });
    await p.getByLabel("标注文字 2").fill("B");
    await p.setViewportSize({ width: 390, height: 844 });
    expect(
      await p
        .locator(".im-window")
        .evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(1);
    await p.setViewportSize({ width: 1440, height: 900 });
    const annotated = await pixels();
    await p.getByLabel("无标注底图").check();
    expect(await pixels()).not.toBe(annotated);
    await p.getByLabel("无标注底图").uncheck();
    await p.getByLabel("已核对图与题干").check();
    await btn("使用此图").click();
    await expect(p.locator(".in-paper img.ai-picture")).toBeVisible();
    expect(calls.length).toBe(count);
    expect(errors).toEqual([]);
  } finally {
    svc.kill();
    provider.close();
    provider.closeAllConnections();
  }
});
test("万相接口按域名匹配，测试连接和生成图片分别访问相应接口", async () => {
  const workspace = "https://example.cn-beijing.maas.aliyuncs.com";
  for (const origin of [workspace, "https://dashscope.aliyuncs.com"]) {
    for (const suffix of ["", "/api/v1/", "/compatible-mode/v1", nativePath]) {
      expect(imageRoute(origin + suffix, "wan2.7-image")).toMatchObject({
        native: true,
        issue: "",
        url: origin + nativePath,
      });
    }
  }
  expect(imageRoute("https://other.example/v1", "wan2.7-image").native).toBe(
    false,
  );
  expect(imageRoute(workspace, "wan2.7-image", "sk-sp-example")).toMatchObject({
    issue: expect.stringContaining("Token Plan"),
  });
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, method: opts.method, body: opts.body });
    if (opts.method === "GET")
      return Response.json({ data: [{ id: "wan2.7-image" }] });
    return Response.json({
      output: {
        choices: [
          {
            message: {
              content: [{ image: "data:image/png;base64,iVBORw0KGgo=" }],
            },
          },
        ],
      },
    });
  };
  try {
    const cfg = {
      base: tokenBase,
      model: "wan2.7-image",
      key: "sk-sp-test-fixture",
      size: "1536x1024",
    };
    expect((await checkImageConnection(cfg)).state).toBe("listed");
    expect(calls).toEqual([
      { url: tokenBase + "/models", method: "GET", body: undefined },
    ]);
    expect((await drawImage(cfg, "mock")).image).toContain("data:image/png");
    expect(calls[1].url).toBe(new URL(tokenBase).origin + nativePath);
    expect(JSON.parse(calls[1].body)).toMatchObject({
      model: cfg.model,
      parameters: { n: 1, size: "1536*1024" },
    });
  } finally {
    globalThis.fetch = original;
  }
});
test("心脏结构题保留题干代号并剔除作答性标注", () => {
  const context = drawingBrief({ source: "心脏图中甲、乙所指的结构是什么？" });
  const plan = readDrawingPlan(
    {
      prompt: "画四个心腔。瓣膜作用是防止血液逆流。",
      labels: [
        { text: "甲", x: "65%", y: 50 },
        { text: "左心室", x: 33, y: 50 },
        { text: "防止逆流", x: -1, y: 0 },
      ],
    },
    context,
  );
  expect(plan.labels.map((t) => t.text)).toEqual(["甲", "乙"]);
  expect(plan.prompt).not.toContain("逆流");
  expect(plan.note).toContain("核对指向");
});
