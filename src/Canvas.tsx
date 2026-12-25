import { Overview } from "./Overview";
import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  Map as MapIcon,
  Minimize,
  MousePointer2,
  Hand,
  PenLine,
  Highlighter,
  Eraser,
  Shapes,
  Type,
  ImagePlus,
  SquareDashedMousePointer,
  Undo2,
  Redo2,
  ChevronDown,
  Minus,
  Plus,
  Scan,
  Square,
  Circle,
  MoveUpRight,
  Slash,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Omega,
  Palette,
  Maximize,
  PanelRightOpen,
  Lasso,
  NotebookPen,
  Network,
} from "lucide-react";
import {
  draw,
  drawLinks,
  displayed,
  bounds,
  intersects,
  item,
  extent,
  ink,
  blue,
  red,
  hit,
  loadImage,
  images,
  renderedCapture,
} from "./board";
import type { Box, Item, Page, Pt } from "./board";
export type Source = {
  diagram?: boolean;
  image: string;
  text: string;
  parent?: string;
};
import {
  boxOf,
  unit,
  groups,
  expand,
  enclosed,
  isArt,
  duplicate,
  distribute,
  shift,
  scaled,
  handles,
  snapPoint,
  snapMove,
  type Command,
  type Guide,
} from "./objects";
import { ObjectBar, SnapButton } from "./ObjectBar";
import { selectedPens } from "./ink";
import { Selection, type Clip } from "./Selection";
import { CardLayer, type CardActions } from "./Cards";
type Props = CardActions & {
  models: import("./ModelSettings").ModelInfo;
  replaceMaterial: (source: Source) => void;
  pages: Page[];
  editObject: (i: Item) => void;
  index: number;
  grid: string;
  show: boolean;
  panel: boolean;
  quiet: boolean;
  toggleQuiet: () => void;
  tool: string;
  setTool: (t: string) => void;
  edit: (list: Item[]) => void;
  undo: (redo: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (s: Source) => void;
  page: (i: number) => void;
  dialog: (s: string) => void;
  open: () => void;
  upload: (file: File) => void;
  notice: (s: string) => void;
};
const shapes = [
  ["rect", "矩形", Square],
  ["ellipse", "椭圆", Circle],
  ["line", "直线", Slash],
  ["arrow", "箭头", MoveUpRight],
] as const;
const tools = [
  ["select", "选择与移动 (V)", MousePointer2],
  ["hand", "漫游 (H)", Hand],
  ["pen", "画笔 (P)", PenLine],
  ["marker", "荧光笔 (M)", Highlighter],
  ["eraser", "橡皮擦 (E)", Eraser],
  ["shape", "图形", Shapes],
  ["text", "添加文字 (T)", Type],
  ["math", "插入公式", Omega],
  ["image", "上传图片", ImagePlus],
  ["crop", "框选出题与规整化 (S)", SquareDashedMousePointer],
] as const;
const colors = [ink, blue, "#8154ea", red, "#ffae26", "#12b689"];
const sizes = [2, 4, 7, 11];
export function Board(p: Props) {
  const { pages, index, show, panel, tool, setTool, edit, dialog } = p,
    list = pages[index].items;
  const canvas = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [wh, resize] = useState([900, 700]),
    [tick, repaint] = useState(0);
  const [view, move] = useState({ x: 0, y: 0, z: 1 }),
    [pop, popup] = useState(""),
    [color, paint] = useState(ink),
    [size, width] = useState(4),
    [mark, highlight] = useState("#ffce17");
  const [overview, toggleMap] = useState(false);
  const [clip, markClip] = useState<Clip>();
  useEffect(() => markClip(undefined), [index, list, show, p.focus]);
  const [ids, select] = useState<string[]>([]),
    [snapping, setSnap] = useState(
      () => localStorage.getItem("board.snap") !== "off",
    ),
    [guides, guide] = useState<Guide[]>([]),
    [point, magnet] = useState<Pt>(),
    clipboard = useRef<Item[]>([]),
    clipboardToken = useRef(""),
    [draft, preview] = useState<Item[]>(),
    [box, crop] = useState<Box>(),
    [space, hold] = useState(false),
    [lasso, free] = useState(false);
  const action = useRef<{
    tool: string;
    start: Pt;
    pts: Pt[];
    dx: number;
    dy: number;
    x: number;
    y: number;
    ids: Set<string>;
    anchor?: Pt;
    groupBox?: Box;
    others: Box[];
    source: Item[];
    pid: number;
    items: Item[];
    area?: Box;
  } | null>(null);
  const [W, H] = wh,
    fit = Math.min(
      Math.max(200, W - (show ? 34 : 116)) / 840,
      Math.max(200, H - (show ? 74 : 164)) / 630,
      1.55,
    );
  const z = fit * view.z,
    ox = (W - 840 * z) / 2 + view.x + (show ? 0 : 24),
    oy = (H - 630 * z) / 2 + view.y;
  const coord = (x: number, y: number): Pt => [(x - ox) / z, (y - oy) / z];
  const shape = shapes.find((s) => s[0] === tool);
  const set = tool === "marker" ? highlight : paint,
    activeColor = tool === "marker" ? mark : color;
  const shown = displayed(draft || list);
  const art = shown.filter(isArt);
  const selected = expand(art, ids);
  const locked = selected.some((i) => i.locked);
  const selection = selected.length ? boxOf(selected) : undefined;
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([e]) =>
      resize([e.contentRect.width, e.contentRect.height]),
    );
    obs.observe(canvas.current!);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    Promise.all([
      document.fonts.load(
        '40px "Long Cang"',
        "二次函数的图像与性质开口向上对称轴顶点坐标思考当取何值时，：（）？",
      ),
      document.fonts.load("40px Kalam", "xy123"),
    ]).then(() => repaint((v) => v + 1));
  }, []);
  useEffect(() => {
    for (const i of list)
      if (i.src && !images.has(i.src))
        loadImage(i.src)
          .then(() => repaint((v) => v + 1))
          .catch(() => p.notice("本地图片加载失败"));
  }, [list]);
  useEffect(() => {
    select([]);
    if (!list.some((i) => i.q)) move({ x: 0, y: 0, z: 1 });
    preview(undefined);
    crop(undefined);
    action.current = null;
  }, [index]);
  useEffect(() => {
    if (tool !== "select" || show) select([]);
    cancelDrag();
    popup("");
  }, [tool, show]);
  useEffect(() => {
    if (action.current && list !== action.current.source) cancelDrag();
  }, [list]);
  useLayoutEffect(() => {
    const el = canvas.current!,
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
      el.width = Math.round(W * dpr);
      el.height = Math.round(H * dpr);
    }
    const c = el.getContext("2d")!;
    c.resetTransform();
    c.clearRect(0, 0, el.width, el.height);
    c.scale(dpr, dpr);
    c.translate(ox, oy);
    c.scale(z, z);
    drawLinks(c, p.batch ? [...shown, ...p.batch.nodes] : shown);
    for (const i of shown) if (!i.q && i.type !== "topic") draw(c, i);
    const b = box || (selection && boxOf(selected, 6 / z));
    if (b) {
      c.fillStyle = "#7954ee12";
      c.strokeStyle = locked ? "#6c7c93" : "#7351ed";
      c.lineWidth = 1.6 / z;
      c.setLineDash([6 / z, 4 / z]);
      c.beginPath();
      if (box && lasso && action.current?.tool === "crop") {
        for (const pt of action.current.pts) c.lineTo(pt[0], pt[1]);
        c.closePath();
      } else c.rect(b.x, b.y, b.w, b.h);
      c.fill();
      c.stroke();
      if (selection && !box) {
        if (selected.length > 1) {
          c.lineWidth = 0.85 / z;
          c.setLineDash([3 / z, 3 / z]);
          for (const i of selected) c.strokeRect(i.x, i.y, i.w, i.h);
        }
        if (!locked) {
          c.setLineDash([]);
          c.lineWidth = 1.6 / z;
          c.fillStyle = "#fff";
          for (const [x, y] of handles(selection, 6 / z)) {
            c.beginPath();
            c.arc(x, y, 5 / z, 0, 2 * Math.PI);
            c.fill();
            c.stroke();
          }
        }
      }
    }
    c.setLineDash([]);
    c.strokeStyle = "#df419e";
    c.lineWidth = 1.25 / z;
    for (const g of guides) {
      const v = g.axis === "x",
        l = g.start - 14 / z,
        r = g.end + 14 / z;
      c.beginPath();
      c.moveTo(v ? g.pos : l, v ? l : g.pos);
      c.lineTo(v ? g.pos : r, v ? r : g.pos);
      c.stroke();
    }
    if (point) {
      c.beginPath();
      c.arc(point[0], point[1], 6 / z, 0, 2 * Math.PI);
      c.stroke();
    }
  }, [
    wh,
    ox,
    oy,
    z,
    list,
    tick,
    ids,
    draft,
    box,
    lasso,
    p.batch,
    guides,
    point,
  ]);
  function zoom(k: number, x = W / 2 + 24, y = H / 2) {
    const next = Math.max(
        0.04,
        Math.min(5, Math.round(view.z * k * 100) / 100),
      ),
      a = next / view.z;
    move({
      x: view.x + (x - ox - 420 * z) * (1 - a),
      y: view.y + (y - oy - 315 * z) * (1 - a),
      z: next,
    });
  }
  const focusKey = useRef<typeof p.focus>(undefined);
  useEffect(() => {
    if (!p.focus || p.focus === focusKey.current) return;
    focusKey.current = p.focus;
    const group = [...shown, ...(p.batch?.nodes || [])].filter((i) =>
      p.focus!.ids.includes(i.id),
    );
    if (group.length) frame(group);
  }, [p.focus, index]);
  const lastJob = useRef(p.batch);
  useEffect(() => {
    const last = lastJob.current;
    lastJob.current = p.batch;
    if (p.batch && p.focus?.ids.includes(p.batch.nodes[0].id))
      frame(p.batch.nodes);
    if (
      last &&
      !p.batch &&
      pages[index].id === last.page &&
      p.focus?.ids.includes(last.nodes[0].id) &&
      !list.some((n) => n.id === last.nodes[0].id)
    )
      frame(shown.filter((n) => !n.q && n.type !== "topic"));
  }, [p.batch, index]);
  const previous = useRef({ W: 0, H: 0, index: -1 });
  useEffect(() => {
    const last = previous.current;
    previous.current = { W, H, index };
    if (!p.batch && !list.some((i) => i.q)) return;
    if (last.index !== index || W !== last.W || H !== last.H) {
      const group = [...shown, ...(p.batch?.nodes || [])].filter((i) =>
        p.focus?.ids.includes(i.id),
      );
      if (group.length) frame(group);
      else frame(p.batch?.nodes || shown);
    }
  }, [index, W, H]);
  function fitAll() {
    frame(displayed(list));
  }
  function frame(list: Item[]) {
    if (!list.length) {
      move({ x: 0, y: 0, z: 1 });
      return;
    }
    const b = extent(list),
      k = Math.max(
        0.01,
        Math.min(
          (W - (W < 640 ? 70 : 118)) / b.w,
          (H - 152) / b.h,
          list.some((i) => i.q) ? 1.25 : fit,
        ),
      );
    move({
      x: (420 - b.x - b.w / 2) * k,
      y: (315 - b.y - b.h / 2) * k,
      z: k / fit,
    });
  }
  function commit(next: Item[]) {
    if (next !== list) edit(next);
  }
  function run(cmd: Command) {
    if (action.current) return;
    const unlocked = art.filter((i) => !i.locked);
    if (cmd === "selectAll") {
      markClip(undefined);
      select(unlocked.map((i) => i.id));
      return;
    }
    if (cmd === "paste" && clipboard.current.length) {
      const b = boxOf(clipboard.current);
      const [cx, cy] = coord(W / 2, H / 2);
      const inView = intersects(b, {
        x: -ox / z,
        y: -oy / z,
        w: W / z,
        h: H / z,
      });
      const copies = duplicate(
        clipboard.current,
        inView ? 22 / z : cx - b.x - b.w / 2,
        inView ? 22 / z : cy - b.y - b.h / 2,
      );
      setTool("select");
      clipboard.current = copies;
      commit([...list, ...copies]);
      select(copies.map((i) => i.id));
      markClip(undefined);
      return;
    }
    if (!selected.length || (locked && cmd !== "unlock")) return;
    const ids = new Set(selected.map((i) => i.id));
    const rest = list.filter((i) => !ids.has(i.id));
    switch (cmd) {
      case "copy":
        clipboard.current = selected;
        p.notice("已复制 " + selected.length + " 项，可用 Ctrl+V 粘贴");
        return;
      case "duplicate": {
        const copies = duplicate(selected, 22 / z, 22 / z);
        commit([...list, ...copies]);
        select(copies.map((i) => i.id));
        return;
      }
      case "remove":
        commit(rest);
        select([]);
        return;
      case "group":
      case "ungroup": {
        if (
          selected.length < 2 ||
          (cmd === "group" && groups(selected).length < 2)
        )
          return;
        const group = cmd === "group" ? crypto.randomUUID() : undefined;
        commit(list.map((i) => (ids.has(i.id) ? { ...i, group } : i)));
        return;
      }
      case "lock":
      case "unlock":
        commit(
          list.map((i) =>
            ids.has(i.id) ? { ...i, locked: cmd === "lock" } : i,
          ),
        );
        return;
      case "front":
        commit([...rest, ...selected]);
        return;
      case "back":
        commit([...selected, ...rest]);
        return;
      case "paste":
        return;
      default:
        commit(distribute(list, selected, cmd));
    }
  }
  function cancelDrag() {
    action.current = null;
    crop(undefined);
    preview(undefined);
    guide([]);
    magnet(undefined);
  }
  function history(redo: boolean) {
    cancelDrag();
    select([]);
    p.undo(redo);
  }
  function editObject(i: Item) {
    if (
      !i.locked &&
      !i.group &&
      (i.type === "text" || (i.type === "image" && i.text))
    )
      p.editObject(i);
  }
  function choose(t: string) {
    markClip(undefined);
    if (t === "shape") {
      popup(pop === "shape" ? "" : "shape");
      return;
    }
    popup("");
    if (t === "image") file.current?.click();
    else if (t === "text" || t === "math") dialog(t);
    else setTool(t);
  }
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector("[role=dialog],.modal,.ui-popup,.ui-dialog") ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName)
      )
        return;
      if (e.key === " ") {
        hold(true);
        e.preventDefault();
        return;
      }
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === "z" || k === "y") {
          e.preventDefault();
          history(e.shiftKey || k === "y");
        } else if (tool === "select" && !show) {
          const cmds: Record<string, Command> = {
            a: "selectAll",
            g: e.shiftKey ? "ungroup" : "group",
            d: "duplicate",
          };
          if (cmds[k] && (k === "a" || selected.length)) {
            e.preventDefault();
            run(cmds[k]);
          }
        }
        return;
      }
      if (k === "f" && !show && !e.altKey && !e.repeat && !action.current) {
        toggleMap(false);
        p.toggleQuiet();
        return;
      }
      if (k === "delete" || k === "backspace") run("remove");
      if (
        !action.current &&
        selected.length &&
        !locked &&
        k.startsWith("arrow")
      ) {
        const d = e.shiftKey ? 10 : 1;
        e.preventDefault();
        commit(
          list.map((i) =>
            selected.includes(i)
              ? shift(
                  i,
                  k === "arrowleft" ? -d : k === "arrowright" ? d : 0,
                  k === "arrowup" ? -d : k === "arrowdown" ? d : 0,
                )
              : i,
          ),
        );
        return;
      }
      if (k === "escape") {
        if (p.quiet) {
          e.preventDefault();
          p.toggleQuiet();
          return;
        }
        toggleMap(false);
        markClip(undefined);
        select([]);
        popup("");
        setTool("select");
        cancelDrag();
      }
      const shortcut: Record<string, string> = {
        v: "select",
        h: "hand",
        p: "pen",
        m: "marker",
        e: "eraser",
        s: "crop",
        t: "text",
      };
      if (shortcut[k]) choose(shortcut[k]);
    };
    const up = () => hold(false);
    const onClipboard = (e: ClipboardEvent) => {
      if (
        (e.type === "copy" && tool !== "select") ||
        show ||
        action.current ||
        !e.clipboardData ||
        document.querySelector(
          "[role=dialog],.modal,.ui-popup,.ui-dialog,.im-cover",
        ) ||
        (e.target as HTMLElement)?.closest?.(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      const mime = "application/x-educanvas-selection";
      if (
        e.type === "copy" &&
        selected.length &&
        !locked &&
        !window.getSelection()?.toString()
      ) {
        clipboardToken.current = crypto.randomUUID();
        e.clipboardData.setData(mime, clipboardToken.current);
        e.preventDefault();
        run("copy");
      } else if (
        e.type === "paste" &&
        clipboardToken.current &&
        !e.clipboardData.files.length &&
        e.clipboardData.getData(mime) === clipboardToken.current
      ) {
        e.preventDefault();
        run("paste");
      }
    };
    window.addEventListener("copy", onClipboard);
    window.addEventListener("paste", onClipboard);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("copy", onClipboard);
      window.removeEventListener("paste", onClipboard);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", up);
    };
  });
  function handleAt(pos: Pt) {
    return tool === "select" && selection && !locked
      ? handles(selection, 6 / z).findIndex(
          (h) => Math.hypot(h[0] - pos[0], h[1] - pos[1]) * z < 11,
        )
      : -1;
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (action.current || e.button === 2) return;
    markClip(undefined);
    popup("");
    const x = e.nativeEvent.offsetX,
      y = e.nativeEvent.offsetY;
    let start = coord(x, y);
    const corner = handleAt(start);
    let t = space || e.button === 1 ? "hand" : corner >= 0 ? "resize" : tool;
    let members = selected;
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    if (t === "select") {
      const target = [...art].reverse().find((i) => hit(i, start));
      if (target) {
        const already = selected.includes(target);
        const unitItems = art.filter((i) => unit(i) === unit(target));
        if (additive && already) {
          select(
            selected.filter((i) => unit(i) !== unit(target)).map((i) => i.id),
          );
          return;
        }
        members =
          additive && !target.locked && !locked
            ? [...selected, ...unitItems]
            : already
              ? selected
              : unitItems;
        select(members.map((i) => i.id));
        if (target.locked) return;
      } else if (
        !additive &&
        !locked &&
        selection &&
        selected.length > 1 &&
        intersects(selection, { x: start[0], y: start[1], w: 0, h: 0 })
      ) {
        t = "select";
      } else {
        t = "marquee";
        members = additive && !locked ? selected : [];
        select(members.map((i) => i.id));
      }
    }
    if ((t === "line" || t === "arrow") && snapping && !e.altKey)
      start = snapPoint(start, art, 9 / z) || start;
    const moving = t === "select" || t === "resize";
    const ids = new Set(members.map((i) => i.id));
    const groupBox = moving ? boxOf(members) : undefined;
    const anchor =
      groupBox && corner >= 0
        ? handles(groupBox, 0)[(corner + 2) % 4]
        : undefined;
    action.current = {
      tool: t,
      start,
      pts: [],
      x,
      y,
      dx: view.x,
      dy: view.y,
      pid: e.pointerId,
      items: list,
      ids,
      groupBox,
      anchor,
      source: list,
      others: moving
        ? groups(art.filter((i) => !ids.has(i.id))).map((items) => boxOf(items))
        : [],
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    drag(e);
  }
  function drag(e: React.PointerEvent<HTMLCanvasElement>) {
    const a = action.current;
    if (!a && tool === "select" && !space) {
      const corner = handleAt(
        coord(e.nativeEvent.offsetX, e.nativeEvent.offsetY),
      );
      e.currentTarget.style.cursor =
        corner < 0 ? "default" : corner % 2 ? "nesw-resize" : "nwse-resize";
      return;
    }
    if (!a || a.pid !== e.pointerId) return;
    const x = e.nativeEvent.offsetX,
      y = e.nativeEvent.offsetY,
      t = a.tool;
    let pt = coord(x, y);
    if (t === "hand") {
      move({ ...view, x: a.dx + x - a.x, y: a.dy + y - a.y });
      return;
    }
    const [sx, sy] = a.start;
    let dx = pt[0] - sx,
      dy = pt[1] - sy;
    const snap = snapping && !e.altKey;
    if (t === "marquee") {
      a.area = bounds([a.start, pt]);
      crop(a.area);
      const inside = enclosed(art, a.area);
      select([...a.ids, ...inside.map((i) => i.id)]);
      return;
    } else if (t === "select" && a.groupBox) {
      if (Math.hypot(dx, dy) * z < 2) {
        a.items = list;
        guide([]);
        preview(undefined);
        return;
      }
      const b = a.groupBox;
      const result = snap
        ? snapMove({ ...b, x: b.x + dx, y: b.y + dy }, a.others, 6 / z)
        : { dx: 0, dy: 0, guides: [] };
      dx += result.dx;
      dy += result.dy;
      guide(result.guides);
      a.items = list.map((i) => (a.ids.has(i.id) ? shift(i, dx, dy) : i));
    } else if (t === "resize" && a.anchor && a.groupBox) {
      if (!dx && !dy) {
        a.items = list;
        preview(undefined);
        return;
      }
      const [ax, ay] = a.anchor;
      const vx = sx - ax,
        vy = sy - ay;
      const size = Math.max(1, a.groupBox.w, a.groupBox.h);
      const k = Math.max(
        Math.min(1, 10 / size),
        Math.min(
          Math.max(1, 12000 / size),
          1 + (dx * vx + dy * vy) / (vx * vx + vy * vy),
        ),
      );
      a.items = list.map((i) =>
        a.ids.has(i.id) ? scaled(i, a.anchor!, k) : i,
      );
    } else if (t === "eraser") {
      const h = [...a.items]
        .reverse()
        .find((i) => isArt(i) && !i.locked && hit(i, pt));
      if (!h) return;
      a.items = a.items.filter((i) => unit(i) !== unit(h));
    } else if (t === "crop") {
      a.pts.push(pt);
      a.area = bounds(lasso ? a.pts : [a.start, pt]);
      crop(a.area);
      return;
    } else if (t === "pen" || t === "marker") {
      if (e.pointerType === "pen" && e.pressure) pt[2] = e.pressure;
      a.pts.push(pt);
      const s = t === "marker" ? size * 3 + 9 : size,
        b = bounds(a.pts, s / 2);
      a.items = [
        ...list,
        item(t, b.x, b.y, b.w, b.h, {
          color: activeColor,
          size: s,
          pts: a.pts.map((p) => [p[0] - b.x, p[1] - b.y, p[2]]),
        }),
      ];
    } else {
      if (t === "line" || t === "arrow") {
        const match = snap ? snapPoint(pt, art, 9 / z) : undefined;
        magnet(match);
        if (match) pt = match;
        else if (e.shiftKey) {
          const angle =
            (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4;
          pt = [
            sx + Math.cos(angle) * Math.hypot(dx, dy),
            sy + Math.sin(angle) * Math.hypot(dx, dy),
          ];
        } else if (snap && Math.hypot(dx, dy) * z > 15) {
          if (Math.abs(dx) * z < 5) pt[0] = sx;
          if (Math.abs(dy) * z < 5) pt[1] = sy;
        }
      } else if (e.shiftKey) {
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        pt = [sx + (dx < 0 ? -side : side), sy + (dy < 0 ? -side : side)];
      }
      const b = bounds([a.start, pt]);
      a.items = [
        ...list,
        item(t, b.x, b.y, b.w, b.h, {
          color,
          size,
          flip: pt[0] < sx,
          reverse: pt[1] < sy,
        }),
      ];
    }
    preview(a.items);
  }
  async function finish(e: React.PointerEvent<HTMLCanvasElement>) {
    const a = action.current;
    if (!a || a.pid !== e.pointerId) return;
    cancelDrag();
    if (e.type === "pointercancel" || a.tool === "marquee" || a.source !== list)
      return;
    if (a.tool === "crop") {
      const b = a.area;
      if (lasso && a.pts.length < 4) return p.notice("请沿板书轮廓画一圈");
      if (!b || b.w < 12 || b.h < 12) return p.notice("拖动鼠标框选一块板书");
      const parts = shown.filter((i) => intersects(i, b));
      if (!parts.length) return p.notice("请框选有内容的区域");
      const text = parts
        .filter(
          (i) =>
            i.text &&
            Math.min(b.x + b.w, i.x + i.w) - Math.max(b.x, i.x) > i.w * 0.44 &&
            Math.min(b.y + b.h, i.y + i.h) - Math.max(b.y, i.y) > i.h * 0.44,
        )
        .map((i) => i.text)
        .join("\n");
      let image: string;
      try {
        image = await renderedCapture(shown, b, lasso ? a.pts : undefined);
      } catch {
        return p.notice("选区截图失败，请缩小范围后重试");
      }
      const source = {
        image,
        text,
        parent: parts.find((i) => i.q)?.id,
      };
      const pens = selectedPens(parts, b, lasso ? a.pts : undefined);
      markClip({ area: b, source, parts, pens });
      if (pens.length && !panel) p.replaceMaterial(source);
      else p.onSelect(source);
      setTool("select");
    } else if (
      a.items !== list &&
      (!shape ||
        Math.abs(e.nativeEvent.offsetX - a.x) +
          Math.abs(e.nativeEvent.offsetY - a.y) >
          3)
    )
      edit(a.items);
  }
  const step = 22 * Math.max(0.6, Math.min(2, z));
  const bg =
    p.grid === "dots"
      ? "radial-gradient(circle,#dfe3ef 1px, transparent 1.2px)"
      : p.grid === "lines"
        ? "linear-gradient(#e7eaf3 1px,transparent 1px),linear-gradient(90deg,#e7eaf3 1px,transparent 1px)"
        : "none";
  return (
    <main className="stage">
      <canvas
        ref={canvas}
        style={{
          backgroundImage: bg,
          backgroundSize: step + "px " + step + "px",
          backgroundPosition: ox + "px " + oy + "px",
          cursor:
            space || tool === "hand"
              ? "grab"
              : tool === "select"
                ? "default"
                : tool === "eraser"
                  ? "cell"
                  : "crosshair",
        }}
        onDoubleClick={(e) => {
          if (tool !== "select") return;
          const pos = coord(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
          const i = [...art].reverse().find((i) => hit(i, pos));
          if (i) editObject(i);
        }}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerCancel={finish}
        onPointerUp={finish}
        onWheel={(e) =>
          !action.current &&
          zoom(
            e.deltaY > 0 ? 0.91 : 1.1,
            e.nativeEvent.offsetX,
            e.nativeEvent.offsetY,
          )
        }
      />
      <CardLayer
        {...p}
        {...{ list, shown, ox, oy, z, preview, zoom }}
        tool={space ? "hand" : tool}
      />
      <input
        type="file"
        ref={file}
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          if (e.target.files?.[0]) p.upload(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {clip && !show && tool === "select" && (
        <Selection
          clip={clip}
          models={p.models}
          settings={() => dialog("settings")}
          replaceMaterial={p.replaceMaterial}
          x={ox}
          y={oy}
          {...{ z, W, H, list, edit }}
          notice={p.notice}
          clear={() => markClip(undefined)}
          apply={(v) => {
            markClip(v);
            p.onSelect(v.source);
          }}
        />
      )}
      <div className="float rail">
        {tools.map(([t, name, Icon], i) => (
          <React.Fragment key={t}>
            {[2, 5, 9].includes(i) && <i />}
            <button
              aria-label={name}
              data-hint={name}
              className={
                (t === tool || (t === "shape" && shape) ? "active " : "") +
                (t === "crop" ? "violet" : "")
              }
              onClick={() => choose(t)}
            >
              {t === "shape" && shape ? (
                React.createElement(shape[2])
              ) : (
                <Icon />
              )}
              {t === "shape" && <span className="corner" />}
            </button>
          </React.Fragment>
        ))}
        {pop === "shape" && (
          <div className="float popshape">
            {shapes.map(([t, label, I]) => (
              <button
                aria-label={label}
                key={t}
                data-hint={label}
                onClick={() => choose(t)}
              >
                <I />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="float undo">
        <button
          aria-label="撤销 Ctrl+Z"
          data-hint="撤销 Ctrl+Z"
          disabled={!p.canUndo}
          onClick={() => history(false)}
        >
          <Undo2 />
        </button>
        <button
          aria-label="重做 Ctrl+Y"
          data-hint="重做 Ctrl+Y"
          disabled={!p.canRedo}
          onClick={() => history(true)}
        >
          <Redo2 />
        </button>
        {(tool === "select" || shape) && (
          <>
            <i />
            <SnapButton
              active={snapping}
              toggle={() => {
                setSnap(!snapping);
                localStorage.setItem("board.snap", snapping ? "off" : "on");
              }}
            />
          </>
        )}
      </div>
      {(tool === "pen" || tool === "marker" || shape) && (
        <div className="float palette">
          {(tool === "marker"
            ? ["#ffce17", "#54d09b", "#53b8ff", "#ff6ec0", "#b291ff", "#ff8a57"]
            : colors
          ).map((col, i) => (
            <button
              aria-label={"颜色 " + (i + 1)}
              key={col}
              data-hint={"颜色 " + (i + 1)}
              onClick={() => set(col)}
            >
              <span
                style={{ background: col, color: col }}
                className={activeColor === col ? "chosen" : ""}
              >
                {activeColor === col && (
                  <Check size={13} strokeWidth={3} color="white" />
                )}
              </span>
            </button>
          ))}
          <label className="custom" data-hint="自定义颜色">
            <Palette size={19} />
            <input
              type="color"
              value={activeColor}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <i />
          <button
            aria-label="笔画粗细"
            data-hint="笔画粗细"
            className="thickness"
            onClick={() => popup(pop === "width" ? "" : "width")}
          >
            <b style={{ height: size }} />
            <ChevronDown size={15} />
          </button>
          {pop === "width" && (
            <div className="float widths">
              {sizes.map((s) => (
                <button
                  key={s}
                  className={size === s ? "active" : ""}
                  onClick={() => {
                    width(s);
                    popup("");
                  }}
                >
                  <b style={{ height: s }} />
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {tool === "crop" && (
        <div className="float tip">
          <button
            className={!lasso ? "active" : ""}
            onClick={() => free(false)}
          >
            <SquareDashedMousePointer />
            框选
          </button>
          <button className={lasso ? "active" : ""} onClick={() => free(true)}>
            <Lasso />
            套索
          </button>
          <i />
          <span className="crop-help">圈选笔迹可规整图形或公式</span>
          <button onClick={() => choose("select")}>取消</button>
        </div>
      )}
      {selection && tool === "select" && !box && !clip && !draft && (
        <ObjectBar
          key={selected
            .map((i) => i.id + ":" + i.group + ":" + i.locked)
            .join(",")}
          items={selected}
          width={W}
          height={H}
          run={run}
          box={{
            x: ox + selection.x * z,
            y: oy + selection.y * z,
            w: selection.w * z,
            h: selection.h * z,
          }}
          editText={() => editObject(selected[0])}
          useText={() =>
            p.onSelect({ text: selected[0].text || "", image: "" })
          }
          focus={() => frame(selected)}
        />
      )}
      {!show && (
        <div className="float paging">
          <button
            aria-label="页面列表"
            data-hint="页面列表"
            onClick={() => dialog("pages")}
          >
            <Layers />
          </button>
          <i />
          <button
            aria-label="上一页"
            data-hint="上一页"
            disabled={!index}
            onClick={() => p.page(index - 1)}
          >
            <ChevronLeft />
          </button>
          <button onClick={() => dialog("pages")}>
            {index + 1} / {pages.length}
          </button>
          <button
            aria-label="下一页"
            data-hint="下一页"
            disabled={index === pages.length - 1}
            onClick={() => p.page(index + 1)}
          >
            <ChevronRight />
          </button>
          <i />
          <button
            aria-label="新增空白页"
            data-hint="新增空白页"
            onClick={() => p.page(-1)}
          >
            <Plus />
          </button>
        </div>
      )}
      {!show &&
        tool === "select" &&
        !clip &&
        !selection &&
        list.some((i) => i.q) && (
          <div className="float map-nav">
            <button
              onClick={() =>
                frame(list.filter((i) => !i.q && i.type !== "topic"))
              }
            >
              <NotebookPen />
              返回板书
            </button>
            <i />
            <button
              onClick={() =>
                frame(shown.filter((i) => i.q || i.type === "topic"))
              }
            >
              <Network />
              题卡全览
            </button>
          </div>
        )}
      {overview && !show && !p.quiet && (
        <Overview
          key={pages[index].id}
          page={pages[index].id}
          items={shown}
          visible={{ x: -ox / z, y: -oy / z, w: W / z, h: H / z }}
          zoom={view.z}
          jump={([cx, cy], next) =>
            move({
              x: (420 - cx) * fit * next - 24,
              y: (315 - cy) * fit * next,
              z: next,
            })
          }
          fit={fitAll}
          close={() => toggleMap(false)}
          quiet={() => {
            toggleMap(false);
            p.toggleQuiet();
          }}
          notice={p.notice}
        />
      )}
      <div className="float zoom">
        <button aria-label="缩小" data-hint="缩小" onClick={() => zoom(0.9)}>
          <Minus />
        </button>
        <button data-hint="重置视图" onClick={() => move({ x: 0, y: 0, z: 1 })}>
          {Math.round(view.z * 100)}%
        </button>
        <button aria-label="放大" data-hint="放大" onClick={() => zoom(1.1)}>
          <Plus />
        </button>
        <i />
        <button
          aria-label="适应全部内容"
          data-hint="适应全部内容"
          onClick={fitAll}
        >
          <Scan />
        </button>
        {!show && !p.quiet && (
          <button
            aria-label="画布导航"
            aria-pressed={overview}
            data-hint="小地图与收藏视角"
            onClick={() => toggleMap((v) => !v)}
          >
            <MapIcon />
          </button>
        )}
        {!show && (
          <button
            aria-label="全屏"
            data-hint="全屏"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement
                    .requestFullscreen()
                    .catch(() => p.notice("浏览器不支持全屏"))
            }
          >
            <Maximize />
          </button>
        )}
      </div>
      {p.quiet && !show && (
        <button
          className="float reopen violet"
          aria-label="退出专注"
          data-hint="退出专注 (Esc)"
          onClick={p.toggleQuiet}
        >
          <Minimize />
          退出专注
        </button>
      )}
      {!panel && !show && !p.quiet && (
        <button className="float reopen violet" onClick={p.open}>
          <PanelRightOpen />
          AI 出题
        </button>
      )}
    </main>
  );
}
