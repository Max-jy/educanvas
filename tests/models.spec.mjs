import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("用户模型设置、测试、重启、换地址和删除", async ({ page: p, request }) => {
  const baseURL = "http://127.0.0.1:4195",
    base = "http://127.0.0.1:4196/v1";
  const dir = mkdtempSync(join(tmpdir(), "edu-secrets-"));
  const calls = [];
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const msg = body ? JSON.parse(body) : null;
    calls.push({ url: req.url, key: req.headers.authorization, msg });
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        msg
          ? {
              choices: [
                {
                  message: {
                    content:
                      msg.messages.length === 1
                        ? "OK"
                        : JSON.stringify([
                            {
                              stem: "新模型试题",
                              answer: "1",
                              solution: "2-1=1",
                            },
                          ]),
                  },
                },
              ],
            }
          : { data: [{ id: "edu-test" }] },
      ),
    );
  });
  await new Promise((ok) => provider.listen(4196, "127.0.0.1", ok));
  let svc;
  async function start() {
    svc = spawn(process.execPath, ["server.mjs"], {
      windowsHide: true,
      env: {
        ...process.env,
        PORT: "4195",
        DATA_DIR: dir,
        AI_BASE_URL: "",
        AI_MODEL: "",
        AI_API_KEY: "",
      },
    });
    await new Promise((ok, fail) => {
      svc.stdout.once("data", ok);
      svc.once("error", fail);
    });
  }
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const post = async (data) =>
    request.post(baseURL + "/api/models", {
      data,
      headers: { origin: baseURL, "x-educanvas": "1" },
    });
  try {
    await start();
    await p.goto(baseURL);
    await p.getByTestId("设置").click();
    await p.screenshot({ path: "test-results/models.png" });
    await p.getByPlaceholder("可选，便于区分").fill("校内模型");
    await p
      .getByPlaceholder("https://example.com/v1")
      .fill(base + "/chat/completions");
    await p.locator("#apiKey").fill("secret-for-testing");
    await click("获取模型列表");
    await expect(p.locator(".model-ok")).toContainText("已获取");
    await p.locator("#modelId").click();
    await expect(p.getByRole("option")).toHaveCount(1);
    await p.keyboard.press("Escape");
    await p.locator("#modelId").fill("edu-test");
    await p
      .locator('input[placeholder="留空使用出题模型"]')
      .fill("vision-test");
    await click("测试连接");
    await expect(p.locator(".model-ok")).toContainText("文字连接成功");
    await click("测试识图");
    await expect(p.locator(".model-alert")).toContainText("未正确识别");
    expect(calls.at(-1).msg.model).toBe("vision-test");
    expect(calls.at(-1).msg.messages[0].content[1].image_url.url).toMatch(
      /^data:image/,
    );
    await click("保存并启用");
    await expect(p.locator(".model-name")).toContainText("edu-test");
    expect(calls[0].url).toBe("/v1/models");
    expect(calls[1].url).toBe("/v1/chat/completions");
    expect(calls[1].key).toBe("Bearer secret-for-testing");
    expect(readFileSync(join(dir, "models.dpapi"), "utf8")).not.toContain(
      "secret-for-testing",
    );
    expect(
      await (await request.get(baseURL + "/api/state")).text(),
    ).not.toContain("secret-for-testing");
    await new Promise((ok) => {
      svc.once("exit", ok);
      svc.kill();
    });
    await start();
    await p.reload();
    await expect(p.locator(".model-name")).toContainText("edu-test");
    await click("手动输入");
    await p.locator(".source").fill("一道减法题");
    await click("生成题目");
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(p.locator(".task-node").getByText("新模型试题")).toBeVisible();
    await expect(p.locator("article").getByText("新模型试题")).toBeVisible();
    expect(calls.at(-1).key).toBe("Bearer secret-for-testing");
    const { ai } = await (await request.get(baseURL + "/api/models")).json();
    const before = calls.length;
    const stale = await post({
      action: "test",
      revision: ai.revision,
      id: ai.active,
      base: base + "/other",
      keepKey: true,
      model: "change",
    });
    expect(stale.status()).toBe(400);
    expect(calls.length).toBe(before);
    await p.getByTestId("设置").click();
    await expect(p.locator("#apiKey")).toHaveValue("");
    await p.locator(".model-footer .danger").click();
    await p.locator(".ui-dialog .ui-ok").click();
    await expect(p.locator(".sheet")).toHaveCount(0);
    expect(
      (await (await request.get(baseURL + "/api/models")).json()).ai.active,
    ).toBe("");
  } finally {
    svc?.kill();
    provider.closeAllConnections();
    provider.close();
  }
});
