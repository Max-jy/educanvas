import { Crosshair, Plus, X } from "lucide-react";
export type FigureLabel = {
  text: string;
  target: string;
  x: number;
  y: number;
};

// Draw the labels on the original image grid, independent of preview zoom.
// Sort each side vertically and separate text baselines to avoid collisions.
export function paintLabels(
  ctx: CanvasRenderingContext2D,
  labels: FigureLabel[],
  unit = Math.min(ctx.canvas.width, ctx.canvas.height),
) {
  const { width: w, height: h } = ctx.canvas;
  const font = unit * 0.038;
  ctx.save();
  ctx.font = "600 " + font + "px Arial, Microsoft YaHei, sans-serif";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const left of [true, false]) {
    const group = labels
      .filter((a) => a.text.trim() && a.x < 50 === left)
      .sort((a, b) => a.y - b.y);
    const gap = Math.min(font * 1.75, h / (group.length + 1));
    let last = -gap;
    group.forEach(({ text, x, y }, i) => {
      const tx = (w * x) / 100,
        ty = (h * y) / 100;
      const cy = Math.min(
        h - gap * (group.length - i),
        Math.max(gap, last + gap, ty),
      );
      last = cy;
      const tw = Math.min(ctx.measureText(text).width, w * 0.27);
      const edge = left ? w * 0.022 : w * 0.978;
      const sign = left ? 1 : -1;
      const start = edge + sign * (tw + font * 0.28);
      const end = start + sign * font * 0.46;
      ctx.lineWidth = font * 0.15;
      ctx.strokeStyle = "white";
      ctx.beginPath();
      ctx.moveTo(start, cy);
      ctx.lineTo(end, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.strokeStyle = "#141926";
      ctx.lineWidth = font * 0.055;
      ctx.stroke();
      ctx.fillStyle = "#141926";
      ctx.beginPath();
      ctx.arc(tx, ty, font * 0.115, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = left ? "left" : "right";
      ctx.strokeStyle = "white";
      ctx.lineWidth = font * 0.23;
      ctx.strokeText(text, edge, cy, tw);
      ctx.fillText(text, edge, cy, tw);
    });
  }
  ctx.restore();
}

export function FigureLabels({
  items,
  disabled,
  hasImage,
  selected,
  select,
  change,
}: {
  items: FigureLabel[];
  disabled: boolean;
  hasImage: boolean;
  selected: number;
  select: (i: number) => void;
  change: (next: FigureLabel[]) => void;
}) {
  function patch(i: number, text: string) {
    change(items.map((item, j) => (i === j ? { ...item, text } : item)));
  }
  return (
    <div className="im-labels">
      <div className="im-line">
        <b>
          图中标注 <small>{items.length} / 12</small>
        </b>
        <button
          type="button"
          disabled={disabled || items.length >= 12}
          onClick={() => {
            change([
              ...items,
              {
                text: String(items.length + 1),
                target: "手动标注",
                x: 50,
                y: 50,
              },
            ]);
            if (hasImage) select(items.length);
          }}
        >
          <Plus />
          添加标注
        </button>
      </div>
      {items.length > 0 && (
        <div className="im-list">
          {items.map((item, i) => (
            <div className="im-row" key={i}>
              <input
                disabled={disabled}
                aria-label={"标注文字 " + (i + 1)}
                maxLength={12}
                value={item.text}
                onChange={(e) => patch(i, e.target.value)}
              />
              <button
                type="button"
                disabled={disabled || !hasImage}
                aria-pressed={selected === i}
                aria-label={"调整标注位置 " + (i + 1)}
                title={item.target}
                onClick={() => select(selected === i ? -1 : i)}
              >
                <Crosshair />
                <span>
                  {selected === i ? "点击图中目标" : item.target || "调整指向"}
                </span>
              </button>
              <button
                type="button"
                aria-label={"移除标注 " + (i + 1)}
                disabled={disabled}
                onClick={() => {
                  select(-1);
                  change(items.filter((_, j) => j !== i));
                }}
              >
                <X />
              </button>
            </div>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <p>
          只印左栏文字。
          {hasImage
            ? "点准星，再点图中部位可调整指向。"
            : "生成后可调整指向，请核对位置。"}
        </p>
      )}
    </div>
  );
}
