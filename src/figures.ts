import { compact, parseExact, exactArt, type Exact } from "./exact";
import type { DiagramDraft } from "./drawingTools";
import { plateSrc, type Plate } from "./plates";
export type Figure =
  | Exact
  | { type: "plate"; key: Plate }
  | { type: "upload"; url: string; generated?: boolean; draft?: DiagramDraft }
  | { type: "triangle" | "rectangle"; a: number; b: number }
  | {
      type: "reflection";
      angle: number;
      reference: "mirror" | "normal" | "rays";
    }
  | {
      type: "refraction";
      fromWater: boolean;
      angle: number;
      water: number;
      air: number;
    }
  | { type: "parabola"; a: number; b: number; c: number }
  | { type: "ruler"; start: number; end: number };

export const names = {
  namedTriangle: "带标注三角形",
  linear: "一次函数图像",
  incline: "斜面与物块",
  plate: "学科图",
  upload: "本地图片",
  triangle: "直角三角形",
  rectangle: "矩形对角线",
  reflection: "光的反射",
  refraction: "水面折射",
  parabola: "二次函数图像",
  ruler: "刻度尺读数",
};
export function inferFigure(stem: string): Figure | undefined {
  const s = compact(stem);
  if (/画出|作图|作出|描点|画函数|补全|补画|绘制|手绘/.test(s)) return;
  const exact = parseExact(s);
  if (exact) return exact;
  const optical = waterRefraction(s);
  if (optical) return optical;
  const rect = s.match(
    /(?:矩形|长方形)(?:花圃|场地|纸片)?的?宽(?:为|是)?(\d+(?:\.\d+)?)(cm|m|厘米|米|mm)?[，,、]长(?:为|是)?(\d+(?:\.\d+)?)(cm|m|厘米|米|mm)?[，。；,、].{0,20}对角线/,
  );
  if (rect && (!rect[2] || rect[2] === rect[4]) && !/作图|画出/.test(s))
    return { type: "rectangle", a: +rect[3], b: +rect[1] };
  const tri = s.match(
    /两条?直角边(?:的长|长)?(?:分别)?(?:为|是)(\d+(?:\.\d+)?)(cm|m|厘米|米|mm)?(?:、|，|和|与|,)(\d+(?:\.\d+)?)(cm|m|厘米|米|mm)?(?=[，。；,、求？则的]|$)/,
  );
  if (
    tri &&
    (!tri[2] || tri[2] === tri[4]) &&
    !/斜边作|作图|画出|三角形[A-Z]|中点|角平分线|垂足|内切圆|外接圆/.test(s)
  )
    return { type: "triangle", a: +tri[1], b: +tri[3] };
  if (
    /镜面|平面镜|反射/.test(s) &&
    !/折射|作图|画出|两面|两块|竖直|倾斜|旋转|转动|山崖|回声|两束|两条光线|第二次|成像|凸面镜|凹面镜/.test(
      s,
    )
  ) {
    for (const [reference, re] of [
      ["normal", /入射角(?:为|是|等于|=)(\d+(?:\.\d+)?)°/],
      [
        "mirror",
        /(?:入射光线|光线|光束|束光)与(?:水平)?镜面(?:的夹角为|成)(\d+(?:\.\d+)?)°/,
      ],
      ["rays", /入射光线与反射光线的夹角为(\d+(?:\.\d+)?)°/],
    ] as const) {
      const match = s.match(re);
      if (match) return { type: "reflection", reference, angle: +match[1] };
    }
  }
  const quad = s.match(
    /(?:y|f\(x\))=([+-]?\d*)x²([+-]\d*x)?([+-]\d+)?(?=[，,。；的求？图则]|$)/,
  );
  if (
    quad &&
    !/画出|作出|描点|作图|画函数|与直线|两条抛物线|交于|切线|平移|旋转|定义域|[<>≤≥]|分段/.test(
      s,
    ) &&
    s.match(/(?:y|f\(x\))=/g)?.length === 1
  ) {
    const coeff = (v: string) => Number(/^[+-]?$/.test(v) ? v + "1" : v);
    return {
      type: "parabola",
      a: coeff(quad[1]),
      b: quad[2] ? coeff(quad[2].slice(0, -1)) : 0,
      c: Number(quad[3] || 0),
    };
  }
}

