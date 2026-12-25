import { useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  ArrowRight,
  Check,
  ScanLine,
  LoaderCircle,
  RotateCw,
  Shapes,
  Sigma,
  WandSparkles,
  X,
} from "lucide-react";
import katex from "katex";
import { api } from "./api";
import { ask } from "./Controls";
import { capture, item, loadImage, type Item, type Box } from "./board";
import { figures, analyzeInk, cleanShape, type Shape, type Kind } from "./ink";
import { simpleExpression } from "./inkFormula";
import type { ModelInfo } from "./ModelSettings";
import "./tidy.css";

function preview(items: Item[], box: Box) {
  const pad = Math.max(10, Math.max(box.w, box.h) * 0.08);
  return capture(items, {
    x: box.x - pad,
    y: box.y - pad,
    w: box.w + 2 * pad,
    h: box.h + 2 * pad,
  });
}

async function formulaObject(
  el: HTMLElement,
  latex: string,
  area: Box,
  pen: Item,
  signal: AbortSignal,
) {
  const { toBlob } = await import("html-to-image");
  await document.fonts.ready;
  signal.throwIfAborted();
  if (
    !el.isConnected ||
    !el.querySelector(".katex") ||
    el.offsetWidth > 3400 ||
    el.offsetHeight > 900
  )
    throw Error("公式过长或无效，请拆分后重试。");
  const png = await toBlob(el, { pixelRatio: 3, preferredFontFormat: "woff2" });
  if (!png) throw Error("公式排版失败，请检查输入。");
  const { url } = await api("images", "POST", png, signal);
  const img = await loadImage(url);
  const ratio = img.width / img.height;
  const w = Math.min(Math.max(44, area.w), Math.max(area.h, 32) * ratio),
    h = w / ratio;
  return item(
    "image",
    area.x + (area.w - w) / 2,
    area.y + (area.h - h) / 2,
    w,
    h,
    { src: url, text: latex, color: pen.color },
  );
}

