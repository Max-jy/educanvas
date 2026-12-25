import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";

const offline = test.extend({
  baseURL: async ({}, use) => {
    const app = spawn(process.execPath, ["server.mjs"], {
      windowsHide: true,
      env: {
        ...process.env,
        DATA_DIR: mkdtempSync(join(tmpdir(), "ink-offline-")),
        PORT: "4196",
        AI_BASE_URL: "",
        AI_MODEL: "",
        AI_API_KEY: "",
      },
    });
    try {
      await new Promise((resolve, reject) => {
        app.stdout.once("data", resolve);
        app.once("error", reject);
        app.once("exit", () => reject(Error("临时白板未启动")));
      });
      await use("http://127.0.0.1:4196");
    } finally {
      app.kill();
    }
  },
});
async function pen(p, points) {
  await p.mouse.move(...points[0]);
  await p.mouse.down();
  for (const [x, y] of points.slice(1)) await p.mouse.move(x, y, { steps: 7 });
  await p.mouse.up();
}
async function board(request, root = "") {
  const {
    current: { doc },
  } = await (await request.get(root + "/api/state")).json();
  return doc.pages.find((v) => v.id === doc.active).items;
}
const btn = (page, name) =>
  page.getByRole("button", { name, exact: true }).first();
async function select(p, shape, lasso = false) {
  await p.keyboard.press("s");
  if (lasso) await btn(p, "套索").click();
  await pen(p, shape);
  expect(
    await p.locator(".clip-tools button").evaluateAll((buttons) =>
      buttons.every((b) => b.scrollWidth <= b.clientWidth + 1),
    ),
  ).toBe(true);
  await btn(p, "规整化").click();
}
offline(
  "套索多笔规整成单个直角三角形，排除圈外笔迹和跨界笔迹，支持撤销与重做",
  async ({ page: p, request }) => {
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("/");
    await p.getByTestId("新增空白页").click();
    await pen(p, [
      [255, 286],
      [247, 366],
      [252, 467],
    ]);
    await pen(p, [
      [241, 468],
      [326, 473],
      [429, 464],
    ]);
    await pen(p, [
      [431, 468],
      [340, 371],
      [253, 289],
    ]);
    await pen(p, [
      [402, 273],
      [433, 288],
    ]);
    await pen(p, [
      [177, 393],
      [222, 388],
    ]);
    await select(
      p,
      [
        [207, 239],
        [277, 239],
        [484, 457],
        [479, 516],
        [204, 512],
        [207, 239],
      ],
      true,
    );
    const dialog = p.getByRole("dialog", { name: "笔迹规整化" });
    await expect(dialog).toContainText("3 笔");
    await expect(btn(p, "直角三角形")).toHaveAttribute("aria-pressed", "true");
    await dialog.screenshot({ path: "test-results/ink-triangle.png" });
    await btn(p, "应用规整").click();
    await expect
      .poll(async () => (await board(request)).map((i) => i.type))
      .toEqual(["triangle", "pen", "pen"]);
    const [t, ...outside] = await board(request);
    expect(t.rightAngle).toBe(true);
    const [a, b, c] = t.pts;
    expect(
      (b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1]),
    ).toBeCloseTo(0, 6);
    await p.keyboard.press("Control+z");
    await expect
      .poll(async () => (await board(request)).map((i) => i.type))
      .toEqual(Array(5).fill("pen"));
    expect((await board(request)).slice(-2)).toEqual(outside);
    await p.keyboard.press("Control+y");
    await expect.poll(async () => (await board(request))[0]?.id).toBe(t.id);
    await p.reload();
    await expect(p.locator(".stage canvas")).toBeVisible();
    expect(errors).toEqual([]);
  },
);
offline(
  "离线基础算式预览和修改，取消不改动白板",
  async ({ page: p, request }) => {
    await p.goto("/");
    await p.getByTestId("新增空白页").click();
    for (const line of [
      [
        [225, 287],
        [223, 365],
      ],
      [
        [260, 320],
        [312, 321],
      ],
      [
        [287, 294],
        [286, 350],
      ],
      [
        [348, 282],
        [349, 366],
      ],
      [
        [388, 305],
        [459, 305],
      ],
      [
        [389, 339],
        [460, 340],
      ],
    ])
      await pen(p, line);
    await select(p, [
      [195, 250],
      [504, 390],
    ]);
    const editor = p.getByLabel("规整公式 LaTeX");
    await expect(editor).toHaveValue("1+1=");
    await editor.fill("\\frac{1}{2}+\\sqrt{x}");
    await expect(p.locator(".tidy-tex .mfrac")).toBeVisible();
    await editor.fill("\\wrongcmd");
    await expect(btn(p, "应用规整")).toBeDisabled();
    await p.keyboard.press("Escape");
    await expect(p.locator(".tidy-dialog")).toHaveCount(0);
    await expect.poll(async () => (await board(request)).length).toBe(6);
  },
);
test("圈选识图只发送完整笔迹，支持公式修正、识别失败和取消，替换保留公式源码", async ({
  page: p,
  request,
}) => {
  test.setTimeout(55000);
  const root = "http://127.0.0.1:4198",
    requests = [];
  let output = "unknown";
  const fake = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    requests.push(JSON.parse(raw));
    if (output === "hang") return;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: output } }] }));
  });
  await new Promise((ok) => fake.listen(4199, "127.0.0.1", ok));
  const app = spawn(process.execPath, ["server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      DATA_DIR: mkdtempSync(join(tmpdir(), "inktest-")),
      PORT: "4198",
      AI_BASE_URL: "http://127.0.0.1:4199/v1",
      AI_MODEL: "vision-test",
      AI_API_KEY: "",
    },
  });
  try {
    await new Promise((ok, fail) => {
      app.stdout.once("data", ok);
      app.once("error", fail);
    });
    await p.goto(root);
    await p.getByTestId("新增空白页").click();
    await pen(p, [
      [212, 312],
      [237, 340],
      [276, 260],
      [404, 264],
    ]);
    await pen(p, [
      [289, 285],
      [349, 337],
    ]);
    await pen(p, [
      [298, 337],
      [338, 287],
    ]);
    await select(p, [
      [195, 237],
      [444, 378],
    ]);
    await expect(p.getByLabel("规整公式 LaTeX")).toHaveValue("\\sqrt{x}");
    const read = async () => {
      await btn(p, "AI 识别").click();
      await expect(p.locator(".ui-confirm")).toContainText("vision-test");
      await p.locator(".ui-ok").click();
    };
    await btn(p, "AI 识别").click();
    await p.locator(".ui-cancel").click();
    expect(requests).toHaveLength(0);
    await read();
    await expect(p.locator(".tidy-dialog [role=alert]")).toContainText("辨认");
    expect(requests[0].messages[1].content).toEqual([
      {
        type: "image_url",
        image_url: {
          url: await p.getByAltText("选中的原笔迹").getAttribute("src"),
        },
      },
    ]);
    output = "right";
    await read();
    await expect(btn(p, "直角三角形")).toHaveAttribute("aria-pressed", "true");
    output = "hang";
    await read();
    await btn(p, "取消识别").click();
    output = "formula\n\\sqrt{x}";
    await read();
    const editor = p.getByLabel("规整公式 LaTeX");
    await expect(editor).toHaveValue("\\sqrt{x}");
    await expect(p.locator(".tidy-tex .sqrt")).toBeVisible();
    await p
      .locator(".tidy-dialog")
      .screenshot({ path: "test-results/ink-formula.png" });
    await p.setViewportSize({ width: 390, height: 844 });
    expect(
      await p
        .locator(".tidy-dialog")
        .evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThan(2);
    await editor.fill("\\sqrt{x+1}");
    await btn(p, "应用规整").click();
    await expect(p.locator(".tidy-dialog")).toHaveCount(0, { timeout: 10000 });
    await expect
      .poll(async () => (await board(request, root))[0]?.text)
      .toBe("\\sqrt{x+1}");
    const [result] = await board(request, root);
    expect(result.type).toBe("image");
    expect(result.src).toMatch(/^\/images\//);
    expect(
      (await (await request.get(root + result.src)).body()).length,
    ).toBeGreaterThan(850);
    await p.reload();
    await expect(p.locator(".stage canvas")).toBeVisible();
  } finally {
    app.kill();
    fake.close();
    fake.closeAllConnections();
  }
});
test("本地图形与上下分式支持多笔、任意顺序和反向箭头", async () => {
  const { analyzeInk, cleanShape } = await import("../src/ink.ts");
  const { simpleExpression } = await import("../src/inkFormula.ts");
  const make = (path) => {
    const xs = path.map((p) => p[0]),
      ys = path.map((p) => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys);
    return {
      type: "pen",
      x,
      y,
      w: Math.max(...xs) - x,
      h: Math.max(...ys) - y,
      pts: path.map((p) => [p[0] - x, p[1] - y]),
      color: "#012345",
      size: 3,
    };
  };
  const oval = (r) =>
    make(
      Array.from({ length: 40 }, (_, i) => [
        100 * Math.sin((i * Math.PI) / 20),
        r * Math.cos((i * Math.PI) / 20),
      ]),
    );
  expect(analyzeInk([oval(96)]).preferred).toBe("circle");
  expect(analyzeInk([oval(60)]).preferred).toBe("ellipse");
  const arrow = [
    make([
      [30, 10],
      [5, 20],
      [30, 30],
    ]),
    make([
      [4, 20],
      [141, 21],
    ]),
  ];
  const fit = analyzeInk(arrow);
  expect(fit.preferred).toBe("arrow");
  expect(cleanShape(fit, "arrow", arrow[0])).toMatchObject({
    flip: true,
    h: 0,
    type: "arrow",
    color: "#012345",
  });
  expect(
    simpleExpression([
      make([
        [15, 5],
        [15, 22],
      ]),
      make([
        [2, 25],
        [30, 25],
      ]),
      make([
        [14, 33],
        [14, 50],
      ]),
    ]),
  ).toBe("\\frac{1}{1}");
});