// Only a single horizontal water/air boundary with an explicit incident
// angle and water index. Do not invent missing data or resolve total reflection.
function waterRefraction(s: string): Figure | undefined {
  if (
    !/折射/.test(s) ||
    /两束|两条|反射光线|全反射|玻璃|作图|画出|作出|水槽|棱镜|向左|右侧|左侧|多次|临界角|折射角(?:为|是|=)\d/.test(
      s,
    )
  )
    return;
  const fromWater =
    /(?:从|由)水(?:中|下)?(?:斜|沿法线)?(?:射向|射入|进入|入射到)空气/.test(s);
  const fromAir = /(?:从|由)空气中?斜?(?:射向|射入|进入|入射到)水/.test(s);
  if (fromWater === fromAir) return;
  const angles = [...s.matchAll(/入射角(?:为|是|等于|=)?(\d+(?:\.\d+)?)°/g)];
  if (angles.length !== 1) return;
  const index = (medium: string) => {
    const prefix =
      "(?:n_?" + medium + "|" + medium + "的?折射率(?:n_?" + medium + "|n)?)";
    const value = s
      .replace(/\\frac\{(\d+)\}\{(\d+)\}/g, "$1/$2")
      .replace(/[{}]/g, "")
      .match(
        new RegExp(
          prefix + "(?:为|是|取|=|约为)?(\\d+(?:\\.\\d+)?)(?:/(\\d+))?",
        ),
      );
    return value ? Number(value[1]) / Number(value[2] || 1) : undefined;
  };
  const water = index("水");
  const air = index("空气") ?? (/空气的?折射率|n_?空气/.test(s) ? NaN : 1);
  if (!water) return;
  return { type: "refraction", angle: +angles[0][1], fromWater, water, air };
}

function path(d: string, attrs = "") {
  return '<path d="' + d + '" ' + attrs + "/>";
}
function label(x: number, y: number, t: string | number) {
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" stroke="white" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" fill="#18233a" text-anchor="middle">' +
    t +
    "</text>"
  );
}
const arrow = 'marker-end="url(#tip)"';
export function figureSrc(f?: Figure): string {
  if (!f) return "";
  if (f.type === "plate") return plateSrc(f.key);
  if (f.type === "upload")
    return /^\/images\/[a-f0-9-]+\.png$/.test(f.url) ? f.url : "";
  let art = "";
  if (f.type === "namedTriangle" || f.type === "incline" || f.type === "linear")
    art = exactArt(f);
  else if (f.type === "triangle" || f.type === "rectangle") {
    const { a, b } = f;
    if (
      ![a, b].every((v) => Number.isFinite(v) && v > 0 && v <= 100000) ||
      Math.max(a / b, b / a) > 6
    )
      return "";
    const scale = Math.min(235 / a, 118 / b),
      w = a * scale,
      h = b * scale,
      x = 188 - w / 2,
      y = 85 + h / 2;
    art =
      path("M" + x + " " + y + "v-" + h + "l" + w + " " + h + "Z") +
      path("M" + x + " " + (y - 11) + "h11v11") +
      label(x + w / 2, y + 22, a) +
      label(x - 29, y - h / 2 + 5, b);
    if (f.type === "rectangle")
      art += path("M" + x + " " + (y - h) + "h" + w + "v" + h);
  } else if (f.type === "refraction") {
    const { angle, water, air, fromWater } = f;
    if (
      typeof fromWater !== "boolean" ||
      ![angle, water, air].every(Number.isFinite) ||
      angle < 5 ||
      angle > 82 ||
      air < 1 ||
      air > 1.02 ||
      water <= air ||
      water > 1.5
    )
      return "";
    const i = (angle * Math.PI) / 180;
    const r = Math.asin(Math.sin(i) * (fromWater ? water / air : air / water));
    if (!Number.isFinite(r) || r > 1.45) return "";
    const sign = fromWater ? 1 : -1;
    const point = (a: number, side: number, d: number) =>
      [180 + side * Math.sin(a) * d, 92 - side * sign * Math.cos(a) * d].join(
        " ",
      );
    const radius = (a: number) => Math.min(138, 78 / Math.cos(a));
    art =
      path("M16 92H344") +
      path("M180 6V178", 'stroke-dasharray="5 4" stroke-width="1.3"') +
      path(
        "M" + point(i, -1, radius(i)) + "L" + point(i, -1, radius(i) * 0.64),
        arrow,
      ) +
      path(
        "M" +
          point(i, -1, radius(i) * 0.64) +
          "L180 92L" +
          point(r, 1, radius(r) * 0.73),
        arrow,
      ) +
      path("M" + point(r, 1, radius(r) * 0.73) + "L" + point(r, 1, radius(r))) +
      path(
        "M" +
          point(0, -1, 28) +
          "A28 28 0 0 " +
          (fromWater ? 1 : 0) +
          " " +
          point(i, -1, 28),
        'stroke-width="1.3"',
      ) +
      label(
        180 - Math.max(21, 52 * Math.sin(i / 2)),
        97 + sign * 52 * Math.cos(i / 2),
        angle + "°",
      ) +
      label(42, 26, "空气") +
      label(42, 169, "水");
  } else if (f.type === "reflection") {
    const { angle, reference } = f;
    const deg =
      reference === "mirror"
        ? 90 - angle
        : reference === "rays"
          ? angle / 2
          : angle;
    if (!Number.isFinite(angle) || deg < 6 || deg > 82) return "";
    const rad = (deg * Math.PI) / 180;
    const pt = (a: number, r: number) =>
      [180 + Math.sin(a) * r, 147 - Math.cos(a) * r].join(" ");
    const from = reference === "mirror" ? -Math.PI / 2 : -rad,
      to = reference === "rays" ? rad : reference === "mirror" ? -rad : 0;
    const middle = (from + to) / 2;
    art =
      path("M28 147H332") +
      path("M180 147V12", 'stroke-dasharray="5 4" stroke-width="1.3"') +
      Array.from({ length: 30 }, (_, i) =>
        path("M" + (34 + i * 10) + " 147l-6 8", 'stroke-width="1.2"'),
      ).join("") +
      path("M" + pt(-rad, 130) + " L" + pt(-rad, 66), arrow) +
      path("M" + pt(-rad, 66) + " L180 147 L" + pt(rad, 74), arrow) +
      path("M" + pt(rad, 74) + " L" + pt(rad, 130)) +
      path(
        "M" + pt(from, 41) + " A41 41 0 0 1 " + pt(to, 41),
        'stroke-width="1.4"',
      ) +
      label(
        180 + Math.sin(middle) * 90,
        Math.min(140, 151 - Math.cos(middle) * 90),
        angle + "°",
      ) +
      label(180, 176, "平面镜");
  } else if (f.type === "ruler") {
    const { start, end } = f;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      end > 100
    )
      return "";
    const x = 30 + 3 * start,
      w = 3 * (end - start);
    art =
      path("M20 86H340V139H20Z") +
      path("M" + x + " 80v-24h" + w + "v24Z", 'fill="#d6dce6"') +
      path("M" + x + " 80v8m" + w + " -8v8", 'stroke-dasharray="2 2"') +
      Array.from(
        { length: 101 },
        (_, i) =>
          path(
            "M" + (30 + i * 3) + " 86v" + (i % 10 ? (i % 5 ? 8 : 14) : 20),
            'stroke-width="1"',
          ) + (i % 10 ? "" : label(30 + i * 3, 125, i / 10)),
      ).join("") +
      label(320, 161, "cm");
  } else if (f.type === "parabola") {
    const { a, b, c } = f;
    if (
      !a ||
      ![a, b, c].every((v) => Number.isFinite(v) && Math.abs(v) <= 1000)
    )
      return "";
    const h = -b / (2 * a),
      k = c - (b * b) / (4 * a),
      r = Math.sqrt((Math.abs(k) + 5) / Math.abs(a));
    if (!Number.isFinite(h) || !Number.isFinite(r) || Math.abs(h) > 100)
      return "";
    const left = Math.min(-1, h - r),
      right = Math.max(1, h + r),
      low = Math.min(-2, k, k + a * r * r),
      high = Math.max(2, k, k + a * r * r);
    const X = (x: number) => 30 + ((x - left) * 292) / (right - left),
      Y = (y: number) => 154 - ((y - low) * 131) / (high - low);
    const ox = X(0),
      oy = Y(0);
    art =
      path("M14 " + oy + "H340", arrow) +
      path("M" + ox + " 169V8", arrow) +
      label(348, oy + 5, "x") +
      label(ox - 14, 16, "y") +
      label(
        ox - 12,
        a * (12 / (X(1) - ox)) ** 2 - (b * 12) / (X(1) - ox) + c < 0
          ? oy - 9
          : oy + 17,
        "O",
      ) +
      path(
        "M" +
          X(h - r) +
          " " +
          Y(k + a * r * r) +
          "Q" +
          X(h) +
          " " +
          Y(k - a * r * r) +
          " " +
          X(h + r) +
          " " +
          Y(k + a * r * r),
        'stroke-width="2.4"',
      );
  }
  if (!art) return "";
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="184" viewBox="0 0 360 184"><defs><marker id="tip" orient="auto" markerWidth="6" markerHeight="6" refX="5" refY="3"><path d="M0 0L6 3L0 6Z" fill="#18233a"/></marker></defs><rect width="360" height="184" fill="white"/><g stroke="#18233a" stroke-width="2" fill="none" stroke-linejoin="round" font-family="Arial, Microsoft YaHei, sans-serif" font-size="16">' +
        art +
        "</g></svg>",
    )
  );
}