type Props = {
  pens: Item[];
  settings: () => void;
  models: ModelInfo;
  masked?: boolean;
  close: () => void;
  apply: (result: Item) => void;
};
export function TidyDialog({
  pens,
  settings,
  models,
  masked,
  close,
  apply,
}: Props) {
  const fit = useMemo(() => analyzeInk(pens), [pens]);
  const expression = useMemo(() => simpleExpression(pens), [pens]);
  const source = useMemo(() => preview(pens, fit.area), [pens, fit]);
  const [kind, choose] = useState<Kind | undefined>(
    fit.preferred || (expression ? "formula" : undefined),
  );
  const [latex, write] = useState(expression),
    [corner, turn] = useState(0);
  const [status, report] = useState(
    kind ? "本地识别" : "请选择图形或使用 AI 识别",
  );
  const [busy, wait] = useState(""),
    [error, warn] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    formula = useRef<HTMLDivElement>(null);
  const task = useRef<AbortController | null>(null);
  const cfg = models.ai.profiles.find(
    (p) => p.id === models.ai.active && !p.textOnly,
  );
  const pen = pens[0];
  const shape = useMemo(
    () =>
      kind && kind !== "formula"
        ? cleanShape(fit, kind, pen, corner)
        : undefined,
    [kind, corner, fit, pen],
  );
  const result = useMemo(() => shape && preview([shape], shape), [shape]);
  const math = kind === "formula";
  const [valid, validate] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      task.current?.abort();
      el.close();
    };
  }, []);

  useLayoutEffect(() => {
    const el = formula.current;
    validate(false);
    if (!el) return;
    el.replaceChildren();
    if (!latex.trim()) return;
    try {
      katex.render(latex.trim(), el, {
        output: "html",
        throwOnError: true,
        strict: "ignore",
        trust: false,
        maxExpand: 180,
        maxSize: 10,
      });
      validate(true);
    } catch {
      el.replaceChildren();
    }
  }, [latex, math, busy === "read"]);

  function change(k: Kind) {
    choose(k);
    turn(0);
    warn("");
    report("手动调整");
  }
  async function recognize() {
    if (busy || !cfg || masked) return;
    const current = dialog.current;
    if (
      !(await ask(
        "将向 " +
          cfg.base +
          " 的 " +
          (cfg.vision || cfg.model) +
          " 发送左侧预览中的 " +
          pens.length +
          " 笔手写内容，识别一个图形或一条公式。仅发送笔迹图，不包含背景和题卡。可能产生费用，请先核对图片。",
      )) ||
      !current?.isConnected
    )
      return;
    const controller = new AbortController();
    task.current = controller;
    wait("read");
    warn("");
    try {
      const data = await api(
        "studio",
        "POST",
        { action: "tidy", revision: models.ai.revision, image: source },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (data.kind === "formula") write(data.latex);
      else if (!Object.hasOwn(figures, data.kind))
        throw Error("无法识别，请手动选择。");
      choose(data.kind);
      turn(0);
      report("AI 识别");
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message);
    } finally {
      wait("");
      task.current = null;
    }
  }
  async function accept() {
    if (busy) return;
    if (shape) {
      apply(shape);
      return;
    }
    if (!math || !valid || !formula.current) return;
    const controller = new AbortController();
    task.current = controller;
    wait("save");
    warn("");
    try {
      const ready = await formulaObject(
        formula.current,
        latex.trim(),
        fit.area,
        pen,
        controller.signal,
      );
      if (!controller.signal.aborted) apply(ready);
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message);
    } finally {
      wait("");
      task.current = null;
    }
  }
  const choices = Object.keys(figures) as Shape[];
  return (
    <dialog
      className="tidy-dialog"
      ref={dialog}
      role="dialog"
      aria-label="笔迹规整化"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="tidy-heading">
        <span>
          <WandSparkles />
        </span>
        <h2>笔迹规整化</h2>
        <button aria-label="关闭规整化" onClick={close}>
          <X />
        </button>
      </div>
      <div className="tidy-pair">
        <section>
          <div>
            原笔迹 <small>{pens.length} 笔</small>
          </div>
          <div className="tidy-frame">
            <img src={source} alt="选中的原笔迹" />
          </div>
        </section>
        <ArrowRight />
        <section>
          <div>
            规整预览 <small>{math ? "公式" : kind ? figures[kind] : ""}</small>
          </div>
          <div className="tidy-frame">
            {busy === "read" ? (
              <span>
                <LoaderCircle className="spin" /> 正在识别…
              </span>
            ) : math ? (
              <>
                <div
                  className="tidy-tex"
                  ref={formula}
                  style={{ color: pen.color }}
                />
                {!valid && (
                  <span>
                    {latex.trim() ? "请检查公式语法" : "输入公式或点击 AI 识别"}
                  </span>
                )}
              </>
            ) : result ? (
              <img src={result} alt="规整后的图形" />
            ) : (
              <span>请选择下方类型</span>
            )}
          </div>
        </section>
      </div>
      <div className="tidy-types">
        <button
          aria-pressed={!math}
          disabled={!!busy}
          onClick={() => change(fit.preferred || "right")}
        >
          <Shapes />
          几何图形
        </button>
        <button
          aria-pressed={math}
          disabled={!!busy}
          onClick={() => change("formula")}
        >
          <Sigma />
          公式
        </button>
        <small>{status}</small>
      </div>
      {math ? (
        <div className="tidy-edit">
          <textarea
            aria-label="规整公式 LaTeX"
            disabled={!!busy}
            maxLength={600}
            placeholder="输入 LaTeX，如 x^2 + y^2 = r^2"
            value={latex}
            onChange={(e) => {
              write(e.target.value);
              report("手动调整");
              warn("");
            }}
          />
          <div>
            {[
              ["分式", "\\frac{a}{b}"],
              ["根号", "\\sqrt{x}"],
              ["平方", "^{2}"],
              ["下标", "_{1}"],
              ["乘号", "\\times "],
              ["圆周率", "\\pi "],
            ].map(([name, tex]) => (
              <button
                key={name}
                disabled={!!busy}
                onClick={() => {
                  write((latex + tex).slice(0, 600));
                  report("手动调整");
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="tidy-shapes">
          {choices.map((k) => (
            <button
              key={k}
              aria-pressed={kind === k}
              disabled={!!busy}
              onClick={() => change(k)}
            >
              {figures[k]}
            </button>
          ))}
          {kind === "right" && (
            <button
              className="tidy-corner"
              disabled={!!busy}
              onClick={() => {
                turn((corner + 1) % 5);
                report("手动调整");
              }}
            >
              <RotateCw />
              切换直角位置
            </button>
          )}
        </div>
      )}
      <div className="tidy-ai">
        <div>
          <b>
            {masked
              ? "已遮挡，限本地规整"
              : cfg
                ? cfg.vision || cfg.model
                : "本地识别"}
          </b>
          <small>
            {masked
              ? "请重新圈选不含敏感信息的笔迹。"
              : cfg
                ? "识别手绘图形或手写公式，发送前需确认。"
                : "复杂公式可在设置中启用支持识图的模型。"}
          </small>
        </div>
        {busy === "read" ? (
          <button onClick={() => task.current?.abort()}>取消识别</button>
        ) : !cfg && !masked ? (
          <button
            className="soft"
            disabled={!!busy}
            onClick={() => {
              close();
              settings();
            }}
          >
            <ScanLine />
            设置识图
          </button>
        ) : (
          <button
            className="soft"
            disabled={!cfg || !!busy || masked}
            onClick={recognize}
          >
            <ScanLine />
            AI 识别
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="tidy-footer">
        <small>仅替换完整选中的笔迹，可撤销</small>
        <button onClick={close}>取消</button>
        <button
          className="primary tidy-use"
          disabled={!!busy || (!shape && !(math && valid))}
          onClick={accept}
        >
          <Check />
          {busy === "save" ? "排版中…" : "应用规整"}
        </button>
      </div>
    </dialog>
  );
}
