import type { Item, Pt } from "./board";
import { inkBounds } from "./ink";

// A conservative offline fallback for isolated one-line symbols. Compare
// sampled outlines in both directions so stroke order and speed do not matter.
const forms: Record<string, string> = {
  "0": "50 0 20 5 0 40 5 80 25 100 75 100 100 75 100 25 80 5 50 0",
  "2": "0 20 20 0 75 0 100 20 80 45 0 100 100 100",
  "3": "0 8 50 0 92 10 100 30 48 48 90 56 100 80 72 100 0 94",
  "4": "75 100 75 0 0 65 100 65",
  "5": "100 0 12 0 0 48 60 40 96 54 100 80 60 100 0 90",
  "6": "85 0 22 25 0 68 25 100 78 96 100 70 77 48 24 48 0 68",
  "7": "0 0 100 0 28 100",
  "8": "45 48 0 20 28 0 80 4 94 23 0 74 20 100 80 98 100 77 45 48",
  "9": "88 42 40 50 0 28 20 0 74 0 100 26 62 100",
  "+": "0 50 100 50|50 0 50 100",
  x: "0 0 100 100|0 100 100 0",
  "=": "0 0 100 0|0 100 100 100",
};
function sample(paths: Pt[][]) {
  const out: Pt[] = [];
  for (const path of paths) {
    for (let j = 1; j < path.length; j++) {
      const [x, y] = path[j - 1],
        dx = path[j][0] - x,
        dy = path[j][1] - y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 9));
      for (let k = 0; k < steps; k++)
        out.push([x + (dx * k) / steps, y + (dy * k) / steps]);
    }
    if (path.length) out.push(path.at(-1)!);
  }
  return out;
}
const references = Object.entries(forms).map(([symbol, shape]) => ({
  symbol,
  points: sample(
    shape
      .split("|")
      .map((path) =>
        Array.from(path.matchAll(/(\d+) (\d+)/g), (m) => [+m[1], +m[2]] as Pt),
      ),
  ),
}));
function distance(a: Pt[], b: Pt[]) {
  let total = 0;
  for (const [x, y] of a) {
    let best = Infinity;
    for (const p of b) best = Math.min(best, (x - p[0]) ** 2 + (y - p[1]) ** 2);
    total += Math.sqrt(best);
  }
  return total / a.length;
}
function symbol(group: Item[]) {
  const { x, y, w, h } = inkBounds(group);
  if (Math.max(w, h) < 4) return;
  if (w < h * 0.2 && group.length === 1) return "1";
  if (h < w * 0.16 && group.length === 1) return "-";
  if (!w || !h || group.length > 3) return;
  const path = sample(
    group.map((i) =>
      i
        .pts!.filter(
          (_, j, a) => j % Math.ceil(a.length / 60) === 0 || j === a.length - 1,
        )
        .map(([u, v]) => [
          ((u + i.x - x) * 100) / w,
          ((v + i.y - y) * 100) / h,
        ]),
    ),
  );
  let best = 23,
    match;
  for (const { symbol, points } of references) {
    const error = distance(points, path) + distance(path, points);
    if (error < best) {
      best = error;
      match = symbol;
    }
  }
  return match;
}
function row(pens: Item[]) {
  const ordered = [...pens].sort((a, b) => a.x - b.x);
  const groups: Item[][] = [];
  let right = -Infinity;
  for (const pen of ordered) {
    if (pen.x >= right - Math.min(2, pen.w * 0.15)) groups.push([]);
    groups.at(-1)!.push(pen);
    right = Math.max(right, pen.x + pen.w);
  }
  const chars = groups.map(symbol);
  if (chars.some((c) => !c)) return "";
  const expression = chars.join("");
  return /^[0-9x]+(?:[+\-=][0-9x]+)*=?$/.test(expression) ? expression : "";
}
export function simpleExpression(pens: Item[]) {
  if (pens.length < 2 || pens.length > 36) return "";
  const area = inkBounds(pens);
  for (const outer of pens) {
    const b = inkBounds([outer]);
    if (b.w < area.w * 0.8) continue;
    const rest = pens.filter((i) => i !== outer);
    if (b.h < b.w * 0.12) {
      const above = rest.filter((i) => i.y + i.h <= b.y + 2);
      const below = rest.filter((i) => i.y >= b.y + b.h - 2);
      if (
        !above.length ||
        !below.length ||
        above.length + below.length !== rest.length
      )
        continue;
      const top = row(above),
        bottom = row(below);
      if (top && bottom) return "\\frac{" + top + "}{" + bottom + "}";
    } else if (b.h > area.h * 0.88 && b.w > b.h) {
      const inside = inkBounds(rest);
      const p = outer.pts!.map(([x, y]) => [
        (x + outer.x - b.x) / b.w,
        (y + outer.y - b.y) / b.h,
      ]);
      const hook =
        p.some(([x, y]) => x < 0.08 && y > 0.4 && y < 0.86) &&
        p.some(([x, y]) => x < 0.42 && y > 0.92);
      const roof =
        p.some(([x, y]) => x < 0.53 && y < 0.12) &&
        p.some(([x, y]) => x > 0.94 && y < 0.12);
      if (
        !hook ||
        !roof ||
        inside.x < b.x + 0.19 * b.w ||
        inside.y < b.y + 0.09 * b.h
      )
        continue;
      const inner = row(rest);
      if (inner) return "\\sqrt{" + inner + "}";
    }
  }
  const text = row(pens);
  return /[+\-=]/.test(text) ? text : "";
}
