import { test, expect } from "@playwright/test";

const btn = (p, name) => p.getByRole("button", { name, exact: true }).first();
async function drag(p, x, y, a, b) {
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(a, b, { steps: 8 });
  await p.mouse.up();
}
async function start(p) {
  let data = {
    rev: 1,
    doc: {
      active: "board",
      name: "板书编辑",
      grid: "dots",
      pages: [{ id: "board", items: [] }],
      history: [],
      bank: [],
      paper: [],
    },
  };
  await p.route("**/api/state", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({
        json: {
          current: data,
          ai: { profiles: [], active: "", revision: "test" },
          model: null,
          provider: null,
        },
      });
    data = r.request().postDataJSON();
    data.rev++;
    return r.fulfill({ json: { rev: data.rev } });
  });
  await p.goto("/");
  await expect(p.locator(".stage canvas")).toBeVisible();
  return async () => {
    await p.evaluate(
      () =>
        new Promise((ok) =>
          requestAnimationFrame(() => requestAnimationFrame(() => ok())),
        ),
    );
    await expect(p.locator(".status")).toContainText("已保存");
    return data.doc.pages.find((page) => page.id === data.doc.active).items;
  };
}
async function drawBoxes(p) {
  await btn(p, "图形").click();
  await btn(p, "矩形").click();
  await drag(p, 235, 310, 365, 402);
  await drag(p, 430, 349, 530, 439);
  await drag(p, 700, 288, 792, 386);
  await p.keyboard.press("v");
}
test("多选、等距分布、对齐、组合、保存、撤销、缩放和锁定", async ({
  page: p,
}) => {
  const read = await start(p);
  await drawBoxes(p);
  await drag(p, 182, 248, 855, 490);
  await expect(p.locator(".object-bar")).toContainText("3 项");
  await btn(p, "对齐").click();
  await p.screenshot({ path: "test-results/board-alignment.png" });
  await btn(p, "水平等距").click();
  const [a, b, c] = await read();
  expect(b.x - a.x - a.w).toBeCloseTo(c.x - b.x - b.w, 3);
  await btn(p, "对齐").click();
  await btn(p, "顶对齐").click();
  const aligned = await read();
  expect(aligned[0].y).toBeCloseTo(aligned[1].y, 5);
  await btn(p, "组合").click();
  const grouped = await read();
  expect(grouped[0].group).toBeTruthy();
  expect(grouped.every((i) => i.group === grouped[0].group)).toBeTruthy();
  await p.reload();
  await expect(p.locator(".stage canvas")).toBeVisible();
  await p.keyboard.press("v");
  await p.mouse.click(275, 345);
  await expect(btn(p, "取消组合")).toBeVisible();
  await drag(p, 798, 392, 910, 412);
  const scaled = await read();
  expect(scaled[0].w).toBeGreaterThan(a.w * 1.1);
  expect(scaled[0].w / scaled[0].h).toBeCloseTo(a.w / a.h, 6);
  await p.keyboard.press("Control+z");
  expect(await read()).toEqual(grouped);
  await p.keyboard.press("Control+y");
  expect(await read()).toEqual(scaled);
  await p.mouse.click(275, 345);
  await btn(p, "复制一份").click();
  const copies = await read();
  expect(copies.length).toBe(6);
  expect(copies[3].group).not.toBe(copies[0].group);
  await btn(p, "更多操作").click();
  await btn(p, "锁定所选").click();
  await p.keyboard.press("Delete");
  expect((await read()).length).toBe(6);
  await btn(p, "解除锁定").click();
  await btn(p, "取消组合").click();
  expect((await read()).slice(-3).every((i) => !i.group)).toBeTruthy();
  await p.keyboard.press("Delete");
  expect((await read()).length).toBe(3);
});
test("移动吸附、临时关闭、加选、笔迹缩放、图层顺序和窄屏", async ({
  page: p,
}) => {
  const read = await start(p);
  await drawBoxes(p);
  await drag(p, 475, 383, 475, 342);
  const [a, b] = await read();
  expect(b.y).toBeCloseTo(a.y, 4);
  await p.keyboard.down("Alt");
  await drag(p, 475, 345, 490, 349);
  await p.keyboard.up("Alt");
  expect((await read())[1].y).toBeGreaterThan(a.y);
  await p.keyboard.down("Shift");
  await p.mouse.click(270, 338);
  await p.keyboard.up("Shift");
  await expect(p.locator(".object-bar")).toContainText("2 项");
  await btn(p, "更多操作").click();
  await btn(p, "置于顶层").click();
  expect((await read())[1].id).toBe(a.id);
  await p.keyboard.press("p");
  await drag(p, 210, 510, 610, 614);
  await p.keyboard.press("v");
  await p.mouse.click(210, 510);
  const stroke = (await read()).at(-1);
  await drag(p, 618, 622, 720, 650);
  const larger = (await read()).at(-1);
  expect(larger.pts.at(-1)[0] / stroke.pts.at(-1)[0]).toBeCloseTo(
    larger.w / stroke.w,
    4,
  );
  expect(larger.size).toBeGreaterThan(stroke.size);
  await p.keyboard.press("Control+a");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await expect(p.locator(".stage canvas")).toBeVisible();
  await p.keyboard.press("v");
  await p.keyboard.press("Control+a");
  await btn(p, "对齐").click();
  await p.screenshot({ path: "test-results/board-mobile.png" });
  for (const sel of [".object-bar", ".ob-menu"]) {
    const rect = await p.locator(sel).boundingBox();
    expect(rect.x).toBeGreaterThan(0);
    expect(rect.x + rect.width).toBeLessThan(390);
  }
});
test("双击重新编辑文字和公式，保持对象标识和位置", async ({ page: p }) => {
  const read = await start(p);
  await p.keyboard.press("t");
  await p.locator(".sheet.text textarea").fill("板书");
  await btn(p, "插入白板").click();
  const [label] = await read();
  const stage = await p.locator(".stage canvas").boundingBox();
  const cx = stage.x + stage.width / 2 + 24,
    cy = stage.y + stage.height / 2;
  await p.mouse.dblclick(cx, cy - 30);
  await p.locator(".sheet.text textarea").fill("勾股定理");
  await btn(p, "保存修改").click();
  expect((await read())[0]).toMatchObject({
    id: label.id,
    x: label.x,
    y: label.y,
    text: "勾股定理",
  });
  await btn(p, "插入公式").click();
  await btn(p, "插入白板").click();
  await expect(p.locator(".sheet.math")).toHaveCount(0);
  const old = (await read())[1];
  await p.mouse.dblclick(cx, cy);
  await p.locator(".sheet.math textarea").fill("a^2+b^2=c^2");
  await btn(p, "保存修改").click();
  await expect(p.locator(".sheet.math")).toHaveCount(0);
  const next = await read();
  expect(next.length).toBe(2);
  expect(next[1]).toMatchObject({
    id: old.id,
    x: old.x,
    y: old.y,
    text: "a^2+b^2=c^2",
  });
});
test("小地图定位、收藏和专注模式", async ({ page: p }) => {
  const read = await start(p);
  await drawBoxes(p);
  await read();
  await btn(p, "放大").click();
  await btn(p, "画布导航").click();
  await btn(p, "收藏视角").click();
  await p.getByLabel("视角名称").fill("例题一");
  await p.locator(".board-overview form button").click();
  await p.reload();
  await btn(p, "画布导航").click();
  await btn(p, "例题一").click();
  await expect(p.locator(".zoom")).toContainText("110%");
  const r = p.locator(".ov-map rect").last();
  const prev = await r.getAttribute("x");
  await p.locator(".ov-map").click({ position: { x: 40, y: 34 } });
  await expect(r).not.toHaveAttribute("x", prev);
  await btn(p, "例题一").click();
  await p.screenshot({ path: "test-results/board-overview.png" });
  await btn(p, "专注模式").click();
  await expect(p.locator(".app>header")).toBeHidden();
  await expect(p.locator(".panel")).toBeHidden();
  await p.keyboard.press("Escape");
  await expect(p.locator(".app>header")).toBeVisible();
  await p.keyboard.press("f");
  await btn(p, "退出专注").click();
  await p.setViewportSize({ width: 320, height: 720 });
  const paging = await p.locator(".paging").boundingBox(),
    zoom = await p.locator(".zoom").boundingBox();
  expect(paging.x + paging.width).toBeLessThan(zoom.x);
  await btn(p, "画布导航").click();
  await btn(p, "删除视角 例题一").click();
  await expect(btn(p, "例题一")).toHaveCount(0);
});
test("板书复制与外部截图粘贴互不干扰", async ({ page: p }) => {
  const read = await start(p);
  await drawBoxes(p);
  await p.keyboard.press("Control+a");
  await p.keyboard.press("Control+c");
  await p.keyboard.press("Control+v");
  expect((await read()).length).toBe(6);
  await btn(p, "新增空白页").click();
  await read();
  await p.keyboard.press("Control+v");
  expect((await read()).length).toBe(3);
  await expect(p.locator(".object-bar")).toContainText("3 项");
  await p.keyboard.press("Control+v");
  await p.evaluate(async () => {
    const dt = new DataTransfer();
    const blob = await new Promise((resolve) =>
      document.querySelector(".stage canvas").toBlob(resolve),
    );
    dt.items.add(new File([blob], "test.png", { type: "image/png" }));
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }),
    );
  });
  await expect
    .poll(async () => (await read()).map((i) => i.type))
    .toEqual([...Array(6).fill("rect"), "image"]);
});
