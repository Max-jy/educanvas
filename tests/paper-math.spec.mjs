import { test, expect } from "@playwright/test";
test("根式分式排版、答题卡和控件", async ({ page: p, request }) => {
  p.setDefaultTimeout(5000);
  const state = async () =>
    (await (await request.get("/api/state")).json()).current;
  const put = async (doc) =>
    expect(
      (
        await request.put("/api/state", {
          headers: { origin: "http://127.0.0.1:4197", "x-educanvas": "1" },
          data: { rev: (await state())?.rev || 0, doc },
        })
      ).ok(),
    ).toBeTruthy();
  const issues = [];
  p.on("pageerror", (e) => issues.push(e.message));
  await p.goto("/");
  await expect(p.locator(".status")).toContainText("已保存");
  const initial = await state();
  const rows = [
    [
      "若正方形的边长为 2，则它的对角线长为（　　）",
      ["√2", "2√2", "√2/2", "4"],
      "B",
      "由勾股定理可得 d = √(2² + 2²) = 2√2。",
      "二次根式 勾股定理",
    ],
    [
      "下列二次函数中，图像的开口向下的是（　　）",
      ["y=4/3x²+8/3x-4", "y=-4/3x²+8/3x+4", "y=1/3x²-2/3x-1", "y=4/3x²-8/3x-4"],
      "B",
      "二次项系数小于 0，图像开口向下。",
      "二次函数 图像与性质",
    ],
    [
      "已知 $x_1=\\frac{1}{2}$，$x_2=\\frac{3}{4}$；则 $x_1^2+x_2^2$ 的值为（　　）",
      ["5/8", "13/16", "7/8", "25/16"],
      "B",
      "计算得 $\\frac{1}{4}+\\frac{9}{16}=\\frac{13}{16}$。",
      "分数运算 乘方",
    ],
    [
      "将 7/4 除以 √2 并将分母有理化，结果为 ______。",
      null,
      "7√2/8",
      "(7/4)/√2=7√2/8。",
      "分母有理化",
    ],
    [
      "在直角三角形 ABC 中，已知两直角边的长分别为 √2 和 √3，求斜边长及三角形的面积。",
      null,
      "√5；√6/2",
      "由勾股定理，斜边长为 \\(\\sqrt{2+3}=\\sqrt{5}\\)。面积为 $\\frac{1}{2}\\times\\sqrt{2}\\times\\sqrt{3}=\\frac{\\sqrt{6}}{2}$。",
      "勾股定理 三角形面积",
    ],
    [
      "已知函数 y = x² − 5x + 8。\\n（1）用配方法求该函数的最小值；\\n（2）求其对称轴及顶点坐标。".replaceAll(
        "\\n",
        "\n",
      ),
      null,
      "最小值为 7/4；对称轴为 x=5/2，顶点为 (5/2，7/4)。",
      "配方得 y=(x-5/2)²+7/4，当 x=5/2 时，y 取得最小值 7/4。",
      "配方法 二次函数",
    ],
  ];
  const bank = rows.map(([stem, choices, answer, solution, t], i) => ({
    id: "math" + i,
    subject: "数学",
    tag: "专项练习",
    format: choices ? "单选题" : i === 3 ? "填空题" : "计算题",
    topics: t.split(" "),
    stem,
    choices: choices || undefined,
    answer,
    solution,
  }));
  const key = "paper-a";
  const doc = {
    ...initial.doc,
    name: "初中数学",
    active: "math",
    pages: [{ id: "math", items: [] }],
    bank,
    history: [],
    paper: bank.map((q) => q.id),
    exam: {
      current: key,
      papers: [
        {
          id: key,
          title: "九年级数学阶段性检测",
          subtitle: "第二学期　·　代数与几何",
          time: "45",
          fields: "班级 __________    姓名 __________    考号 __________",
          notes: "",
          layout: 0,
          seal: false,
          size: 16,
          group: true,
          entries: bank.map((q, i) => ({
            q,
            origin: q,
            space: i > 3 ? 6 : 0,
            points: i < 4 ? 5 : 15,
          })),
        },
      ],
    },
  };
  try {
    await put(doc);
    await p.setViewportSize({ width: 1720, height: 1000 });
    await p.goto("/?view=exam");
    const sheets = p.locator(".exam-sheets");
    await expect(sheets.locator(".mfrac").first()).toBeVisible();
    await expect(sheets.locator(".sqrt").first()).toBeVisible();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(250);
    await p.screenshot({ path: "test-results/formulas.png" });
    const qa = async () =>
      expect(
        await sheets
          .locator(".ep-content")
          .evaluateAll((els) =>
            els
              .map((el) => [
                el.scrollWidth - el.clientWidth,
                el.scrollHeight - el.clientHeight,
              ])
              .some(([x, y]) => x > 1 || y > 1),
          ),
      ).toBeFalsy();
    await qa();
    await p.pdf({
      path: "test-results/math-paper.pdf",
      preferCSSPageSize: true,
    });
    await p.getByText("答题卡", { exact: true }).first().click();
    await expect(p.locator(".ep-response")).toHaveCount(6);
    await expect(p.locator(".ep-answer,.ep-stem")).toHaveCount(0);
    await qa();
    await p.pdf({
      path: "test-results/math-sheet.pdf",
      preferCSSPageSize: true,
    });
    await p.getByText("教师版", { exact: true }).first().click();
    await expect(p.locator(".ep-answer")).toHaveCount(6);
    await expect(p.locator(".ep-solution .sqrt").first()).toBeVisible();
    await expect(
      p.locator(".ep-solution").nth(3).locator(".mfrac .mfrac"),
    ).toHaveCount(1);
    await qa();
    await p.pdf({ path: "test-results/math-key.pdf", preferCSSPageSize: true });
    await p.getByLabel("快速设置纸张").click();
    await expect(p.getByRole("listbox")).toBeVisible();
    await p.waitForTimeout(200);
    await p.screenshot({ path: "test-results/menus.png" });
    await p.keyboard.press("Escape");
    await expect(p.getByRole("listbox")).toHaveCount(0);
    await p.getByLabel("快速设置纸张").click();
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    await expect(p.getByLabel("快速设置纸张")).toContainText("A4 横版");
    await qa();
    await p.getByLabel("快速设置纸张").click();
    await p.getByRole("option", { name: "A4 竖版 · 单栏" }).click();
    await p.getByTestId("删除试卷").click();
    await expect(p.getByRole("alertdialog")).toBeVisible();
    await p.screenshot({ path: "test-results/confirm.png" });
    await p.keyboard.press("Escape");
    await expect(p.getByRole("alertdialog")).toHaveCount(0);
    await expect(p.locator(".ex-unit")).toHaveCount(6);
    await p.getByTestId("回到白板").click();
    await p.getByTestId("设置").hover();
    await expect(p.getByRole("tooltip")).toHaveText("设置");
    await p.getByTestId("我的题库").click();
    await expect(p.locator(".bank .math-fragment .sqrt").first()).toBeVisible();
    await p.getByText("添加到白板", { exact: true }).first().click();
    await expect(
      p.locator(".task-node .math-fragment .sqrt").first(),
    ).toBeVisible();
    await p.locator(".task-node .answer-bar").click();
    await p.locator("header .title").click();
    const download = p.waitForEvent("download", { timeout: 14000 });
    await p.getByText("导出本页 PNG").click();
    await (await download).saveAs("test-results/card-png.png");
    await expect(p.locator(".status")).toContainText("已保存");
    expect(issues).toEqual([]);
  } finally {
    await put(initial.doc);
  }
});
