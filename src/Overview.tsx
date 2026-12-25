import { useRef, useState } from "react";
import { X, Bookmark, BookmarkPlus, Focus, Trash2, Scan } from "lucide-react";
import type { Box, Item, Pt } from "./board";
import { boxOf } from "./objects";

type Viewpoint = { id: string; title: string; center: Pt; zoom: number };
type Props = {
  page: string;
  items: Item[];
  visible: Box;
  zoom: number;
  jump: (center: Pt, zoom: number) => void;
  fit: () => void;
  close: () => void;
  quiet: () => void;
  notice: (s: string) => void;
};
export function Overview({
  page,
  items,
  visible,
  zoom,
  jump,
  fit,
  close,
  quiet,
  notice,
}: Props) {
  const key = "board.views." + page;
  const [views, set] = useState<Viewpoint[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [title, write] = useState("");
  const [adding, add] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const [frozen, freeze] = useState<Box>();
  const total = boxOf([...items, visible], 24);
  const scale = Math.max(total.w / 232, total.h / 130);
  const map = frozen || {
    x: total.x + (total.w - scale * 232) / 2,
    y: total.y + (total.h - scale * 130) / 2,
    w: scale * 232,
    h: scale * 130,
  };
  const k = map.w / 232;
  function seek(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const v = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    jump([map.x + u * map.w, map.y + v * map.h], zoom);
  }
  function save(next: Viewpoint[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      add(false);
      write("");
    } catch {
      notice("浏览器无法保存视角，请检查可用空间");
    }
  }
  return (
    <section className="board-overview" aria-label="画布小地图">
      <div className="ov-row">
        <b>画布导航</b>
        <button data-hint="适应全部内容" aria-label="显示全部" onClick={fit}>
          <Scan />
        </button>
        <button aria-label="关闭小地图" onClick={close}>
          <X />
        </button>
      </div>
      <svg
        className="ov-map"
        viewBox={[map.x, map.y, map.w, map.h].join(" ")}
        preserveAspectRatio="none"
        aria-label="点击定位或拖动查看画布"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          freeze(map);
          seek(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e);
        }}
        onLostPointerCapture={() => freeze(undefined)}
      >
        {items.map((i) =>
          i.pts?.length ? (
            <polyline
              key={i.id}
              fill="none"
              stroke={i.color}
              strokeWidth={k * 1.4}
              points={i.pts
                .map(([x, y]) => x + i.x + "," + (y + i.y))
                .join(" ")}
            />
          ) : (
            <rect
              key={i.id}
              x={i.x}
              y={i.y}
              rx={2 * k}
              width={Math.max(k, i.w)}
              height={Math.max(k, i.h)}
              fill={i.q ? "#a89ae9" : i.type === "topic" ? "#77bcff" : i.color}
              fillOpacity={i.q ? 0.82 : 0.45}
            />
          ),
        )}
        <rect
          {...{
            x: visible.x,
            y: visible.y,
            width: visible.w,
            height: visible.h,
          }}
          fill="#7554ee10"
          stroke="#7051ea"
          strokeWidth={1.6 * k}
          rx={2 * k}
        />
      </svg>
      <div className="ov-row">
        <button
          onClick={() => {
            add(!adding);
            requestAnimationFrame(() => field.current?.focus());
          }}
        >
          <BookmarkPlus />
          收藏视角
        </button>
        <button onClick={quiet}>
          <Focus />
          专注模式
        </button>
      </div>
      {adding && (
        <form
          className="ov-row"
          onSubmit={(e) => {
            e.preventDefault();
            save([
              ...views,
              {
                id: crypto.randomUUID(),
                title: title.trim() || "视角 " + (views.length + 1),
                zoom,
                center: [visible.x + visible.w / 2, visible.y + visible.h / 2],
              },
            ]);
          }}
        >
          <input
            aria-label="视角名称"
            maxLength={24}
            placeholder={"视角 " + (views.length + 1)}
            value={title}
            onChange={(e) => write(e.target.value)}
          />
          <button className="soft">保存</button>
        </form>
      )}
      {!!views.length && (
        <div className="ov-list">
          {views.map((v) => (
            <div key={v.id} className="ov-row">
              <button onClick={() => jump(v.center, v.zoom)}>
                <Bookmark />
                <span>{v.title}</span>
              </button>
              <button
                aria-label={"删除视角 " + v.title}
                onClick={() => save(views.filter((other) => other.id !== v.id))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
