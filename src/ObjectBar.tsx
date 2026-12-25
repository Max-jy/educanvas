import { useState } from "react";
import {
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  CopyPlus,
  Trash2,
  Group,
  Ungroup,
  Ellipsis,
  BringToFront,
  SendToBack,
  Lock,
  LockOpen,
  Pencil,
  Sparkles,
  ChevronDown,
  Check,
  Magnet,
  Scan,
} from "lucide-react";
import type { Item, Box } from "./board";
import { groups, layout, type Command, type Layout } from "./objects";
import "./objects.css";
const icons = {
  left: AlignStartVertical,
  centerX: AlignCenterVertical,
  right: AlignEndVertical,
  top: AlignStartHorizontal,
  centerY: AlignCenterHorizontal,
  bottom: AlignEndHorizontal,
  spaceX: AlignHorizontalDistributeCenter,
  spaceY: AlignVerticalDistributeCenter,
};
type Props = {
  items: Item[];
  run: (c: Command) => void;
  box: Box;
  width: number;
  height: number;
  editText: () => void;
  useText: () => void;
  focus: () => void;
};
export function ObjectBar({
  items,
  run,
  box,
  width,
  height,
  editText,
  useText,
  focus,
}: Props) {
  const [menu, set] = useState<"align" | "more">();
  const n = groups(items).length,
    grouped = n === 1 && items.length > 1;
  const locked = items.some((i) => i.locked),
    single = items.length === 1 ? items[0] : undefined;
  const editable =
    single?.type === "text" || (single?.type === "image" && single.text);
  const small = width < 520,
    margin = small ? 8 : 18;
  const above = box.y > 278 || (box.y > 142 && height - box.y - box.h < 280);
  const top = above
    ? Math.min(height - 124, box.y - 66)
    : Math.min(height - 124, Math.max(76, box.y + box.h + 20));
  const middle = Math.max(0, Math.min(width, box.x + box.w / 2));
  const radius = Math.min((width - 2 * margin) / 2, small ? 156 : 211);
  const left = Math.max(
    margin + radius,
    Math.min(width - radius - margin, middle),
  );
  const command = (c: Command) => {
    set(undefined);
    run(c);
  };
  return (
    <div
      className={
        "object-bar" +
        (small ? " compact" : "") +
        ((above && top >= 205) || top > height - 255 ? " above" : "")
      }
      role="toolbar"
      aria-label="板书编辑"
      style={{ left, top, maxWidth: width - 2 * margin }}
    >
      <span className="ob-count">
        {grouped ? "组合" : items.length + " 项"}
      </span>
      {locked ? (
        <button className="ob-action" onClick={() => command("unlock")}>
          <LockOpen />
          解除锁定
        </button>
      ) : (
        <>
          {editable && (
            <button
              className="ob-action"
              onClick={editText}
              aria-label={single?.type === "text" ? "编辑文字" : "编辑公式"}
            >
              <Pencil />
              {single?.type === "text" ? "编辑文字" : "编辑公式"}
            </button>
          )}
          {items.length > 1 && (
            <button
              className="ob-action"
              onClick={() => command(grouped ? "ungroup" : "group")}
              data-hint={grouped ? "取消组合 Ctrl+Shift+G" : "组合 Ctrl+G"}
            >
              {grouped ? <Ungroup /> : <Group />}
              {grouped ? "取消组合" : "组合"}
            </button>
          )}
          {n > 1 && (
            <button
              aria-expanded={menu === "align"}
              onClick={() => set(menu === "align" ? undefined : "align")}
            >
              <AlignStartVertical />
              对齐
              <ChevronDown size={12} />
            </button>
          )}
          <i />
          <button
            aria-label="复制一份"
            data-hint="复制一份 Ctrl+D"
            onClick={() => command("duplicate")}
          >
            <CopyPlus />
          </button>
          <button
            aria-label="删除所选"
            className="ob-delete"
            data-hint="删除所选 Delete"
            onClick={() => command("remove")}
          >
            <Trash2 />
          </button>
          <button
            aria-label="更多操作"
            data-hint="更多操作"
            aria-expanded={menu === "more"}
            onClick={() => set(menu === "more" ? undefined : "more")}
          >
            <Ellipsis />
          </button>
        </>
      )}
      {menu === "align" && (
        <div className="ob-menu ob-align">
          {(Object.keys(layout) as Layout[]).map((key) => {
            const Icon = icons[key];
            return (
              <button
                key={key}
                disabled={key.startsWith("space") && n < 3}
                onClick={() => command(key)}
              >
                <Icon />
                {layout[key]}
              </button>
            );
          })}
        </div>
      )}
      {menu === "more" && (
        <div className="ob-menu">
          <button onClick={() => command("front")}>
            <BringToFront />
            置于顶层
          </button>
          <button onClick={() => command("back")}>
            <SendToBack />
            置于底层
          </button>
          <button onClick={() => command("lock")}>
            <Lock />
            锁定所选
          </button>
          <button
            onClick={() => {
              set(undefined);
              focus();
            }}
          >
            <Scan />
            聚焦所选
          </button>
          {single?.text && (
            <button
              onClick={() => {
                set(undefined);
                useText();
              }}
            >
              <Sparkles />
              用此文字出题
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function SnapButton({
  active,
  toggle,
}: {
  active: boolean;
  toggle: () => void;
}) {
  return (
    <button
      className="snap-toggle"
      aria-label="智能吸附"
      aria-pressed={active}
      data-hint={active ? "智能吸附已开启 · 按住 Alt 暂停" : "开启智能吸附"}
      onClick={toggle}
    >
      <Magnet />
      {active && <Check />}
    </button>
  );
}
