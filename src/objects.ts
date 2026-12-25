import { bounds, uid, type Box, type Item, type Pt } from "./board";

export const isArt = (i: Item) =>
  !i.q && i.type !== "question" && i.type !== "topic";
export const unit = (i: Item) => i.group || i.id;
export function boxOf(items: Box[], pad = 0) {
  return bounds(
    items.flatMap((i): Pt[] => [
      [i.x, i.y],
      [i.x + i.w, i.y + i.h],
    ]),
    pad,
  );
}
export function groups(items: Item[]) {
  const map = new Map<string, Item[]>();
  for (const i of items) {
    const id = unit(i);
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(i);
  }
  return [...map.values()];
}
export function expand(items: Item[], ids: string[]) {
  const idsSet = new Set(ids);
  const keys = new Set(items.filter((i) => idsSet.has(i.id)).map(unit));
  return items.filter((i) => keys.has(unit(i)));
}
export function enclosed(items: Item[], box: Box) {
  return groups(items)
    .filter((group) =>
      group.every(
        (i) =>
          !i.locked &&
          i.x >= box.x &&
          i.x + i.w <= box.x + box.w &&
          i.y >= box.y &&
          i.y + i.h <= box.y + box.h,
      ),
    )
    .flat();
}

export const layout = {
  left: "左对齐",
  centerX: "水平居中",
  right: "右对齐",
  top: "顶对齐",
  centerY: "垂直居中",
  bottom: "底对齐",
  spaceX: "水平等距",
  spaceY: "垂直等距",
};
export type Layout = keyof typeof layout;
export type Command =
  | Layout
  | "group"
  | "ungroup"
  | "duplicate"
  | "front"
  | "back"
  | "lock"
  | "unlock"
  | "remove"
  | "copy"
  | "paste"
  | "selectAll";
export function shift(i: Item, x: number, y: number) {
  return { ...i, x: i.x + x, y: i.y + y };
}
export function duplicate(items: Item[], dx: number, dy: number) {
  const ids = new Map<string, string>();
  return items.map((i) => {
    if (i.group && !ids.has(i.group)) ids.set(i.group, uid());
    return {
      ...shift(i, dx, dy),
      id: uid(),
      locked: undefined,
      group: i.group ? ids.get(i.group) : undefined,
    };
  });
}
export function distribute(list: Item[], selected: Item[], mode: Layout) {
  const units = groups(selected).map((items) => ({ items, b: boxOf(items) }));
  const horizontal = ["left", "right", "centerX", "spaceX"].includes(mode);
  const axis = horizontal ? "x" : "y",
    length = horizontal ? "w" : "h";
  const space = mode === "spaceX" || mode === "spaceY";
  if (units.length < (space ? 3 : 2)) return list;
  const area = boxOf(selected);
  const gap =
    (area[length] - units.reduce((sum, u) => sum + u.b[length], 0)) /
    (units.length - 1);
  const factor =
    mode === "right" || mode === "bottom"
      ? 1
      : mode.startsWith("center")
        ? 0.5
        : 0;
  let offset = area[axis];
  const delta = new Map<string, number>();
  for (const { b, items } of units.sort((a, b) => a.b[axis] - b.b[axis])) {
    const pos = space
      ? offset
      : area[axis] + (area[length] - b[length]) * factor;
    delta.set(unit(items[0]), pos - b[axis]);
    offset += b[length] + gap;
  }
  return list.map((i) => {
    const d = delta.get(unit(i));
    return d ? shift(i, horizontal ? d : 0, horizontal ? 0 : d) : i;
  });
}

// Scale from an immutable start snapshot so dragging back restores the exact proportions.
export function scaled(i: Item, anchor: Pt, k: number): Item {
  const fixed = [
    "plot",
    "note",
    "title",
    "label",
    "number",
    "reflection",
  ].includes(i.type);
  return {
    ...i,
    x: anchor[0] + (i.x - anchor[0]) * k,
    y: anchor[1] + (i.y - anchor[1]) * k,
    w: i.w * k,
    h: i.h * k,
    ...(fixed ? { artScale: (i.artScale || 1) * k } : { size: i.size * k }),
    pts: i.pts?.map(([x, y, p]): Pt => [x * k, y * k, p]),
  };
}
export function handles(b: Box, pad: number): Pt[] {
  const l = b.x - pad,
    r = b.x + b.w + pad,
    t = b.y - pad,
    d = b.y + b.h + pad;
  return [
    [l, t],
    [r, t],
    [r, d],
    [l, d],
  ];
}
export type Guide = {
  axis: "x" | "y";
  pos: number;
  start: number;
  end: number;
};
export function snapMove(b: Box, others: Box[], distance: number) {
  const guides: Guide[] = [];
  function adjust(axis: "x" | "y") {
    const width = axis === "x" ? "w" : "h",
      other = axis === "x" ? "y" : "x",
      height = axis === "x" ? "h" : "w";
    let best = distance,
      delta = 0,
      guide: Guide | undefined;
    for (const t of others) {
      if (
        b[other] > t[other] + t[height] + distance * 65 ||
        t[other] > b[other] + b[height] + distance * 65
      )
        continue;
      for (const [u, v] of [
        [0, 0],
        [0.5, 0.5],
        [1, 1],
        [0, 1],
        [1, 0],
      ]) {
        const pos = t[axis] + t[width] * u,
          d = pos - b[axis] - b[width] * v;
        if (Math.abs(d) >= best) continue;
        best = Math.abs(d);
        delta = d;
        guide = {
          axis,
          pos,
          start: Math.min(t[other], b[other]),
          end: Math.max(t[other] + t[height], b[other] + b[height]),
        };
      }
    }
    if (guide) guides.push(guide);
    return delta;
  }
  return { dx: adjust("x"), dy: adjust("y"), guides };
}
export function snapPoint(p: Pt, items: Item[], distance: number) {
  let best = distance,
    match: Pt | undefined;
  function check(x: number, y: number) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best) {
      best = d;
      match = [x, y];
    }
  }
  for (const i of items) {
    const { x, y, w, h } = i;
    if (i.type === "line" || i.type === "arrow") {
      check(x + (i.flip ? w : 0), y + (i.reverse ? h : 0));
      check(x + (i.flip ? 0 : w), y + (i.reverse ? 0 : h));
    } else if (i.type === "triangle") {
      for (const [u, v] of i.pts || []) check(x + u, y + v);
    } else if (i.type === "rect" || i.type === "ellipse") {
      if (i.type === "rect") for (const [u, v] of handles(i, 0)) check(u, v);
      check(x + w / 2, y);
      check(x + w / 2, y + h);
      check(x, y + h / 2);
      check(x + w, y + h / 2);
      check(x + w / 2, y + h / 2);
    }
  }
  return match;
}
