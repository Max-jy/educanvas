import { currentAudit, type Audit } from "./audit";
import { numericCheck } from "./verify";
import { autoFigure, refersToDiagram, figureSrc, type Figure } from "./figures";
import { getStroke } from "perfect-freehand";
import { mathNodes } from "./MathText";
export type Pt = [number, number, number?];
export type Box = { x: number; y: number; w: number; h: number };
export type Item = Box & {
  id: string;
  type: string;
  color: string;
  size: number;
  text?: string;
  pts?: Pt[];
  src?: string;
  n?: number;
  flip?: boolean;
  reverse?: boolean;
  rightAngle?: boolean;
  group?: string;
  locked?: boolean;
  artScale?: number;
  q?: Question;
  parent?: string;
  topics?: string[];
  folded?: boolean;
};
export type Page = { id: string; items: Item[]; name?: string };
export type Question = {
  audit?: Audit;
  figure?: Figure;
  needsImage?: boolean;
  imageBrief?: string;
  imageIssue?: string;
  id: string;
  stem: string;
  answer: string;
  solution: string;
  tag: string;
  format?: string;
  subject?: string;
  topics?: string[];
  choices?: string[];
  stage?: string;
  requestedTopics?: string[];
};
export type Workspace = {
  name: string;
  pages: Page[];
  active: string;
  bank: Question[];
  history: Question[];
  paper: string[];
  grid: string;
  topics?: import("./Topics").TopicSettings;
  exam?: import("./Exam").ExamSettings;
  conversation?: import("./planner").Conversation;
};
export const uid = () => crypto.randomUUID();
export const ink = "#1f293e",
  blue = "#346bea",
  red = "#ee594c";
