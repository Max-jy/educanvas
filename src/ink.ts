import type { Pt, Box, Item } from "./board";

export const figures = {
  right: "直角三角形",
  triangle: "三角形",
  rect: "矩形",
  square: "正方形",
  circle: "圆形",
  ellipse: "椭圆",
  line: "直线",
  arrow: "箭头",
};
export type Shape = keyof typeof figures;
export type Kind = Shape | "formula";

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a: Pt, b: Pt, p: Pt) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const midpoint = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// Only substitute complete strokes. The bounding rectangle of a lasso can
// include unrelated handwriting, including strokes across a concave edge.
export function selectedPens(parts: Item[], area: Box, lasso?: Pt[]) {
  const path = new Path2D();
  const ctx = document.createElement("canvas").getContext("2d")!;
  if (lasso) {
    for (const p of lasso) path.lineTo(p[0], p[1]);
    path.closePath();
  }
  const inside = (x: number, y: number) =>
    lasso
      ? ctx.isPointInPath(path, x, y)
      : x >= area.x &&
        y >= area.y &&
        x <= area.x + area.w &&
        y <= area.y + area.h;
  return parts.filter(
    (i) =>
      i.type === "pen" &&
      i.pts?.length &&
      i.pts.every(([x, y], idx, pts) => {
        if (!inside(x + i.x, y + i.y)) return false;
        if (!lasso || !idx) return true;
        const a = pts[idx - 1],
          steps = Math.ceil(Math.hypot(a[0] - x, a[1] - y) / 4);
        for (let j = 1; j < steps; j++)
          if (
            !inside(
              i.x + x + ((a[0] - x) * j) / steps,
              i.y + y + ((a[1] - y) * j) / steps,
            )
          )
            return false;
        return true;
      }),
  );
}

