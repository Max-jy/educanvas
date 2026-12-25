import { mathNodes } from "./MathText";
import {
  Children,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useId,
  type ReactNode,
  type InputHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  Check,
  ChevronDown,
  TriangleAlert,
  CloudUpload,
  CircleHelp,
  X,
  Search,
} from "lucide-react";
import "./controls.css";
type Item = { label: string; value: string };
function labelOf(child: ReactNode): string {
  if (Array.isArray(child)) return child.map(labelOf).join("");
  return child == null || typeof child === "boolean" ? "" : String(child);
}
type Props = {
  value: string | number;
  children: ReactNode;
  "aria-label"?: string;
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
};
export function Select(props: Props) {
  const items: Item[] = [];
  Children.forEach(props.children, (c) => {
    if (!isValidElement<{ value?: string | number; children: ReactNode }>(c))
      return;
    const label = labelOf(c.props.children);
    items.push({ label, value: String(c.props.value ?? label) });
  });
  return (
    <Picker
      items={items}
      name={props["aria-label"]}
      disabled={props.disabled}
      value={String(props.value)}
      change={(value) => props.onChange({ target: { value } })}
    />
  );
}
export function Suggest({
  items,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { items: string[] }) {
  return (
    <Picker
      items={items.map((label) => ({ label, value: label }))}
      input={input}
      value={String(input.value || "")}
      change={(v) =>
        input.onChange?.({
          target: { value: v },
        } as React.ChangeEvent<HTMLInputElement>)
      }
    />
  );
}
function Picker({
  items,
  value,
  change,
  input,
  name,
  disabled,
}: {
  items: Item[];
  value: string;
  change: (v: string) => void;
  input?: InputHTMLAttributes<HTMLInputElement>;
  name?: string;
  disabled?: boolean;
}) {
  const [open, show] = useState(false),
    [active, mark] = useState(0),
    [query, search] = useState("");
  const anchor = useRef<HTMLButtonElement & HTMLInputElement>(null),
    menu = useRef<HTMLDivElement>(null),
    finder = useRef<HTMLInputElement>(null);
  const id = useId(),
    filtered = items.filter((i) =>
      i.label.toLowerCase().includes((input ? value : query).toLowerCase()),
    );
  const selected = items.find((i) => i.value === value),
    searchable = !input && items.length >= 12;
  const close = () => {
    show(false);
    search("");
  };
  function begin() {
    if (!items.length || disabled) return;
    mark(
      Math.max(
        0,
        filtered.findIndex((i) => i.value === value),
      ),
    );
    show(true);
  }
  function choose(i: Item) {
    close();
    anchor.current?.focus({ preventScroll: true });
    change(i.value);
  }
  useLayoutEffect(() => {
    if (!open || !menu.current || !anchor.current) return;
    const ref = anchor.current,
      el = menu.current;
    function place() {
      const r = ref.getBoundingClientRect(),
        space = innerHeight - r.bottom - 12,
        up = space < Math.min(260, el.scrollHeight) && space < r.top;
      const width = Math.min(
        innerWidth - 20,
        Math.max(
          r.width,
          152,
          Math.min(
            355,
            Math.max(...items.map((i) => i.label.length * 13 + 60)),
          ),
        ),
      );
      el.style.width = width + "px";
      el.style.maxHeight =
        Math.max(80, Math.min(320, up ? r.top - 12 : space)) + "px";
      el.style.left =
        Math.max(10, Math.min(r.left, innerWidth - width - 10)) + "px";
      el.style.top = up ? "auto" : r.bottom + 5 + "px";
      el.style.bottom = up ? innerHeight - r.top + 5 + "px" : "auto";
    }
    place();
    finder.current?.focus({ preventScroll: true });
    function outside(e: Event) {
      if (!el.contains(e.target as Node) && !ref.contains(e.target as Node))
        close();
    }
    function scroll(e: Event) {
      if (!el.contains(e.target as Node)) place();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  useEffect(() => {
    if (open) {
      const el = menu.current?.querySelector<HTMLElement>(
        "[data-current=true]",
      );
      if (el && el.parentElement) {
        const list = el.parentElement;
        if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
        else if (
          el.offsetTop + el.offsetHeight >
          list.clientHeight + list.scrollTop
        )
          list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
      }
    }
  }, [open, active, query]);
  function key(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Tab") {
      close();
      return;
    }
    if (!open && ["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      begin();
      return;
    }
    if (
      !open ||
      !["ArrowDown", "ArrowUp", "Enter", "Escape", "Home", "End"].includes(
        e.key,
      )
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      close();
      anchor.current?.focus();
      return;
    }
    if (e.key === "Enter") {
      if (filtered[active]) choose(filtered[active]);
      return;
    }
    const n = filtered.length || 1;
    mark(
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? n - 1
          : (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n,
    );
  }
  const aria = {
    role: "combobox",
    "aria-controls": open ? id : undefined,
    "aria-expanded": open,
    "aria-activedescendant": open ? id + "-" + active : undefined,
    "aria-haspopup": "listbox" as const,
    onKeyDown: key,
  };
  return (
    <>
      {input ? (
        <input
          {...input}
          {...aria}
          ref={anchor}
          onClick={begin}
          onChange={(e) => {
            input.onChange?.(e);
            mark(0);
            show(items.length > 0);
          }}
        />
      ) : (
        <button
          {...aria}
          aria-label={name}
          disabled={disabled}
          type="button"
          className="ui-select"
          ref={anchor}
          onClick={() => (open ? close() : begin())}
        >
          <span>{selected?.label || value || "请选择"}</span>
          <ChevronDown />
        </button>
      )}
      {open &&
        createPortal(
          <div
            className="ui-popup"
            ref={menu}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={key}
          >
            {searchable && (
              <div className="ui-filter">
                <Search />
                <input
                  placeholder="搜索选项"
                  ref={finder}
                  role="searchbox"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    mark(0);
                  }}
                />
              </div>
            )}
            <div role="listbox" id={id} aria-label={name}>
              {filtered.map((i, n) => (
                <div
                  key={i.value}
                  id={id + "-" + n}
                  role="option"
                  data-current={active === n}
                  aria-selected={value === i.value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i)}
                >
                  <span>{i.label}</span>
                  {value === i.value && <Check />}
                </div>
              ))}
              {!filtered.length && <small>没有匹配项</small>}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
export function ask(message: string, option?: ReactNode): Promise<boolean> {
  const sending = /将向|发送.*题干/.test(message),
    danger = /删除|移除|清空|撤销核对|覆盖|丢失/.test(message) && !sending;
  const action = sending
    ? "确认发送"
    : message.startsWith("停止等待")
      ? "停止等待"
      : message.includes("切换学段")
        ? "继续切换"
        : message.includes("同步原题")
          ? "同步原题"
          : message.includes("撤销核对")
            ? "撤销核对"
            : message.includes("删除")
              ? "确认删除"
              : message.includes("移除")
                ? "确认移除"
                : message.includes("清空")
                  ? "确认清空"
                  : message.includes("加入")
                    ? "确认加入"
                    : message.includes("打印")
                      ? "继续打印"
                      : "继续";
  const Icon = sending ? CloudUpload : danger ? TriangleAlert : CircleHelp;
  const el = document.createElement("dialog");
  el.className = "ui-dialog" + (danger ? " destructive" : "");
  el.setAttribute("role", "alertdialog");
  el.setAttribute("aria-labelledby", "ui-title");
  el.setAttribute("aria-describedby", "ui-message");
  document.body.append(el);
  return new Promise((resolve) => {
    const root = createRoot(el);
    const finish = (yes: boolean) => {
      el.close();
      root.unmount();
      el.remove();
      resolve(yes);
    };
    el.oncancel = (e) => {
      e.preventDefault();
      finish(false);
    };
    el.onclick = (e) => {
      if (e.target === el) finish(false);
    };
    root.render(
      <div className="ui-confirm">
        <div className="ui-dialog-title">
          <span>
            <Icon size={20} />
          </span>
          <b id="ui-title">{sending ? "向模型发送内容" : action}</b>
          <button aria-label="关闭确认框" onClick={() => finish(false)}>
            <X />
          </button>
        </div>
        <p id="ui-message">{message}</p>
        {option}
        <div className="ui-btns">
          <button className="ui-cancel" onClick={() => finish(false)}>
            取消
          </button>
          <button className="primary ui-ok" onClick={() => finish(true)}>
            {action}
          </button>
        </div>
      </div>,
    );
    requestAnimationFrame(() => {
      if (el.isConnected) {
        el.showModal();
        el.querySelector<HTMLButtonElement>(".ui-cancel")?.focus();
      }
    });
  });
}
export function Tooltips() {
  useEffect(() => {
    const tip = document.createElement("div");
    tip.setAttribute("role", "tooltip");
    tip.className = "ui-tip";
    tip.hidden = true;
    document.body.append(tip);
    let timer: number,
      target: HTMLElement | null = null;
    const hide = () => {
      clearTimeout(timer);
      tip.hidden = true;
      target = null;
    };
    const enter = (e: Event) => {
      if (e instanceof PointerEvent && (e.pointerType !== "mouse" || e.buttons))
        return;
      if (!(e.target instanceof HTMLElement || e.target instanceof SVGElement))
        return;
      const node = e.target.closest<HTMLElement>("[data-hint]");
      if (target === node) return;
      hide();
      if (
        !node?.dataset.hint ||
        node.matches(":disabled") ||
        (e.type === "focusin" && !node.matches(":focus-visible"))
      )
        return;
      target = node;
      timer = window.setTimeout(() => {
        if (
          !node.isConnected ||
          !node.dataset.hint ||
          document.querySelector(".ui-popup,.ui-dialog")
        )
          return;
        const content = node.dataset.hint;
        const r = node.getBoundingClientRect();
        tip.classList.toggle("detail", node.matches(".ex-snippet,.ex-cut"));
        tip.replaceChildren(
          ...mathNodes(
            content.length > 430 ? content.slice(0, 430) + "…" : content,
          ),
        );
        tip.hidden = false;
        const x = Math.max(
          8,
          Math.min(
            innerWidth - 8 - tip.offsetWidth,
            r.left + (r.width - tip.offsetWidth) / 2,
          ),
        );
        tip.style.left = x + "px";
        const y =
          r.bottom + 8 + tip.offsetHeight > innerHeight
            ? r.top - tip.offsetHeight - 8
            : r.bottom + 8;
        tip.style.top = Math.max(8, y) + "px";
      }, 380);
    };
    const leave = (e: PointerEvent) => {
      if (
        target &&
        (!(e.relatedTarget instanceof Node) ||
          !target.contains(e.relatedTarget))
      )
        hide();
    };
    document.addEventListener("pointerover", enter);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusin", enter);
    const end = ["focusout", "pointerdown", "keydown", "scroll"];
    end.forEach((n) => document.addEventListener(n, hide, true));
    return () => {
      hide();
      tip.remove();
      document.removeEventListener("pointerover", enter);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("focusin", enter);
      end.forEach((n) => document.removeEventListener(n, hide, true));
    };
  }, []);
  return null;
}