export const item = (
  type: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: Partial<Item> = {},
): Item => ({ id: uid(), type, x, y, w, h, color: ink, size: 3, ...opts });
export const blank = (): Page => ({ id: uid(), items: [] });
export function demo(): Workspace {
  const page = blank();
  const label = (
    x: number,
    y: number,
    w: number,
    text: string,
    size = 34,
    color = ink,
  ) => item("label", x, y, w, size * 1.44, { text, size, color });
  const row = (y: number, n: number, text: string) => [
    item("number", 46, y + 6, 32, 32, { n }),
    label(94, y, 310, text),
  ];
  page.items = [
    item("title", 34, 12, 508, 82, { text: "二次函数的图像与性质" }),
    label(50, 126, 375, "y = x² − 2x − 3", 43),
    label(81, 194, 333, "= (x − 1)² − 4", 40, blue),
    ...row(295, 1, "开口向上"),
    ...row(364, 2, "对称轴：x = 1"),
    ...row(433, 3, "顶点坐标：(1, −4)"),
    item("plot", 429, 93, 383, 409, { text: "y = x² − 2x − 3" }),
    item("note", 103, 537, 609, 72, { text: "思考：当 x 取何值时，y < 0 ？" }),
  ];
  return {
    name: "二次函数的图像与性质",
    pages: [page],
    active: page.id,
    bank: [],
    history: [],
    paper: [],
    grid: "dots",
  };
}
type C = CanvasRenderingContext2D;
const font = (n: number) => n + 'px Kalam, "Long Cang", KaiTi, cursive';
function write(
  c: C,
  t: string,
  x: number,
  y: number,
  n: number,
  color = ink,
  max = 2000,
  lw = 0.45,
) {
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = lw;
  c.font = font(n);
  c.fillText(t, x, y, max);
  c.strokeText(t, x, y, max);
}
function curve(c: C, d: string, col = ink, width = 3) {
  c.lineWidth = width;
  c.strokeStyle = col;
  c.stroke(new Path2D(d));
}
function plot(c: C) {
  // One unit spans 43 pixels on both axes.
  c.translate(151, 185);
  curve(
    c,
    "M-142 1 Q18 -1 218 0 M205 -6 L218 0 L206 6 M1 207 Q-1 28 0 -166 M-6 -154 L0 -166 L6 -154",
    ink,
    2.7,
  );
  for (let i = -3; i <= 4; i++)
    if (i) curve(c, "M" + i * 43 + " 0v-6", ink, 1.9);
  for (let i = -3; i <= 4; i++)
    if (i) curve(c, "M0 " + i * 43 + "h6", ink, 1.9);
  write(c, "x", 209, 30, 26);
  write(c, "y", -28, -145, 26);
  write(c, "O", -23, 28, 21);
  c.setLineDash([8, 7]);
  curve(c, "M43 -141 Q44 50 43 202 M0 172 H43", red, 2.1);
  c.setLineDash([]);
  write(c, "x = 1", 58, -125, 26, red);
  curve(c, "M-78.62 -172 Q43 516 164.62 -172", blue, 4.6);
  for (const [x, y] of [
    [-43, 0],
    [129, 0],
    [43, 172],
  ]) {
    c.fillStyle = y ? red : blue;
    c.beginPath();
    c.arc(x, y, 5.4, 0, Math.PI * 2);
    c.fill();
  }
  write(c, "−1", -79, 28, 23);
  write(c, "3", 135, 28, 23);
  write(c, "1", 52, 27, 22);
  write(c, "−4", -42, 181, 23);
  write(c, "(1, −4)", 65, 196, 27, red);
}
export const images = new Map<string, HTMLImageElement>();
export async function loadImage(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  images.set(url, img);
  return img;
}
export function draw(c: C, it: Item) {
  const { x, y, w, h, type, color, size, text = "", pts = [] } = it;
  c.save();
  c.translate(x, y);
  if (it.artScale) c.scale(it.artScale, it.artScale);
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = size;
  switch (type) {
    case "reflection":
      curve(c, "M25 34Q90 28 189 31", "#ffe586", 10);
      write(c, "光的反射", 37, 34, 32, ink, 156, 0.9);
      curve(c, "M7 176H211", ink, 2.5);
      for (let j = 16; j <= 211; j += 11)
        curve(c, "M" + j + " 176l-8 9", "#737e94", 1.5);
      c.setLineDash([5, 5]);
      curve(c, "M109 47V176", "#8594a9", 1.8);
      c.setLineDash([]);
      curve(
        c,
        "M13 109L109 176L205 109 M48 126L57 140L40 139 M152 138L169 134L161 150",
        blue,
        3,
      );
      curve(c, "M67 176 A42 42 0 0 1 75 152", red, 2);
      write(c, "35°", 22, 166, 20, red);
      write(c, "法线", 117, 67, 18, ink);
      break;
    case "topic":
    case "question":
      printNode(c, it);
      break;
    case "title":
      c.rotate(-0.012);
      curve(c, "M6 62 Q201 50 430 60", "#ffdf74", 15);
      curve(c, "M20 69 Q174 58 416 66", "#ffe58f", 5);
      write(c, text, 1, 61, 45, ink, 448, 1.5);
      curve(c, "M458 26l9 -19 M469 38l20 -9 M470 51l14 3", blue, 4);
      break;
    case "label":
      c.rotate(-0.014);
      write(c, text, 0, size * 1.06, size, color, w / (it.artScale || 1), 0.82);
      if (text.startsWith("顶点")) curve(c, "M169 45q48 -6 103 -4", red, 2.8);
      break;
    case "number":
      curve(c, "M18 1 C-3 0 -6 30 14 32 C36 34 39 1 16 1", blue, 2.7);
      write(c, String(it.n), 10, 26, 24, blue);
      break;
    case "note":
      c.rotate(-0.018);
      c.shadowColor = "#68441922";
      c.shadowBlur = 9;
      c.shadowOffsetY = 4;
      c.fillStyle = "#fff1af";
      c.beginPath();
      c.roundRect(0, 0, w, h, 4);
      c.fill();
      c.shadowColor = "transparent";
      c.fillStyle = "#f8df83";
      c.fill(new Path2D("M609 54v18h-18Z"));
      curve(
        c,
        "M32 43 Q32 39 27 34 C12 11 61 8 46 34 Q41 39 41 43 Z M33 48h7 M35 53h3 M20 18l-4 -4 M37 11v-5 M54 18l4 -5",
        "#b87617",
        2.6,
      );
      write(c, "思考：", 70, 48, 32, "#b16a0a", 93, 1);
      write(c, text.slice(3), 164, 48, 32, ink, 424, 0.7);
      break;
    case "plot":
      plot(c);
      break;
    case "pen":
    case "marker": {
      const pressure = pts.some((p) => p[2] != null);
      const sides = getStroke(pts as number[][], {
        size,
        thinning: type === "marker" ? 0 : 0.34,
        simulatePressure: !pressure,
        streamline: 0.43,
        last: true,
      });
      if (type === "marker") c.globalAlpha = 0.39;
      c.beginPath();
      for (const p of sides) c.lineTo(p[0], p[1]);
      c.closePath();
      c.fill();
      break;
    }
    case "triangle": {
      if (pts.length !== 3) break;
      const [a, b, d] = pts;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.lineTo(d[0], d[1]);
      c.closePath();
      if (it.rightAngle) {
        const u = Math.hypot(b[0] - a[0], b[1] - a[1]),
          v = Math.hypot(d[0] - a[0], d[1] - a[1]);
        const side = Math.min(18, u * 0.18, v * 0.18);
        if (side > size) {
          const dx = (side * (b[0] - a[0])) / u,
            dy = (side * (b[1] - a[1])) / u;
          const ex = (side * (d[0] - a[0])) / v,
            ey = (side * (d[1] - a[1])) / v;
          c.moveTo(a[0] + dx, a[1] + dy);
          c.lineTo(a[0] + dx + ex, a[1] + dy + ey);
          c.lineTo(a[0] + ex, a[1] + ey);
        }
      }
      c.stroke();
      break;
    }
    case "rect":
      c.strokeRect(0, 0, w, h);
      break;
    case "ellipse":
      c.beginPath();
      c.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      c.stroke();
      break;
    case "line":
    case "arrow": {
      if (it.flip) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      if (it.reverse) {
        c.translate(0, h);
        c.scale(1, -1);
      }
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w, h);
      c.stroke();
      if (type === "arrow") {
        c.translate(w, h);
        c.rotate(Math.atan2(h, w));
        curve(c, "M-14 -6L0 0L-14 6", color, size);
      }
      break;
    }
    case "text":
      c.font = size + 'px "Microsoft YaHei",sans-serif';
      text
        .split("\n")
        .forEach((l, i) => c.fillText(l, 0, size * (1 + i * 1.45), w));
      break;
    case "image": {
      const img = images.get(it.src!);
      if (img) c.drawImage(img, 0, 0, w, h);
      else {
        c.fillStyle = "#eceefa";
        c.fillRect(0, 0, w, h);
      }
      break;
    }
  }
  c.restore();
}
export function bounds(pts: Pt[], padding = 0) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const p of pts) {
    x = Math.min(x, p[0]);
    y = Math.min(y, p[1]);
    r = Math.max(r, p[0]);
    b = Math.max(b, p[1]);
  }
  return {
    x: x - padding,
    y: y - padding,
    w: r - x + 2 * padding,
    h: b - y + 2 * padding,
  };
}
export const extent = (list: Item[]) =>
  bounds(
    list.flatMap(
      (i) =>
        [
          [i.x, i.y],
          [i.x + i.w, i.y + i.h],
        ] as Pt[],
    ),
    18,
  );
