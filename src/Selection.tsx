import { useState, useRef } from "react";
import { Download, PenTool, Shield, Undo2, X, Sparkles } from "lucide-react";
import type { Item, Pt, Box } from "./board";
import { TidyDialog } from "./TidyDialog";
import { bounds, capture } from "./board";
import type { Source } from "./Canvas";
export type Clip = {
  area: Box;
  source: Source;
  parts: Item[];
  pens: Item[];
  masked?: boolean;
};
type Props = {
  clip: Clip;
  settings: () => void;
  models: import("./ModelSettings").ModelInfo;
  replaceMaterial: (source: Source) => void;
  x: number;
  y: number;
  z: number;
  W: number;
  H: number;
  clear: () => void;
  apply: (clip: Clip) => void;
  list: Item[];
  edit: (items: Item[]) => void;
  notice: (s: string) => void;
};
export function Selection({
  clip,
  settings,
  models,
  replaceMaterial,
  x,
  y,
  z,
  W,
  H,
  apply,
  clear,
  list,
  edit,
  notice,
}: Props) {
  const { area, source, parts } = clip;
  const [tidying, tidy] = useState(false);
  const [mask, show] = useState(false);
  const [marks, add] = useState<Box[]>([]);
  const [rect, draft] = useState<Box>();
  const origin = useRef<Pt | null>(null),
    img = useRef<HTMLImageElement>(null);
  function point(e: React.PointerEvent): Pt {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(100, ((e.clientX - b.left) / b.width) * 100)),
      Math.max(0, Math.min(100, ((e.clientY - b.top) / b.height) * 100)),
    ];
  }
  function finish() {
    const src = img.current!,
      canvas = document.createElement("canvas");
    canvas.width = src.naturalWidth;
    canvas.height = src.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    ctx.fillStyle = "#202337";
    for (const b of marks)
      ctx.fillRect(
        (b.x * canvas.width) / 100 - 1,
        (b.y * canvas.height) / 100 - 1,
        (b.w * canvas.width) / 100 + 2,
        (b.h * canvas.height) / 100 + 2,
      );
    apply({
      ...clip,
      masked: true,
      source: { ...source, text: "", image: canvas.toDataURL() },
    });
    show(false);
    add([]);
    if (innerWidth <= 850) clear();
  }
  function replace(result: Item) {
    const selected = new Set(clip.pens);
    const anchor = clip.pens.at(-1);
    const updated = list.flatMap((i) =>
      i === anchor ? [result] : selected.has(i) ? [] : [i],
    );
    const preview = capture([result], {
      x: result.x - 12,
      y: result.y - 12,
      w: result.w + 24,
      h: result.h + 24,
    });
    edit(updated);
    if (!clip.masked)
      replaceMaterial({ image: preview, text: result.text || "" });
    clear();
    notice("已原位替换 " + selected.size + " 笔，可用 Ctrl+Z 撤销");
  }
  const left = x + area.x * z,
    top = y + area.y * z;
  return (
    <>
      <div
        className="clip-bounds"
        style={{ left, top, width: area.w * z, height: area.h * z }}
      />
      <div
        className="float clip-tools"
        style={{
          left: Math.max(8, Math.min(W - 411, left + (area.w * z) / 2 - 193)),
          top: Math.max(64, Math.min(H - 116, top + area.h * z + 10)),
        }}
      >
        <small>选中 {parts.length} 项</small>
        <button
          className="soft"
          onClick={() => {
            apply(clip);
            if (innerWidth <= 850) clear();
          }}
        >
          <Sparkles />
          出题
        </button>
        <button onClick={() => show(true)}>
          <Shield />
          遮挡
        </button>
        {parts.some((i) => i.type === "pen") && (
          <button
            className="tidy-open"
            data-hint="规整图形与手写公式"
            onClick={() =>
              clip.pens.length
                ? clip.pens.some((i) => i.locked || i.group)
                  ? notice("请先解锁或取消组合，再规整笔迹")
                  : tidy(true)
                : notice("请完整圈住要规整的笔迹，跨出边界的笔画会保留")
            }
          >
            <PenTool />
            规整化
          </button>
        )}
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = source.image;
            a.download = "选区.png";
            a.click();
          }}
        >
          <Download />
          PNG
        </button>
        <button aria-label="取消选区" data-hint="取消选区" onClick={clear}>
          <X />
        </button>
      </div>
      {tidying && (
        <TidyDialog
          settings={settings}
          pens={clip.pens}
          masked={clip.masked}
          models={models}
          close={() => tidy(false)}
          apply={replace}
        />
      )}
      {mask && (
        <div className="modal">
          <div className="sheet mask-sheet">
            <div className="between">
              <h2>遮挡选区中的隐私信息</h2>
              <button onClick={() => show(false)}>
                <X />
              </button>
            </div>
            <p>
              拖动绘制遮挡区域，仅修改出题图片。应用后将清除选区的文字提取结果。
            </p>
            <div
              className="mask-pad"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                origin.current = point(e);
              }}
              onPointerMove={(e) => {
                if (origin.current) draft(bounds([origin.current, point(e)]));
              }}
              onPointerCancel={() => {
                origin.current = null;
                draft(undefined);
              }}
              onPointerUp={(e) => {
                if (!origin.current) return;
                const m = bounds([origin.current, point(e)]);
                if (m.w > 0.1 && m.h > 0.1) add([...marks, m]);
                origin.current = null;
                draft(undefined);
              }}
            >
              <img ref={img} src={source.image} draggable={false} />
              {[...marks, ...(rect ? [rect] : [])].map((m, j) => (
                <span
                  key={j}
                  style={{
                    left: m.x + "%",
                    top: m.y + "%",
                    width: m.w + "%",
                    height: m.h + "%",
                  }}
                />
              ))}
            </div>
            <div className="row">
              <button
                disabled={!marks.length}
                onClick={() => add(marks.slice(0, -1))}
              >
                <Undo2 />
                撤销遮挡
              </button>
              <button
                className="primary"
                disabled={!marks.length}
                onClick={finish}
              >
                应用遮挡
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
