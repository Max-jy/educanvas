import { paintLabels, type FigureLabel } from "./FigureLabels";
import type { Figure } from "./figures";
import { api } from "./api";

export type Point = [number, number];
export const styles = ["黑白线稿", "彩色示意图", "写实插图"];
const rules = [
  "黑白线描，粗细分明，靠轮廓线和少量剖面纹理区分结构，适合黑白复印。",
  "科学教材风格，使用对比清晰的少量颜色区分结构，黑白打印时仍可辨认。",
  "自然科学教材写实插画，细节清晰，光照均匀，比例准确。",
];
export function renderCanvas(
  el: HTMLCanvasElement,
  img: HTMLImageElement,
  labels: Point[],
  targets: FigureLabel[],
) {
  const zoom = Math.min(
    1,
    1650 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * zoom)),
    h = (el.height = Math.max(1, Math.round(img.naturalHeight * zoom)));
  const ctx = el.getContext("2d")!;
  ctx.font =
    "600 " + Math.min(w, h) * 0.038 + "px Arial, Microsoft YaHei, sans-serif";
  const pad = targets.length
    ? Math.ceil(
        Math.min(
          w * 0.28,
          Math.max(...targets.map((t) => ctx.measureText(t.text).width)),
        ) +
          w * 0.055,
      )
    : 0;
  el.width = w + pad * 2;
  el.dataset.padding = String(pad);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, el.width, h);
  ctx.drawImage(img, pad, 0, w, h);
  paintLabels(
    ctx,
    targets.map((t) => ({ ...t, x: (pad * 100 + w * t.x) / el.width })),
    Math.min(w, h),
  );
  ctx.translate(pad, 0);
  const r = Math.max(1, Math.min(w, h) * 0.026);
  labels.forEach(([u, v], i) => {
    const x = Math.min(w - r * 1.1, Math.max(r * 1.1, u * w)),
      y = Math.min(h - r * 1.1, Math.max(r * 1.1, v * h));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "white";
    ctx.fill();
    ctx.strokeStyle = "#181928";
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
    ctx.fillStyle = "#181928";
    ctx.font = "bold " + (i > 8 ? 1.16 : 1.38) * r + "px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), x, y + r * 0.06);
  });
}
export function imageInstructions(
  prompt: string,
  style: number,
  targets: FigureLabel[],
  noText: boolean,
  conditions = "",
) {
  const layout = targets
    .filter((t) => t.target && !["手动标注", "请定位"].includes(t.target))
    .map(
      (t) =>
        t.target.slice(0, 38) +
        "约在(" +
        Math.round(t.x) +
        "%," +
        Math.round(t.y) +
        "%)",
    );

  const constraints = conditions.trim().slice(0, 600);
  const instructions = [
    rules[style],
    constraints
      ? "题干条件优先，以下只用于确定画面，不能照抄文字。\n" + constraints
      : "",
    "白底教材插图。逐项对照数量、比例、方位和连接，保持已知数值，不反转方向。箭头起止明确。不要擅加对象、装饰、边框、标题、水印、题目或解答。",
    layout.length
      ? "构图参考：按画布左上为原点、向右向下的百分比定位部位，仅用于布局，图中绝不书写坐标或部位名。" +
        layout.join("，")
      : "",
    noText
      ? "只画干净的无字底图，留出边缘。禁止任何文字、数字、字母、符号标号、公式和标注引线。"
      : "准确标出题目要求的点名、序号、已知数据和单位。用细引线指向相应部位，待求名称仅用题干编号，不得标出答案。",
  ].filter(Boolean);
  const available = 4000 - instructions.join("\n").length - 1;
  const composition = prompt.trim();
  if (composition.length > available)
    throw new Error("绘图条件和布局过长，请精简绘图要求或标注。");
  instructions.splice(constraints ? 2 : 1, 0, composition);
  return instructions.join("\n");
}
export async function storeCanvas(
  el: HTMLCanvasElement,
  signal?: AbortSignal,
): Promise<string> {
  const blob = await new Promise<Blob>((ok, fail) =>
    el.toBlob((b) => (b ? ok(b) : fail(Error("图片转换失败"))), "image/png"),
  );
  signal?.throwIfAborted();
  return (await api("images", "POST", blob, signal)).url;
}
export type DiagramDraft = {
  source: string;
  conditions?: string;
  marks?: Point[];
  blank?: boolean;
  checked?: boolean;
  prompt: string;
  style: number;
  labels: FigureLabel[];
  note: string;
};
export async function storeDiagram(
  img: HTMLImageElement,
  plan: Omit<DiagramDraft, "source">,
  signal?: AbortSignal,
  existingSource?: string,
): Promise<Figure> {
  const el = document.createElement("canvas");
  renderCanvas(el, img, [], []);
  const source = existingSource || (await storeCanvas(el, signal));
  const draft = { ...plan, source };
  let url = source;
  const labels = plan.blank ? [] : plan.labels;
  if (labels.length || plan.marks?.length) {
    renderCanvas(el, img, plan.marks || [], labels);
    url = await storeCanvas(el, signal);
  }
  return { type: "upload", url, generated: true, draft };
}