export const intersects = (i: Box, b: Box) =>
  i.x <= b.x + b.w && i.x + i.w >= b.x && i.y <= b.y + b.h && i.y + i.h >= b.y;
export function hit(i: Item, p: Pt) {
  if (!intersects(i, { x: p[0] - 5, y: p[1] - 5, w: 10, h: 10 })) return false;
  const x = p[0] - i.x,
    y = p[1] - i.y;
  if (i.type === "pen" || i.type === "marker")
    return i.pts!.some(([ax, ay], j, pts) => {
      const [bx, by] = pts[j + 1] || [ax, ay],
        dx = bx - ax,
        dy = by - ay;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
      );
      return Math.hypot(ax + t * dx - x, ay + t * dy - y) < i.size / 2 + 8;
    });
  if (i.type === "line" || i.type === "arrow")
    return (
      Math.abs((i.flip ? i.w - x : x) * i.h - (i.reverse ? i.h - y : y) * i.w) <
      (8 + i.size) * Math.hypot(i.w, i.h)
    );
  return true;
}
export function capture(
  items: Item[],
  area: Box,
  mask?: Pt[],
  cards?: Map<string, HTMLCanvasElement>,
) {
  const cn = document.createElement("canvas"),
    s = Math.min(2, 3000 / Math.max(area.w, area.h));
  cn.width = Math.ceil(s * area.w);
  cn.height = Math.ceil(s * area.h);
  const ctx = cn.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cn.width, cn.height);
  ctx.scale(s, s);
  ctx.translate(-area.x, -area.y);
  if (mask?.length) {
    ctx.beginPath();
    for (const p of mask) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.clip();
  }
  drawLinks(ctx, items);
  for (const i of items) {
    const body = cards?.get(i.id);
    if (!body) {
      draw(ctx, i);
      continue;
    }
    ctx.save();
    ctx.translate(i.x, i.y);
    printNode(ctx, i, body);
    ctx.restore();
  }
  return cn.toDataURL();
}

