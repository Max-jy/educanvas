import type { Figure } from "./figures";

type Named = {
  type: "namedTriangle";
  vertices: string;
  base: number;
  side: number;
  opposite?: number;
  unit: string;
};
export type Exact =
  | Named
  | { type: "linear"; k: number; b: number }
  | { type: "incline"; angle: number };
export function compact(s: string) {
  return s
    .replace(/\\(?:left|right|,|;|!|quad)|\\[()[\]]|[\s$]/g, "")
    .replace(/\\(?:mathrm|text)\{([a-zA-Z]+)\}/g, "$1")
    .replace(/[−－]/g, "-")
    .replace(/\\(?:triangle|Delta)/g, "△")
    .replace(/\\angle/g, "∠")
    .replace(/\^\{?2\}?/g, "²")
    .replace(/\^?\{?\\circ\}?/g, "°")
    .replace(/(\d)度/g, "$1°")
    .replace(/\\perp/g, "⊥");
}
const units: Record<string, string> = {
  米: "m",
  厘米: "cm",
  毫米: "mm",
  分米: "dm",
};
export function parseTriangle(s: string): Named | undefined {
  const name = s.match(/(?:△|三角形)([A-Z]{3})(?![A-Z])/);
  if (
    !name ||
    new Set(name[1]).size !== 3 ||
    /相似|全等|中点|角平分线|垂足|中线|内切|外接|外角|延长|折叠|辅助线|旋转|翻折|坐标|立体|高线|圆|作图|画出|作出|证明|垂线|平行|∥/.test(
      s,
    )
  )
    return;
  const vertices = name[1];
  const givens = [
    ...s.matchAll(
      /([A-Z])([A-Z])(?:长)?(?:=|为|是)(\d+(?:\.\d+)?)(cm|mm|dm|m|厘米|毫米|分米|米)?(?=[，。；,、;求则的？?和与]|$)/g,
    ),
  ];
  if (givens.length !== 2 && givens.length !== 3) return;
  const map = new Map<string, number>(),
    key = (a: string, b: string) => [a, b].sort().join("");
  const measures = givens.map((m) => units[m[4]] || m[4] || "");
  if (new Set(measures).size !== 1) return;
  for (const [, a, b, v] of givens) {
    if (
      a === b ||
      !vertices.includes(a) ||
      !vertices.includes(b) ||
      !(+v > 0) ||
      +v > 10000 ||
      map.has(key(a, b))
    )
      return;
    map.set(key(a, b), +v);
  }
  const angle = s.match(/∠([A-Z]{1,3})(?:=|为|是)(?:90°|直角)/);
  const perp = s.match(/([A-Z]{2})⊥([A-Z]{2})/);
  let right = angle?.[1].length === 3 ? angle[1][1] : angle?.[1];
  if (perp) {
    const common = [...perp[1]].filter((p) => perp[2].includes(p));
    if (
      common.length !== 1 ||
      [...(perp[1] + perp[2])].some((p) => !vertices.includes(p)) ||
      (right && right !== common[0])
    )
      return;
    right = common[0];
  }
  if (
    /∠[A-Z]{1,3}(?:=|为|是)\d+(?:\.\d+)?°/.test(
      s.replace(angle?.[0] || "", ""),
    ) ||
    (/直角三角形/.test(s) && !right)
  )
    return;
  if (right) {
    if (
      !vertices.includes(right) ||
      right.length !== 1 ||
      (angle?.[1].length === 3 &&
        (new Set([...vertices, ...angle[1]]).size !== 3 ||
          new Set(angle[1]).size !== 3))
    )
      return;
    const [u, v] = [...vertices].filter((p) => p !== right);
    const base = map.get(key(right, u)),
      side = map.get(key(right, v)),
      hyp = map.get(key(u, v));
    if (
      !base ||
      !side ||
      (hyp && Math.abs(Math.hypot(base, side) - hyp) > 1e-7)
    )
      return;
    return {
      type: "namedTriangle",
      vertices: right + u + v,
      base,
      side,
      unit: measures[0],
      ...(hyp ? { opposite: hyp } : {}),
    };
  }
  if (map.size !== 3) return;
  const [[ab, base]] = Array.from(map).sort((a, b) => b[1] - a[1]);
  const top = [...vertices].find((p) => !ab.includes(p))!;
  const side = map.get(key(ab[0], top))!,
    opposite = map.get(key(ab[1], top))!;
  if (side + opposite <= base) return;
  return {
    type: "namedTriangle",
    vertices: ab + top,
    base,
    side,
    opposite,
    unit: measures[0],
  };
}
export function parseExact(s: string): Figure | undefined {
  if (/画出|作图|作出|描点|画函数|补全|补画|绘制|手绘/.test(s)) return;
  const tri = parseTriangle(s);
  if (tri) return tri;
  if (
    /斜面/.test(s) &&
    /物块|木块|滑块|小块/.test(s) &&
    !/弹簧|滑轮|绳|拉力|推力|挡板|两个|两块|左高|向左|传送带|小车|叠放|连接|电场|磁场|受力图|图甲|图乙|水平力|斜劈|圆弧/.test(
      s,
    )
  ) {
    const a = s.match(
      /(?:倾角|斜面与水平面?的?夹角)(?:θ)?(?:为|是|=)?(\d+(?:\.\d+)?)°/,
    );
    if (a && s.match(/°/g)?.length === 1)
      return { type: "incline", angle: +a[1] };
  }
  if (
    /交于|交点|切线|平移|旋转|两条|分段|区间|范围|定义域|[<>≤≥]|图象与|图像与|直线与/.test(
      s,
    ) ||
    s.match(/(?:y|f\(x\))=/g)?.length !== 1
  )
    return;
  const expr = s.match(
    /(?:y|f\(x\))=([^，。；,;？?的求则图在与经过当是]+)(?=[，。；,;？?的求则图在与经过当是]|$)/,
  )?.[1];
  if (!expr) return;
  const coeff = (v: string) => Number(/^[+-]?$/.test(v) ? v + "1" : v);
  const line = expr.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x([+-]\d+(?:\.\d+)?)?$/);
  if (line)
    return { type: "linear", k: coeff(line[1]), b: Number(line[2] || 0) };
  const vertex = expr.match(
    /^([+-]?(?:\d+(?:\.\d+)?)?)\(x([+-]\d+(?:\.\d+)?)\)²([+-]\d+(?:\.\d+)?)?$/,
  );
  if (vertex) {
    const a = coeff(vertex[1]),
      u = +vertex[2];
    return {
      type: "parabola",
      a,
      b: 2 * a * u,
      c: a * u * u + Number(vertex[3] || 0),
    };
  }
}
function line(x: number, y: number, u: number, v: number, style = "") {
  return '<path d="M' + x + " " + y + "L" + u + " " + v + '" ' + style + "/>";
}
function text(x: number, y: number, v: string) {
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="middle" fill="#18233a" stroke="white" stroke-width="3" paint-order="stroke">' +
    v +
    "</text>"
  );
}
export function exactArt(f: Exact) {
  if (f.type === "namedTriangle") {
    const { base: a, side: b, opposite: c, vertices: v, unit } = f;
    if (
      typeof v !== "string" ||
      !/^[A-Z]{3}$/.test(v) ||
      new Set(v).size !== 3 ||
      typeof unit !== "string" ||
      !/^(?:mm|cm|dm|m)?$/.test(unit) ||
      ![a, b, ...(c === undefined ? [] : [c])].every(
        (n) =>
          Number.isFinite(n) && n > 0 && n <= 10000 && String(n).length <= 6,
      )
    )
      return "";
    const offset = c ? (a * a + b * b - c * c) / (2 * a) : 0,
      height = Math.sqrt(b * b - offset * offset);
    if (!Number.isFinite(height) || offset < 0 || offset > a || height <= 0)
      return "";
    const scale = Math.min(204 / a, 113 / height),
      w = a * scale,
      h = height * scale;
    if (Math.min(w, h) < 39) return "";
    const x = 180 - w / 2,
      y = 92 + h / 2,
      u = x + offset * scale,
      t = y - h;
    return (
      line(x, y, x + w, y) +
      line(x, y, u, t) +
      line(u, t, x + w, y) +
      (c
        ? text((u + x + w) / 2 + 27, (t + y) / 2 - 5, String(c) + unit)
        : '<path d="M' + x + " " + (y - 12) + 'h12v12"/>') +
      text(x - 13, y + 6, v[0]) +
      text(x + w + 13, y + 6, v[1]) +
      text(u, t - 9, v[2]) +
      text(x + w / 2, y + 22, String(a) + unit) +
      text((u + x) / 2 - 32, (t + y) / 2 + 2, String(b) + unit)
    );
  }
  if (f.type === "incline") {
    if (!Number.isFinite(f.angle) || f.angle < 14 || f.angle > 64) return "";
    const rad = (f.angle * Math.PI) / 180,
      len = Math.min(247 / Math.cos(rad), 129 / Math.sin(rad)),
      w = len * Math.cos(rad),
      h = len * Math.sin(rad);
    const x = 180 - w / 2,
      y = 159;
    return (
      line(x - 15, y, x + w + 16, y) +
      line(x + w, y, x + w, y - h) +
      line(x, y, x + w, y - h) +
      '<path d="M' +
      (x + 36) +
      " " +
      y +
      "A36 36 0 0 0 " +
      (x + 36 * Math.cos(rad)) +
      " " +
      (y - 36 * Math.sin(rad)) +
      '"/>' +
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(-" +
      f.angle +
      ')"><rect x="' +
      (len * 0.64 - 20) +
      '" y="-27" width="40" height="27" fill="#f1f3f7"/></g>' +
      text(
        x + 69 * Math.cos(rad / 2),
        y - 69 * Math.sin(rad / 2) + 5,
        f.angle + "°",
      )
    );
  }
  if (
    f.type !== "linear" ||
    ![f.k, f.b].every(Number.isFinite) ||
    Math.abs(f.k) < 0.05 ||
    Math.abs(f.k) > 20 ||
    Math.abs(f.b) > 100
  )
    return "";
  const span = Math.max(3, Math.ceil(Math.abs(f.b / f.k) * 1.5)),
    upper = span * Math.abs(f.k) + Math.abs(f.b);
  const ox = 180,
    oy = 92,
    dx = 134 / span,
    dy = 67 / upper;
  const arrow = 'marker-end="url(#tip)"';
  let art =
    line(18, oy, 331, oy, arrow) +
    line(ox, 173, ox, 9, arrow) +
    text(344, oy + 5, "x") +
    text(163, 18, "y") +
    text(166, f.b - (f.k * 14) / dx < 0 ? oy - 8 : oy + 18, "O");
  for (const axis of ["x", "y"]) {
    const range = axis === "x" ? span : upper;
    const step =
      [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find(
        (n) => range / n <= (axis === "x" ? 5 : 3),
      ) || 200;
    for (let i = -Math.floor(range / step); i <= range / step; i++) {
      if (!i) continue;
      const val = +(i * step).toFixed(2),
        x = ox + val * dx,
        y = oy - val * dy;
      if (axis === "x") art += line(x, oy, x, oy - 4);
      else art += line(ox, y, ox + 4, y);
    }
    if (axis === "x")
      art += text(
        ox + step * dx,
        f.k * step + f.b < 0 ? oy - 8 : oy + 18,
        String(step),
      );
    else
      art += text(
        ox +
          (Math.abs(f.b - (18 / dx) * f.k - step) <
          Math.abs(f.b + (18 / dx) * f.k - step)
            ? 18
            : -18),
        oy - step * dy + 5,
        String(step),
      );
  }
  return (
    art +
    line(
      ox - 134,
      oy - (-span * f.k + f.b) * dy,
      ox + 134,
      oy - (span * f.k + f.b) * dy,
      'stroke-width="2.4"',
    )
  );
}
