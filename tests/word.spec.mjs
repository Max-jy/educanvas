import { test, expect } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
const title = "九年级数学阶段性检测";
function data(long = false) {
  const bank = [
    {
      stem: "计算 $\\frac{\\sqrt{12}}{2}$ 的结果是（　　）",
      choices: ["√2", "√3", "2√3", "3"],
      answer: "B",
      solution: "由 √12 = 2√3，得原式等于 √3。",
    },
    {
      stem: "函数 $y=2(x-1)^2-4$ 的顶点坐标是（　　）",
      choices: ["(1, 4)", "(−1, 4)", "(1, −4)", "(−1, −4)"],
      answer: "C",
      solution: "由顶点式直接得到 (1, −4)。",
    },
    {
      stem: "已知 $x_1=\\frac{1}{2}$，$x_2=\\frac{3}{4}$，求 $x_1^2+x_2^2$ 的值。",
      answer: "13/16",
      solution: "代入可得 $\\frac{1}{4}+\\frac{9}{16}=\\frac{13}{16}$。",
    },
    {
      stem: "如图，在三角形 ABC 中，∠C=90°，AC=3 cm，BC=4 cm，求斜边 AB 的长度。",
      answer: "5 cm",
      solution: "由勾股定理，$AB=\\sqrt{3^2+4^2}=5$（cm）。",
      figure: {
        type: "namedTriangle",
        vertices: "CAB",
        base: 3,
        side: 4,
        unit: "cm",
      },
    },
    ...(long
      ? [
          {
            stem:
              "段落测试 $\\frac{2}{3}$ 和文字部分，".repeat(140) + "最后一句。",
            answer: "样例",
            solution: "长题分页。",
          },
        ]
      : []),
  ].map((q, i) => ({
    ...q,
    id: "q" + i,
    tag: "数学",
    format: q.choices ? "单选题" : "解答题",
  }));
  const entries = bank.map((q, i) => ({
    origin: q,
    q,
    points: i < 2 ? 5 : 10,
    space: i < 2 ? 0 : long && i === 4 ? 40 : 3,
  }));
  const paper = {
    entries,
    id: "doc",
    title,
    subtitle: "代数与几何",
    time: "30",
    fields:
      "学校 __________　班级 __________　姓名 __________　学号 __________",
    notes: "请写出必要的推理、计算过程。",
    layout: 0,
    seal: true,
    size: 15,
    group: true,
  };
  return {
    rev: 1,
    doc: {
      name: "试卷测试",
      bank,
      paper: bank.map((q) => q.id),
      exam: { current: "doc", papers: [paper] },
      pages: [{ id: "a", items: [] }],
      active: "a",
      grid: "dots",
      history: [],
    },
  };
}
async function start(p, long = false, layout = 0, image) {
  let cur = data(long);
  cur.doc.exam.papers[0].layout = layout;
  if (image) cur.doc.bank[3].figure = image;
  await p.route("**/api/state", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          current: cur,
          ai: { profiles: [], active: "", revision: "test" },
        },
      });
    cur = route.request().postDataJSON();
    cur.rev++;
    return route.fulfill({ json: { rev: cur.rev } });
  });
  await p.goto("/?view=exam");
  await expect(p.locator(".ep-title")).toContainText(title);
  await p.evaluate(() => document.fonts.ready);
}
const btn = (p, name) => p.getByRole("button", { name, exact: true }).first();
async function output(p, name, file) {
  const downloading = p.waitForEvent("download", { timeout: 6500 });
  await btn(p, "导出 Word " + name).click();
  const d = await downloading;
  expect(d.suggestedFilename()).toBe(title + "-" + name + ".docx");
  const path = "test-results/" + file + ".docx";
  await d.saveAs(path);
  const pkg = unzipSync(readFileSync(path));
  const parts = Object.keys(pkg)
    .filter((k) => /\.(?:xml|rels)$/.test(k))
    .map((k) => strFromU8(pkg[k]));
  expect(
    await p.evaluate(
      (parts) =>
        parts.every(
          (s) =>
            !new DOMParser()
              .parseFromString(s, "application/xml")
              .querySelector("parsererror"),
        ),
      parts,
    ),
  ).toBeTruthy();
  expect(strFromU8(pkg["word/footer1.xml"])).toContain("NUMPAGES");
  return { pkg, xml: strFromU8(pkg["word/document.xml"]), all: parts.join("") };
}
async function checkFigure(p, beside = true) {
  const image = p.locator(".ep-figure");
  await expect(image).toHaveCount(1);
  const bounds = await image.evaluate((img) => {
    const question = img.closest(".ep-question");
    const stem = question.querySelector(".ep-stem").getBoundingClientRect();
    const pic = img.getBoundingClientRect();
    return {
      gap: question.getBoundingClientRect().right - pic.right,
      beside: stem.right <= pic.left && Math.abs(stem.top - pic.top) < 2,
      below: stem.bottom <= pic.top,
      position: getComputedStyle(img).objectPosition,
    };
  });
  expect(bounds.gap).toBeGreaterThanOrEqual(0);
  expect(bounds.gap).toBeLessThan(6);
  expect(bounds.beside).toBe(beside);
  expect(bounds.below).toBe(!beside);
  expect(bounds.position).toMatch(/^100%/);
}
function checkWordFigure(xml, beside = true) {
  const para = xml
    .match(/<w:p>.*?<\/w:p>/g)
    .find((s) => s.includes("<w:drawing>"));
  expect(para).toContain('<w:jc w:val="right"/>');
  const tables = xml.match(/<w:tbl>.*?<\/w:tbl>/g) || [];
  expect(
    tables.some((t) => t.includes("求斜边") && t.includes("<w:drawing>")),
  ).toBe(beside);
}
test("导出学生、教师、答题卡三版原生公式和嵌入图，无答案泄露", async ({
  page: p,
}) => {
  await start(p);
  await checkFigure(p);
  const student = await output(p, "学生版", "word-student");
  checkWordFigure(student.xml);
  expect(student.xml).toContain("<m:f>");
  expect(student.xml).toContain("<m:rad>");
  expect(student.xml).toContain("<m:sSubSup>");
  expect(student.xml).not.toContain("\\frac");
  expect(student.xml).toContain("<w:tbl>");
  expect(student.all).not.toMatch(/参考答案|由勾股定理|代入可得/);
  expect(student.pkg["word/media/question5.png"].length).toBeGreaterThan(1000);
  expect(student.pkg["word/media/seal.png"]).toBeDefined();
  await p.screenshot({ path: "test-results/word-screen.png" });
  await btn(p, "教师版").click();
  await checkFigure(p);
  const key = await output(p, "教师版", "word-key");
  checkWordFigure(key.xml);
  expect(key.xml).toContain("参考答案");
  expect(key.xml).toContain("由勾股定理");
  expect(key.pkg["word/media/seal.png"]).toBeUndefined();
  await btn(p, "答题卡").click();
  const sheet = await output(p, "答题卡", "word-sheet");
  expect(sheet.all).not.toMatch(
    /参考答案|由勾股定理|代入可得|求斜边|<m:oMath>/,
  );
  expect(sheet.xml).toContain("[ A ]");
  expect(sheet.pkg["word/media/question5.png"]).toBeUndefined();
});
test("AI 大图保留原尺寸，独占一行并靠右", async ({ page: p }) => {
  const url = "/images/1234.png";
  const png = await p.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    return canvas.toDataURL().split(",")[1];
  });
  await p.route("**" + url, (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(png, "base64"),
    }),
  );
  await start(p, false, 0, { type: "upload", url, generated: true });
  await checkFigure(p, false);
  expect(await p.locator(".ep-figure").evaluate((el) => el.offsetWidth)).toBe(
    Math.round((112 * 96) / 25.4),
  );
  const doc = await output(p, "学生版", "word-large");
  checkWordFigure(doc.xml, false);
});
test("A4 双栏的题图在题干下靠右，打印与 Word 一致", async ({ page: p }) => {
  await start(p, false, 1);
  await checkFigure(p, false);
  await p.emulateMedia({ media: "print" });
  await checkFigure(p, false);
  await p.emulateMedia({ media: "screen" });
  const doc = await output(p, "学生版", "word-narrow");
  checkWordFigure(doc.xml, false);
});
test("卷面模板、密封宽度、分栏换页、保存与长题分页", async ({ page: p }) => {
  await start(p, true);
  await btn(p, "卷面设置").click();
  await btn(p, "正式考试").click();
  await p.getByLabel("密封线位置", { exact: true }).click();
  await p.getByRole("option", { name: "距左 26 mm" }).click();
  await p.screenshot({ path: "test-results/word-layout.png" });
  await btn(p, "完成").click();
  await btn(p, "第 3 题前换页").click();
  await expect(p.locator(".app .status")).toContainText("已保存");
  await p.goto("/?view=exam");
  await expect(btn(p, "第 3 题前换页")).toHaveAttribute("aria-pressed", "true");
  expect(
    await p.locator(".ep-page").first().locator(".ep-question").count(),
  ).toBe(2);
  await expect(p.locator(".ep-continued").first()).toBeAttached();
  await expect(p.locator(".ep-blank")).toHaveCount(46);
  expect(
    await p
      .locator(".ep-content")
      .evaluateAll((nodes) =>
        nodes.every((el) => el.scrollHeight - el.clientHeight < 2),
      ),
  ).toBeTruthy();
  expect(
    await p
      .locator(".ep-stem")
      .allTextContents()
      .then((a) => a.join("")),
  ).toContain("最后一句。");
  const doc = await output(p, "学生版", "word-long");
  await checkFigure(p);
  checkWordFigure(doc.xml);
  expect(doc.xml).toContain('w:orient="landscape"');
  expect(doc.xml).toContain('<w:cols w:num="2"');
  expect(doc.xml).toContain("w:pageBreakBefore");
  expect(doc.xml).toContain("最后一句。");
  for (const width of [1720, 1440, 1366, 1280, 1100, 900, 390, 320]) {
    await p.setViewportSize({ width, height: 850 });
    expect(
      await p
        .locator(".ex-bar")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
      String(width),
    ).toBeLessThan(2);
  }
});