// A capture includes only the question, diagram and choices. Never rasterize a live card,
// which can contain a revealed answer or teacher controls.
export async function renderedCapture(items: Item[], area: Box, mask?: Pt[]) {
  const targets = items.filter((i) => i.q && intersects(i, area));
  if (!targets.length) return capture(items, area, mask);
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const mount = document.createElement("div");
  mount.style.cssText =
    "position:fixed;top:0;left:-9000px;pointer-events:none;background:white";
  mount.setAttribute("aria-hidden", "true");
  document.body.append(mount);
  try {
    const cards = new Map<string, HTMLCanvasElement>();
    const nodes = targets.map((i) => {
      const node = document.createElement("div");
      node.className = "q-body";
      node.style.width = i.w - 36 + "px";
      node.append(...mathNodes(questionText(i.q!)));
      const url = figureSrc(i.q!.figure);
      if (url) {
        const image = document.createElement("img");
        image.src = url;
        image.className =
          "q-figure" +
          (i.q?.figure?.type === "upload" && i.q.figure.generated
            ? " ai-picture"
            : "");
        node.append(image);
      }
      mount.append(node);
      return node;
    });
    await Promise.all(
      Array.from(mount.querySelectorAll("img"), (img) => img.decode()),
    );
    void mount.offsetHeight;
    await document.fonts.ready;
    const fontEmbedCSS = await getFontEmbedCSS(mount, {
      preferredFontFormat: "woff2",
    });
    for (const [n, node] of nodes.entries()) {
      const image = await toCanvas(node, {
        pixelRatio: 2,
        fontEmbedCSS,
        backgroundColor: "#fff",
      });
      cards.set(targets[n].id, image);
    }
    return capture(items, area, mask, cards);
  } finally {
    mount.remove();
  }
}

export function questionText(q: Question) {
  return [
    q.stem,
    ...(q.choices || []).map((a, i) => "ABCD"[i] + ". " + a),
  ].join("\n");
}
export const cardWidth = 404;
const measure = document.createElement("canvas").getContext("2d")!;
function lines(text: string, width = 368) {
  measure.font = '16px "Microsoft YaHei",sans-serif';
  return text.split("\n").flatMap((p) => {
    let part = "";
    const result: string[] = [];
    for (const ch of p) {
      if (measure.measureText(part + ch).width > width) {
        result.push(part);
        part = "";
      }
      part += ch;
    }
    return [...result, part];
  });
}
export const cardHeight = (q: Question) =>
  Math.max(228, 183 + lines(questionText(q), 352).length * 26) +
  (q.figure?.type === "upload" && q.figure.generated
    ? 308
    : q.figure
      ? 184
      : 0);
