import type { Question } from "./board";
import { compact } from "./exact";
import { inferFigure } from "./figures";

// Recalculate only a single unambiguous target. Unsupported forms are left to a teacher.
export function numericCheck(q: Question, option?: string) {
  const s = compact(q.stem),
    answer = compact(option || "").replace(/[。.]$/, "");
  if (
    !answer ||
    /近似|保留|精确到|约为|估计|取整|至少|至多|分别求|(?:求|计算).{0,16}(?:及|与|和|、)|[（(][12一二][)）]/.test(
      s,
    )
  )
    return;
  const f = inferFigure(q.stem);
  if (!f) return;
  const ask =
    s
      .split(/[，。；,;？?]/)
      .filter(Boolean)
      .at(-1) || "";
  let name = "",
    expected: number | undefined,
    unit = "";
  if (
    f.type === "namedTriangle" ||
    f.type === "triangle" ||
    f.type === "rectangle"
  ) {
    const named = f.type === "namedTriangle",
      rect = f.type === "rectangle";
    const a = named ? f.base : f.a,
      b = named ? f.side : f.b;
    const opposite = named ? f.opposite : undefined;
    unit = named ? f.unit : s.match(/\d(cm|mm|m|厘米|毫米|米)/)?.[1] || "";
    if (!Number.isFinite(a + b) || Math.min(a, b) <= 0) return;
    if (/面积/.test(ask) && !/阴影|部分|剩余|增加|比值|比例|表面积/.test(s)) {
      const p = (a + b + (opposite || 0)) / 2;
      expected = opposite
        ? Math.sqrt(p * (p - a) * (p - b) * (p - opposite))
        : (a * b) / (rect ? 1 : 2);
      name = "面积";
      unit = unit ? unit + "²" : "";
    } else if (/周长/.test(ask) && !/比值|比例/.test(s)) {
      name = "周长";
      expected = rect ? 2 * (a + b) : a + b + (opposite || Math.hypot(a, b));
    } else if (!opposite) {
      const hyp = named ? f.vertices.slice(1) : "";
      if (
        rect
          ? /对角线/.test(ask)
          : /斜边/.test(ask) ||
            (hyp &&
              (ask.includes(hyp) || ask.includes([...hyp].reverse().join(""))))
      ) {
        if (/中点|一半|平方|²|中线|斜边上|倍|角度|比值|作高|夹角/.test(ask))
          return;
        name = rect ? "对角线" : "斜边" + hyp;
        expected = Math.hypot(a, b);
      }
    }
  } else if (f.type === "linear" || f.type === "parabola") {
    if (f.type === "parabola" && f.a === 0) return;
    const x = s.match(/(?:当|若|在)x=([+-]?\d+(?:\.\d+)?)(?=时|，|,)/);
    if (x && /函数值|y的?值|y[=为是]|f\([+-]?\d+(?:\.\d+)?\)/.test(ask)) {
      const t = +x[1];
      name = "函数值";
      expected =
        f.type === "linear" ? f.k * t + f.b : f.a * t * t + f.b * t + f.c;
    } else if (f.type === "parabola" && /顶点坐标|顶点的坐标/.test(ask)) {
      const xy = answer.match(
        /^[（(]([+-]?\d+(?:\.\d+)?)[,，]([+-]?\d+(?:\.\d+)?)[)）]$/,
      );
      const h = -f.b / (2 * f.a),
        k = f.c - (f.b * f.b) / (4 * f.a);
      if (
        xy &&
        [h, k].every((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6) &&
        (Math.abs(+xy[1] - h) > 1e-6 || Math.abs(+xy[2] - k) > 1e-6)
      )
        return (
          "配方得到顶点 (" +
          +h.toFixed(3) +
          "，" +
          +k.toFixed(3) +
          ")，与参考答案不符。"
        );
    }
  }
  if (
    expected === undefined ||
    !Number.isFinite(expected) ||
    Math.abs(expected * 1000 - Math.round(expected * 1000)) > 1e-6
  )
    return;
  const m = answer.match(
    /^(?:[A-Z]{2}=|y=)?([+-]?\d+(?:\.\d+)?)(mm|cm|dm|m|毫米|厘米|分米|米)?(²)?$/,
  );
  if (!m) return;
  const normal = (v: string) =>
    v
      .replace("厘米", "cm")
      .replace("分米", "dm")
      .replace("毫米", "mm")
      .replace("米", "m");
  if (m[2] && normal(m[2] + (m[3] || "")) !== normal(unit)) return;
  if (Math.abs(+m[1] - expected) > 1e-6)
    return (
      "按题干计算，" +
      name +
      "应为 " +
      +expected.toFixed(3) +
      unit +
      "，与" +
      (q.choices ? "所选选项" : "参考答案") +
      "不符。"
    );
}