// A separately drawn arrowhead may point either way, independent of pen order.
function findArrow(strokes: Item[], span: number) {
  if (strokes.length < 2 || strokes.length > 3) return;
  for (const shaft of strokes) {
    const a = shaft.pts![0],
      b = shaft.pts!.at(-1)!;
    const length = dist(a, b);
    if (
      length < Math.max(16, 0.78 * span) ||
      shaft.pts!.some((p) => Math.abs(cross(a, b, p)) > 0.06 * length * length)
    )
      continue;
    const wings = strokes.filter((i) => i !== shaft);
    for (const [tail, tip] of [
      [a, b],
      [b, a],
    ]) {
      let low = 0,
        high = 0;
      const near = wings.every((i) => {
        let closest = Infinity;
        for (const [x, y] of i.pts!) {
          const p: Pt = [x + i.x - shaft.x, y + i.y - shaft.y];
          const d = dist(tip, p);
          if (d > length * 0.46) return false;
          closest = Math.min(closest, d);
          const side = cross(tail, tip, p) / length;
          low = Math.min(low, side);
          high = Math.max(high, side);
        }
        return closest < length * 0.11;
      });
      if (near && low < -length * 0.035 && high > length * 0.035) {
        const absolute = ([x, y]: Pt): Pt => [x + shaft.x, y + shaft.y];
        return { tail: absolute(tail), tip: absolute(tip) };
      }
    }
  }
}
// Fit the outside contour of all strokes together, regardless of drawing
// order, gaps at vertices or a small right-angle mark inside the outline.
function hull(points: Pt[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function half(list: Pt[]) {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out.at(-2)!, out.at(-1)!, p) <= 0)
        out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  }
  return [...half(sorted), ...half(sorted.reverse())];
}
function corners(outline: Pt[]) {
  const v = [...outline];
  while (v.length > 3) {
    let least = Infinity,
      index = 0;
    v.forEach((p, i) => {
      const a = v[(i + v.length - 1) % v.length],
        b = v[(i + 1) % v.length];
      const height = Math.abs(cross(a, b, p)) / Math.max(dist(a, b), 0.001);
      if (height < least) {
        least = height;
        index = i;
      }
    });
    v.splice(index, 1);
  }
  return v;
}
function triangleFit(points: Pt[]) {
  const vertices = corners(hull(points));
  if (vertices.length !== 3) return;
  let min = 1,
    right = 0;
  for (const [i, a] of vertices.entries()) {
    const b = vertices[(i + 1) % 3],
      c = vertices[(i + 2) % 3];
    const cosine = Math.abs(
      ((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) /
        (dist(a, b) * dist(a, c)),
    );
    if (cosine < min) {
      min = cosine;
      right = i;
    }
  }
  return {
    vertices: [...vertices.slice(right), ...vertices.slice(0, right)],
    nearRight: min < 0.34,
  };
}

export function inkBounds(strokes: Item[]): Box {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const i of strokes)
    for (const [u, v] of i.pts!) {
      x = Math.min(x, i.x + u);
      y = Math.min(y, i.y + v);
      r = Math.max(r, i.x + u);
      b = Math.max(b, i.y + v);
    }
  return { x, y, w: r - x, h: b - y };
}
export function analyzeInk(strokes: Item[]) {
  const area = inkBounds(strokes);
  const { x, y, w, h } = area;
  const points: Pt[] = [];
  for (const i of strokes) {
    const path = i.pts!;
    const step = Math.max(1, Math.ceil(path.length / 160));
    for (let j = 0; j < path.length; j += step)
      points.push([path[j][0] + i.x - x, path[j][1] + i.y - y]);
    points.push([path.at(-1)![0] + i.x - x, path.at(-1)![1] + i.y - y]);
  }
  const span = Math.max(w, h, 1);
  const arrow = findArrow(strokes, span);
  const normalized = points.map(([u, v]): Pt => [u / (w || 1), v / (h || 1)]);
  const outline = hull(normalized);
  const triangle = triangleFit(outline);
  const vertices = triangle?.vertices.map(([u, v]): Pt => [u * w, v * h]);
  const actual = vertices && triangleFit(vertices);
  const first = points[0],
    last = points.at(-1)!;
  const lineError =
    points.reduce((sum, p) => sum + Math.abs(cross(first, last, p)), 0) /
    points.length /
    (span * span);
  function guess(): Shape | undefined {
    if (span < 7) return;
    if (
      dist(first, last) > span * 0.72 &&
      lineError < 0.044 &&
      strokes.length === 1
    )
      return "line";
    if (Math.min(w, h) < 6 || strokes.length > 8) return;
    const equal = Math.min(w, h) / span > 0.86;
    const angles = new Set<number>();
    let onEllipse = 0,
      onBox = 0;
    for (const [u, v] of normalized) {
      if (Math.abs(Math.hypot(2 * u - 1, 2 * v - 1) - 1) < 0.16) onEllipse++;
      if (Math.min(u, 1 - u, v, 1 - v) < 0.105) onBox++;
      angles.add(
        Math.floor(((Math.atan2(v - 0.5, u - 0.5) + Math.PI) * 6) / Math.PI) %
          12,
      );
    }
    // Check how well each hypothesised edge is supported, so open V shapes
    // and separated characters are not mistaken for closed triangles.
    const supported = (v: Pt[]) =>
      v.every((a, j) => {
        const b = v[(j + 1) % v.length];
        return normalized.some((p) => dist(p, midpoint(a, b)) < 0.21);
      });
    const box: Pt[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    if (
      onBox > points.length * 0.76 &&
      box.every((c) => outline.some((p) => dist(c, p) < 0.18)) &&
      supported(box)
    )
      return equal ? "square" : "rect";
    if (angles.size >= 10 && onEllipse > points.length * 0.76)
      return equal ? "circle" : "ellipse";
    const tri = triangle?.vertices;
    if (
      actual &&
      tri &&
      supported(tri) &&
      Math.abs(cross(tri[0], tri[1], tri[2])) > 0.52
    ) {
      const near = normalized.filter((p) =>
        tri.some((a, k) => {
          const b = tri[(k + 1) % 3];
          return Math.abs(cross(a, b, p)) < 0.095 * dist(a, b);
        }),
      );
      if (near.length >= normalized.length * 0.69)
        return actual.nearRight ? "right" : "triangle";
    }
  }
  const preferred: Shape | undefined = arrow ? "arrow" : guess();
  return { area, preferred, vertices: actual?.vertices, first, last, arrow };
}

type Analysis = ReturnType<typeof analyzeInk>;
export function cleanShape(
  fit: Analysis,
  kind: Shape,
  pen: Item,
  corner = 0,
): Item {
  const { area, vertices, first, last } = fit;
  const { x, y } = area;
  const w = Math.max(2, area.w),
    h = Math.max(2, area.h);
  const base = {
    id: crypto.randomUUID(),
    color: pen.color,
    size: pen.size,
    x,
    y,
    w,
    h,
  };
  if (kind === "triangle" || kind === "right") {
    const pts: Pt[] = vertices || [
      [0, h],
      [0, 0],
      [w, h],
    ];
    let [a, b, c] = pts;
    if (kind === "right") {
      if (corner) {
        const dx = corner === 2 || corner === 3 ? w : 0,
          dy = corner >= 3 ? h : 0;
        a = [dx, dy];
        b = [w - dx, dy];
        c = [dx, h - dy];
      } else {
        // Rotate the two legs by equal and opposite amounts to make 90°.
        const theta = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const turn = Math.sign(cross(a, b, c)) || 1;
        const diff =
          Math.atan2(c[1] - a[1], c[0] - a[0]) - theta - (turn * Math.PI) / 2;
        let t = theta + Math.atan2(Math.sin(diff), Math.cos(diff)) / 2;
        const snapped = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
        if (Math.abs(snapped - t) < 0.17) t = snapped;
        const cos = Math.cos(t),
          sin = Math.sin(t);
        const u = dist(a, b),
          v = dist(a, c);
        b = [a[0] + cos * u, a[1] + sin * u];
        c = [a[0] - turn * sin * v, a[1] + turn * cos * v];
      }
    }
    const result = [a, b, c],
      left = Math.min(...result.map((p) => p[0])),
      top = Math.min(...result.map((p) => p[1]));
    const width = Math.max(...result.map((p) => p[0])) - left,
      height = Math.max(...result.map((p) => p[1])) - top;
    return {
      ...base,
      type: "triangle",
      rightAngle: kind === "right",
      x: x + (w - width) / 2,
      y: y + (h - height) / 2,
      w: width,
      h: height,
      pts: result.map(([u, v]) => [u - left, v - top]),
    };
  }
  if (kind === "line" || kind === "arrow") {
    if (fit.arrow) {
      const { tail, tip } = fit.arrow;
      return cleanShape(
        {
          ...fit,
          arrow: undefined,
          first: tail,
          last: tip,
          area: {
            x: Math.min(tail[0], tip[0]),
            y: Math.min(tail[1], tip[1]),
            w: Math.abs(tip[0] - tail[0]),
            h: Math.abs(tip[1] - tail[1]),
          },
        },
        kind,
        pen,
      );
    }
    const horizontal = area.h < area.w * 0.09,
      vertical = area.w < area.h * 0.09;
    return {
      ...base,
      type: kind,
      x: x + (vertical ? area.w / 2 : 0),
      y: y + (horizontal ? area.h / 2 : 0),
      w: vertical ? 0 : w,
      h: horizontal ? 0 : h,
      flip: first[0] > last[0],
      reverse: first[1] > last[1],
    };
  }
  const type = kind === "circle" || kind === "ellipse" ? "ellipse" : "rect";
  if (kind === "square" || kind === "circle") {
    const side = (w + h) / 2;
    return {
      ...base,
      type,
      x: x + (w - side) / 2,
      y: y + (h - side) / 2,
      w: side,
      h: side,
    };
  }
  return { ...base, type };
}