export function topicsFor(q: Question) {
  if (q.topics?.length) return q.topics;
  const words = [
    "光的反射",
    "平面镜",
    "速度",
    "回声",
    "浮力",
    "滑轮",
    "电路",
    "牛顿第二定律",
    "化学方程式",
    "二次函数",
    "顶点",
    "对称轴",
    "抛物线",
    "一元二次方程",
    "三角形",
    "勾股定理",
    "加法",
    "减法",
    "分数",
    "概率",
    "导数",
    "古诗",
    "阅读理解",
  ];
  return words.filter((v) => (q.stem + q.solution).includes(v)).slice(0, 3);
}
export function cardsFor(old: Item[], qs: Question[], parent?: string) {
  if (!qs.length) return [];
  const tags = [
    ...new Set(qs.flatMap((q) => q.requestedTopics || topicsFor(q))),
  ].slice(0, 5);
  const ancestor = old.find((i) => i.id === parent);
  const start = old.length ? Math.max(...old.map((i) => i.x + i.w)) + 82 : 0;
  const top = ancestor ? ancestor.y : 0;
  const root = item(
    "topic",
    start,
    top,
    218,
    Math.max(126, 78 + tags.length * 30),
    { topics: tags, parent: ancestor?.id, text: qs[0].subject || "综合" },
  );
  const base = old.reduce(
    (max, i) => Math.max(max, i.type === "question" ? i.n || 0 : 0),
    0,
  );
  const columns = qs.length > 4 ? 3 : qs.length > 1 ? 2 : 1;
  const offsets = Array(columns).fill(0);
  const cards = qs.map((q, n) => {
    const j = n % columns,
      h = cardHeight(q);
    const card = item(
      "question",
      start + 296 + j * 462,
      top + offsets[j],
      cardWidth,
      h,
      { q, n: base + n + 1, parent: root.id, text: questionText(q) },
    );
    offsets[j] += h + 42;
    return card;
  });
  const height = Math.max(...offsets);
  cards.forEach((i, n) => (i.y += (height - offsets[n % columns]) / 2));
  root.y = top + (height - 42 - root.h) / 2;
  return [root, ...cards];
}
// Make room below an edited card without changing manually positioned columns.
export function replaceCard(items: Item[], q: Question) {
  const before = items.find((i) => i.q?.id === q.id);
  if (!before) return items;
  const h = cardHeight(q),
    growth = Math.max(0, h - before.h);
  return syncTopics(
    items.map((i) => {
      if (i === before) return { ...i, q, text: questionText(q), h };
      if (
        growth &&
        i.q &&
        i.parent === before.parent &&
        i.y > before.y &&
        Math.abs(i.x - before.x) < i.w
      )
        return { ...i, y: i.y + growth };
      return i;
    }),
  );
}
export function syncTopics(items: Item[]) {
  return items.map((i) => {
    if (i.type !== "topic") return i;
    const questions = items
      .filter((c) => c.parent === i.id && c.q)
      .map((c) => c.q!);
    const topics = [
      ...new Set(questions.flatMap((q) => q.requestedTopics || topicsFor(q))),
    ].slice(0, 5);
    return {
      ...i,
      topics,
      text: questions[0]?.subject || i.text,
      h: Math.max(126, 78 + topics.length * 30),
    };
  });
}
export function displayed(items: Item[]) {
  const hide = new Set(items.filter((i) => i.folded).map((i) => i.id));
  return items.filter((i) => {
    if (i.parent && hide.has(i.parent)) {
      hide.add(i.id);
      return false;
    }
    return true;
  });
}
export function drawLinks(c: C, list: Item[]) {
  const nodes = new Map(list.map((i) => [i.id, i]));
  c.save();
  c.lineWidth = 2;
  c.lineCap = "round";
  for (const card of list) {
    const from = nodes.get(card.parent || "");
    if (!from) continue;
    const right = card.x + card.w / 2 > from.x + from.w / 2;
    const x = from.x + (right ? from.w : 0),
      y = from.y + from.h / 2;
    const tx = card.x + (right ? 0 : card.w),
      ty = card.y + Math.min(card.h / 2, 74);
    const sign = right ? 1 : -1;
    const col = from.q ? "#23a591" : "#9b85eb";
    const d = Math.min(140, Math.max(35, Math.abs(tx - x) / 2)) * sign;
    c.strokeStyle = col;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y);
    const between = list.filter(
      (i) => i.type === "question" && i.x > x && i.x + i.w < tx,
    );
    if (between.length && right) {
      const edge =
        ty < y
          ? Math.min(...between.map((r) => r.y)) - 19
          : Math.max(...between.map((r) => r.y + r.h)) + 19;
      c.bezierCurveTo(x + 54, y, x + 19, edge, x + 68, edge);
      c.lineTo(tx - 57, edge);
      c.bezierCurveTo(tx - 17, edge, tx - 48, ty, tx - 6, ty);
    } else c.bezierCurveTo(x + d, y, tx - d, ty, tx - 6 * sign, ty);
    c.stroke();
    c.beginPath();
    c.moveTo(tx, ty);
    c.lineTo(tx - sign * 10, ty - 5);
    c.lineTo(tx - sign * 10, ty + 5);
    c.fill();
    c.beginPath();
    c.arc(x, y, 4, 0, 2 * Math.PI);
    c.fillStyle = "#fff";
    c.fill();
    c.stroke();
  }
  c.restore();
}
// Limit this check to a single reflection with one numeric angle and a
// recognizable requested quantity. Compound optics problems need human review.
function mirrorCheck(stem: string, answer: number) {
  if (!/反射|平面镜/.test(stem) || /旋转|转动|移动|折射|两面|第二次/.test(stem))
    return;
  const angles = [...stem.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|度)/g)];
  if (angles.length !== 1) return;
  function kind(s: string) {
    if (/入射光线?.{0,6}反射光线?.{0,6}(?:夹角|角度)/.test(s)) return "双光线";
    if (/(?:入射|反射)光线?.{0,5}镜面/.test(s)) return "镜面";
    if (/光线?.{0,5}法线/.test(s)) return "法线";
    return s.match(/入射角|反射角/)?.[0];
  }
  const a = angles[0],
    given = kind(
      stem
        .slice(0, a.index)
        .split(/[，。；]/)
        .at(-1)!,
    );
  const ask = kind(stem.slice(a.index! + a[0].length));
  if (!given || !ask) return;
  if (ask === given) return "题干可能已给出所求角度，请检查设问。";
  const value = Number(a[1]);
  const incidence =
    given === "双光线" ? value / 2 : given === "镜面" ? 90 - value : value;
  if (incidence < 0 || incidence > 90) return "请检查入射角的范围。";
  const expected =
    ask === "双光线"
      ? incidence * 2
      : ask === "镜面"
        ? 90 - incidence
        : incidence;
  if (Math.abs(expected - answer) > 0.001)
    return "按单次平面镜反射估算为 " + expected + "°，请复核角度与答案。";
}
export function checks(q: Question, localOnly = false) {
  const notes: string[] = [];
  if (!q.answer.trim()) notes.push("参考答案为空，请补充。");
  if (!q.solution.trim()) notes.push("解析为空，请补充解题依据。");
  if (
    (q.needsImage || refersToDiagram(q.stem)) &&
    /^(?:需要读图|看图|见图|如图所示|略|见解析)[。！!\s]*$/.test(
      q.answer.trim(),
    )
  )
    notes.push("读图题还缺少具体答案，请核对标注并补充。");
  if (!figureSrc(q.figure) && (q.needsImage || refersToDiagram(q.stem)))
    notes.push(q.imageIssue || "题目需要配图，请在编辑题目时补图。");
  if (
    q.figure &&
    q.figure.type !== "upload" &&
    q.figure.type !== "ruler" &&
    q.figure.type !== "plate" &&
    figureSrc(q.figure) !== figureSrc(autoFigure(q.stem))
  )
    notes.push("当前题干与原配图可能不一致，请重新绘图或更换图片。");
  if (q.choices) {
    const letters = q.answer.trim().toUpperCase();
    if (
      !(q.format === "多选题" ? /^[A-D]{2,4}$/ : /^[A-D]$/).test(letters) ||
      new Set(letters).size !== letters.length ||
      q.choices.length !== 4 ||
      q.choices.some((t) => !t.trim()) ||
      new Set(q.choices.map((t) => t.replace(/[\s$]/g, ""))).size !== 4
    )
      notes.push("请核对四个选项与答案字母。");
    const letter = q.solution.match(
      /(?:答案是|故选|应选|所以选|正确答案为)\s*([A-D])/i,
    );
    if (
      q.format !== "多选题" &&
      letter &&
      letter[1].toUpperCase() !== q.answer.trim().toUpperCase()
    )
      notes.push("解析中的选项字母与答案不同。");
  }
  const option = q.choices
    ? q.choices["ABCD".indexOf(q.answer.trim().toUpperCase())]
    : q.answer;
  const numeric = numericCheck(q, option);
  if (numeric) notes.push(numeric);
  const value = option
    ?.trim()
    .match(
      /^([-−]?\d+(?:\.\d+)?)\s*(米|秒|牛|千克|厘米|分钟|度|°|m|s|kg|N)[。.]?$/,
    );
  if (q.figure?.type === "ruler" && /长度|多长/.test(q.stem)) {
    const length = option
      ?.trim()
      .match(/^([0-9.]+)\s*(cm|厘米|mm|毫米)[。.]?$/);
    if (
      length &&
      Math.abs(
        +length[1] * (/cm|厘米/.test(length[2]) ? 10 : 1) -
          (q.figure.end - q.figure.start),
      ) > 0.01
    )
      notes.push("刻度尺两端读数之差与答案不符，请核对图中长度。");
  }
  if (value) {
    const conclusion = [
      ...q.solution.matchAll(/(?:所以|故|因此|综上|结果为|答案为)([^。\n]*)/g),
    ]
      .at(-1)?.[1]
      .trim();
    const result = conclusion?.match(
      new RegExp("([-−]?\\d+(?:\\.\\d+)?)\\s*" + value[2] + "[.！!]?$"),
    );
    const number = (s: string) => Number(s.replace("−", "-"));
    if (value[2] === "°" || value[2] === "度") {
      const issue = mirrorCheck(q.stem, number(value[1]));
      if (issue) notes.push(issue);
    }
    if (result && number(result[1]) !== number(value[1]))
      notes.push("解析结论中的数值与答案不同，请核对。");
  }
  const extra = q.solution.match(
    /(?:身高|原长|初速度|物体质量|已知距离)(?:为|是)\s*(\d+(?:\.\d+)?)/,
  );
  if (extra && !q.stem.includes(extra[1]))
    notes.push("解析引入了题干未列出的条件：" + extra[0] + "。");
  const audit = currentAudit(q);
  if (!localOnly && audit && audit.status !== "clear")
    notes.push("AI 复核 · " + audit.findings[0]);
  return notes;
}
function printNode(c: C, i: Item, body?: HTMLCanvasElement) {
  c.fillStyle = i.q ? "white" : "#f3f0ff";
  c.strokeStyle = "#c9c1ee";
  c.lineWidth = 1.4;
  c.beginPath();
  c.roundRect(0, 0, i.w, i.h, 14);
  c.fill();
  c.stroke();
  c.fillStyle = "#6742d8";
  c.font = 'bold 16px "Microsoft YaHei"';
  if (!i.q) {
    c.fillText((i.text || "") + " · 知识点", 18, 32);
    c.font = '15px "Microsoft YaHei"';
    i.topics?.forEach((s, n) => c.fillText(s, 18, 68 + n * 30, i.w - 36));
    return;
  }
  c.fillText(
    i.n + "　" + (i.q.format || "练习题") + "　" + topicsFor(i.q).join(" · "),
    18,
    35,
    i.w - 36,
  );
  if (body) {
    const scale = Math.min((i.w - 36) / body.width, (i.h - 72) / body.height);
    c.drawImage(body, 18, 55, body.width * scale, body.height * scale);
  } else {
    c.fillStyle = ink;
    c.font = '16px "Microsoft YaHei",sans-serif';
    lines(questionText(i.q)).forEach((s, n) => c.fillText(s, 18, 77 + n * 26));
  }
}
export function physicsSample() {
  const sample = (
    format: string,
    topics: string[],
    stem: string,
    answer: string,
    solution: string,
    choices?: string[],
  ): Question => ({
    id: uid(),
    subject: "物理",
    tag: "课堂示例 · 适中",
    topics,
    format,
    stem,
    answer,
    solution,
    choices,
  });
  return [
    sample(
      "单选题",
      ["光的反射", "反射角"],
      "同学们用激光笔做光的反射实验。一束光与水平镜面成 35° 角射向平面镜，反射光线与法线之间的夹角是多少？",
      "B",
      "入射角是入射光线与法线的夹角，等于 90° − 35° = 55°。根据反射定律，反射角也为 55°。",
      ["35°", "55°", "70°", "110°"],
    ),
    sample(
      "计算题",
      ["平面镜成像", "相对运动"],
      "小宇站在竖直平面镜前 3 m 处，以 0.4 m/s 的速度沿垂直镜面的方向走近镜子。经过 5 s 后，他与镜中像的距离是多少？",
      "2 m",
      "小宇走了 0.4 × 5 = 2 m，与镜面还相距 1 m。像与镜面也相距 1 m，所以人和像相距 2 m。",
    ),
    sample(
      "简答题",
      ["光的反射", "漫反射"],
      "教室里的白板有时会出现一块刺眼的亮斑，换个座位后亮斑就消失了。请解释原因，并提出一种改进办法。",
      "白板表面发生镜面反射。可调整照明方向或使用哑光板。",
      "反射光集中进入一部分同学的眼睛，这些位置就会看到亮斑。哑光表面使光向不同方向反射，能减轻眩光。",
    ),
  ];
}