export function autoFigure(stem: string, provided?: Figure) {
  const f =
    provided?.type === "ruler" || provided?.type === "plate"
      ? provided
      : inferFigure(stem);
  return figureSrc(f) ? f : undefined;
}

export async function imageBlob(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("请选择 PNG、JPEG 或 WebP 图片");
  const img = await createImageBitmap(file),
    cn = document.createElement("canvas"),
    z = Math.min(1, 2400 / Math.max(img.width, img.height));
  cn.width = Math.max(1, img.width * z);
  cn.height = Math.max(1, img.height * z);
  cn.getContext("2d")!.drawImage(img, 0, 0, cn.width, cn.height);
  img.close();
  return new Promise<Blob>((ok, fail) =>
    cn.toBlob((b) => (b ? ok(b) : fail(Error("图片解码失败")))),
  );
}
export function refersToDiagram(stem: string) {
  const t = stem.replace(/\s+/g, "");
  return /如图|如下图|下图|右图|左图|上图|附图|图中|见图|读图|据图|看图|对照图|观察图|图所示|图示|图[一二三四五1-9甲乙丙丁]\s*[中为是所]|(?:观察|读|分析|依据|根据|结合|参照|下列|下方|下面).{0,20}(?:示意图|结构图|剖面图|装置图|电路图|坐标图|统计图|分布图|地形图|曲线图|流程图)/.test(
    t,
  );
}
