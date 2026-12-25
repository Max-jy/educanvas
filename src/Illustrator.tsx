import {
  styles,
  renderCanvas,
  type Point,
  imageInstructions,
  storeDiagram,
  storeCanvas,
} from "./drawingTools";
import { FigureLabels, type FigureLabel } from "./FigureLabels";
import { imageRoute, planNotice } from "./imageRoute.mjs";
import { createContext, useContext, useState, useEffect, useRef } from "react";
import {
  Sparkles,
  ImagePlus,
  Undo2,
  ZoomIn,
  ZoomOut,
  Settings2,
  X,
  LoaderCircle,
  Check,
  RefreshCw,
  ArrowLeft,
  MousePointerClick,
  TriangleAlert,
} from "lucide-react";
import { ask } from "./Controls";
import { ImageSettings, previewImage } from "./ImageSettings";
import { api } from "./api";
import type { ModelInfo } from "./ModelSettings";
import type { Question } from "./board";
import { autoFigure, figureSrc, names, type Figure } from "./figures";

export type Drawing = {
  question: Question;
  apply: (f: Figure) => void;
  direct?: boolean;
};
export const DrawingContext = createContext<(d: Drawing) => void>(() => {});
export function DrawButton({
  question,
  apply,
  direct,
  disabled,
}: Drawing & { disabled?: boolean }) {
  const open = useContext(DrawingContext);
  return (
    <button
      className="im-launch"
      disabled={disabled}
      aria-label="AI 生图"
      data-hint="AI 生图"
      type="button"
      onClick={() => open({ question, apply, direct })}
    >
      <ImagePlus />
      {!direct && "AI 生图"}
    </button>
  );
}
function idea(q: Question) {
  const heart =
    /心脏|心房|心室/.test(q.stem) &&
    !/鱼|蛙|鸟|动物|爬行|两栖|昆虫|模型电路/.test(q.stem);
  const subject = q.subject && q.subject !== "自动学科" ? q.subject : "学科";
  const base = heart
    ? "绘制生物教材使用的人体心脏正面剖面示意图，四个腔室轮廓分明，展示心脏与主要血管的连接关系，两侧留出标注空间。"
    : "绘制一幅适合" + subject + "试题的教学插图。";
  return (
    base +
    (q.stem.trim()
      ? "\n依据以下题干设计画面，只画必要信息，不要抄写题干或给出答案。\n" +
        q.stem.trim().slice(0, 1800)
      : "")
  );
}
export function Illustrator({
  drawing: d,
  info,
  update,
  close,
}: {
  drawing: Drawing;
  info: ModelInfo;
  update: (s: ModelInfo) => void;
  close: () => void;
}) {
  const config = info.ai.image;
  const exact = autoFigure(d.question.stem);
  const draft =
    d.question.figure?.type === "upload" ? d.question.figure.draft : undefined;
  const route = config && imageRoute(config.base, config.model);
  const planner = info.ai.profiles.find(
    (p) => p.id === (info.ai.active || "cpu"),
  );
  const initial = planner
    ? d.question.stem.trim().slice(0, 2600)
    : idea(d.question);
  const [planned, plannedByAI] = useState(!!draft),
    [conditions, setConditions] = useState(draft?.conditions || ""),
    [keepConditions, keep] = useState(draft?.conditions !== undefined),
    [note, explain] = useState(draft?.note || ""),
    [targets, setTargets] = useState<FigureLabel[]>(draft?.labels || []),
    [selected, select] = useState(-1),
    [blank, setBlank] = useState(draft?.blank || false);
  const [setup, toggle] = useState(!config || !!route?.issue),
    [prompt, write] = useState(draft?.prompt || initial),
    [style, mode] = useState(draft?.style ?? config?.style ?? 0),
    [error, warn] = useState(""),
    [busy, wait] = useState(""),
    [image, show] = useState<HTMLImageElement>(),
    [marks, setMarks] = useState<Point[]>(draft?.marks || []),
    [scale, zoom] = useState(1),
    [verified, check] = useState(false);
  useEffect(() => {
    if (!draft || !/^\/images\/[a-f0-9-]+\.png$/.test(draft.source)) return;
    let current = true;
    const img = new Image();
    img.src = draft.source;
    wait("load");
    img
      .decode()
      .then(() => {
        if (current) show(img);
      })
      .catch(() => {
        if (current) warn("找不到自动配图的底图，可重新生成。");
      })
      .finally(() => {
        if (current) wait("");
      });
    return () => {
      current = false;
    };
  }, [draft]);
  const viewport = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    cancel = useRef<AbortController | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      cancel.current?.abort();
      previous?.focus();
    };
  }, []);
  async function leave() {
    if (busy === "save") return;
    if (busy && !(await ask("停止等待并关闭？已发送的请求可能计费。"))) return;
    if (
      !busy &&
      image &&
      (!draft ||
        image.getAttribute("src") !== draft.source ||
        JSON.stringify(targets) !== JSON.stringify(draft.labels) ||
        JSON.stringify(marks) !== JSON.stringify(draft.marks || []) ||
        blank !== !!draft.blank ||
        prompt !== draft.prompt ||
        conditions !== (draft.conditions || "")) &&
      !(await ask("关闭会丢失尚未采用的预览图，确认关闭？"))
    )
      return;
    cancel.current?.abort();
    close();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".ui-dialog,.ui-popup"))
        return;
      e.stopImmediatePropagation();
      e.preventDefault();
      void leave();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  useEffect(() => {
    if (canvas.current && image)
      renderCanvas(canvas.current, image, marks, blank ? [] : targets);
  }, [image, marks, setup, targets, blank]);
  useEffect(() => {
    const view = viewport.current;
    if (view && image) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      view.scrollTop = (view.scrollHeight - view.clientHeight) / 2;
    }
  }, [image, scale, setup]);
  function changeTargets(next: FigureLabel[]) {
    setTargets(next);
    check(false);
  }
  function reset() {
    write(initial);
    plannedByAI(false);
    setConditions("");
    keep(false);
    explain("");
    warn("");
    changeTargets([]);
    select(-1);
    setBlank(false);
  }
  async function plan() {
    if (!planner || busy || !prompt.trim()) return;
    const local = planner.id === "cpu";
    if (
      !(await ask(
        (local
          ? "使用本机千问离线分析。"
          : "将向 " +
            planner.base +
            " 的 " +
            planner.model +
            " 发送当前文本框内容和题干条件、学段、学科和风格，可能产生费用。请先删除个人信息。") +
          "生成绘图要求和标注建议，不发送答案栏、解析或已有图片。" +
          (targets.length
            ? "将参考现有标注文字及所指部位，成功后更新标注。"
            : "") +
          "此次不调用生图模型。是否继续？",
      ))
    )
      return;
    const controller = new AbortController();
    cancel.current = controller;
    wait("plan");
    warn("");
    try {
      const result = await api(
        "illustrate",
        "POST",
        {
          revision: info.ai.revision,
          action: "plan",
          source: prompt.trim(),
          ...(planned && keepConditions ? { conditions } : {}),
          labels: targets.map(({ text, target }) => ({ text, target })),
          subject: d.question.subject,
          stage: d.question.stage,
          style: styles[style],
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      write(result.prompt);
      setConditions(result.conditions || "");
      keep(true);
      plannedByAI(true);
      explain(result.note);
      changeTargets(result.labels);
      select(-1);
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message);
    } finally {
      wait("");
      cancel.current = null;
    }
  }
  const overlay = planned || targets.length > 0;
  async function generate() {
    if (!config || busy || !prompt.trim() || !route) return;
    if (route.issue) {
      toggle(true);
      return;
    }
    if (
      !(await ask(
        (route.plan ? planNotice + " " : "") +
          "将向 " +
          route.url +
          " 的 " +
          config.model +
          " 发送题干条件、绘图要求、风格和构图指令（含 AI 建议的部位与坐标）。" +
          (overlay && !blank ? "标注由白板在本机绘制。" : "") +
          "生成 1 张图片，可能产生费用。" +
          (image ? "新图成功后会替换预览和手动编号。" : "") +
          "请先移除个人信息。是否继续？",
      ))
    )
      return;
    const controller = new AbortController();
    cancel.current = controller;
    warn("");
    wait("draw");
    try {
      const img = await previewImage(
        {
          revision: info.ai.revision,
          prompt: imageInstructions(
            prompt,
            style,
            targets,
            blank || overlay,
            conditions,
          ),
        },
        controller.signal,
      );

      if (controller.signal.aborted) return;
      show(img);
      select(-1);
      zoom(1);
      check(false);
      setMarks([]);
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message);
    } finally {
      wait("");
      cancel.current = null;
    }
  }
  async function adopt() {
    if (!canvas.current || !image || busy || !verified) return;
    wait("save");
    warn("");
    try {
      if (!planned) {
        const url = await storeCanvas(canvas.current);
        d.apply({ type: "upload", url, generated: true });
        close();
        return;
      }
      const existing =
        image.getAttribute("src") === draft?.source ? draft.source : undefined;
      d.apply(
        await storeDiagram(
          image,
          {
            prompt,
            conditions,
            style,
            labels: targets,
            note,
            marks,
            blank,
            checked: true,
          },
          undefined,
          existing,
        ),
      );
      close();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait("");
    }
  }
  function mark(next: Point[]) {
    setMarks(next);
    check(false);
  }
  return (
    <div className="im-cover">
      <section
        className={"im-window" + (setup ? " configuring" : "")}
        role="dialog"
        aria-modal="true"
        aria-label="AI 生图工作台"
      >
        <div className="im-bar">
          {setup && config && !route?.issue ? (
            <button onClick={() => toggle(false)}>
              <ArrowLeft />
              返回绘图
            </button>
          ) : (
            <b>
              <Sparkles />
              AI 生图
            </b>
          )}
          <span className="im-fill" />
          {!setup && (
            <button disabled={!!busy} onClick={() => toggle(true)}>
              <Settings2 />
              {config?.model || "配置生图"}
            </button>
          )}
          <button ref={closeRef} aria-label="关闭生图" onClick={leave}>
            <X />
          </button>
        </div>
        {setup ? (
          <ImageSettings
            info={info}
            update={update}
            done={(enabled) => {
              if (enabled) toggle(false);
              else close();
            }}
          />
        ) : (
          <div className="im-body">
            <div className="im-controls">
              {exact && (
                <div className="im-local">
                  <img
                    src={figureSrc(exact)}
                    alt={
                      exact.type === "refraction"
                        ? "按题干计算的折射光路"
                        : "按题干计算的" + names[exact.type]
                    }
                  />
                  <button
                    className="soft"
                    disabled={!!busy}
                    onClick={async () => {
                      if (
                        await ask(
                          "使用按题干计算的" +
                            names[exact.type] +
                            "？将替换现有配图，无需调用生图模型。",
                        )
                      ) {
                        d.apply(exact);
                        close();
                      }
                    }}
                  >
                    {exact.type === "refraction"
                      ? "使用本地折射图"
                      : "使用本地" + names[exact.type]}
                  </button>
                </div>
              )}
              <div className="im-compose">
                <b>{planned ? "绘图要求" : "题干与要求"}</b>
                {busy === "plan" ? (
                  <button
                    className="soft"
                    onClick={() => cancel.current?.abort()}
                  >
                    <LoaderCircle className="spin" />
                    取消分析
                  </button>
                ) : (
                  <button
                    className={planned ? "soft" : "primary"}
                    disabled={!planner || !prompt.trim() || !!busy}
                    onClick={plan}
                  >
                    <Sparkles />
                    {planned ? "AI 再优化" : "AI 生成绘图要求"}
                  </button>
                )}
              </div>
              <textarea
                aria-label="绘图要求"
                value={prompt}
                disabled={!!busy}
                maxLength={2600}
                onChange={(e) => {
                  write(e.target.value);
                  check(false);
                }}
                placeholder="描述结构、观察方向和需要看清的细节…"
              />
              <div className="im-line">
                <button disabled={!!busy} onClick={reset}>
                  <RefreshCw />
                  还原题干
                </button>
                <small>{prompt.length} / 2600</small>
              </div>
              {planned && (
                <label className="im-conditions">
                  <b>题干条件</b>
                  <small>优先保留，可修改</small>
                  <textarea
                    aria-label="题干条件"
                    value={conditions}
                    maxLength={600}
                    disabled={!!busy}
                    placeholder="补充主体数量、方向、位置和已知尺寸…"
                    onChange={(e) => {
                      setConditions(e.target.value);
                      keep(true);
                      check(false);
                    }}
                  />
                </label>
              )}
              {!planner && <p>请在设置中启用出题模型，或手动编写绘图要求。</p>}
              {note && (
                <div className="im-policy" role="note">
                  {note}
                </div>
              )}
              <b>插图风格</b>
              <div className="im-styles">
                {styles.map((s, i) => (
                  <button
                    key={s}
                    disabled={!!busy}
                    aria-pressed={style === i}
                    onClick={() => mode(i)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <label className="im-blank">
                <input
                  type="checkbox"
                  disabled={!!busy}
                  checked={blank}
                  onChange={(e) => {
                    setBlank(e.target.checked);
                    select(-1);
                    check(false);
                  }}
                />
                无标注底图
              </label>
              {!blank && (
                <FigureLabels
                  items={targets}
                  disabled={!!busy}
                  hasImage={!!image}
                  selected={selected}
                  select={select}
                  change={changeTargets}
                />
              )}
              {!blank && !targets.length && (
                <p>
                  {planned
                    ? "可添加标注文字，生成后在图中定位。"
                    : "推荐先用 AI 提取标注。直接生图由绘图模型排字。"}
                </p>
              )}
              {blank && <p>下次生图不绘制文字。关闭自动标注后仍可手动编号。</p>}
              <div className="im-fill" />
              {error && (
                <p className="model-alert" role="alert">
                  {error}
                </p>
              )}
              {busy === "draw" ? (
                <button
                  className="soft"
                  onClick={() => cancel.current?.abort()}
                >
                  取消生成
                </button>
              ) : (
                <button
                  className={planner && !planned ? "soft" : "primary"}
                  disabled={!prompt.trim() || !!busy}
                  onClick={generate}
                >
                  <Sparkles />
                  {image ? "重新生成" : "生成预览"}
                </button>
              )}
            </div>
            <div className="im-view">
              <div className="im-line">
                <b>题图预览</b>
                {image && (
                  <div className="im-zoom">
                    <button
                      aria-label="缩小题图"
                      disabled={scale <= 1 || !!busy}
                      onClick={() => zoom(scale - 0.5)}
                    >
                      <ZoomOut />
                    </button>
                    <button
                      aria-label="还原预览比例"
                      disabled={!!busy}
                      onClick={() => zoom(1)}
                    >
                      {scale * 100}%
                    </button>
                    <button
                      aria-label="放大题图"
                      disabled={scale >= 3 || !!busy}
                      onClick={() => zoom(scale + 0.5)}
                    >
                      <ZoomIn />
                    </button>
                  </div>
                )}
                <button
                  disabled={!marks.length || !!busy}
                  onClick={() => mark(marks.slice(0, -1))}
                >
                  <Undo2 />
                  撤销编号
                </button>
              </div>
              <div className="im-paper">
                {image && (
                  <div ref={viewport} className="im-scroll">
                    <div
                      className="im-stage"
                      style={{
                        width: scale * 100 + "%",
                        height: scale * 100 + "%",
                      }}
                    >
                      <canvas
                        style={{
                          width:
                            "min(100cqw, " +
                            (100 * image.naturalWidth) / image.naturalHeight +
                            "cqh)",
                          height: "auto",
                        }}
                        aria-label="预览图，点击添加编号"
                        ref={canvas}
                        onClick={(e) => {
                          if (busy) return;
                          const b = e.currentTarget.getBoundingClientRect();
                          const el = e.currentTarget;
                          const pad = Number(el.dataset.padding || 0);
                          const u =
                            (((e.clientX - b.left) * el.width) / b.width -
                              pad) /
                            (el.width - 2 * pad);
                          if (u < 0 || u > 1) return;
                          if (selected >= 0) {
                            changeTargets(
                              targets.map((t, i) =>
                                i === selected
                                  ? {
                                      ...t,
                                      x: 100 * u,
                                      y: (100 * (e.clientY - b.top)) / b.height,
                                    }
                                  : t,
                              ),
                            );
                            select(-1);
                            return;
                          }
                          if (marks.length >= 20) return;
                          mark([...marks, [u, (e.clientY - b.top) / b.height]]);
                        }}
                      />
                    </div>
                  </div>
                )}
                {(!image || busy === "draw") && (
                  <div className="im-empty" role="status">
                    {busy === "draw" ? (
                      <>
                        <LoaderCircle className="spin" />
                        正在生成题图…
                      </>
                    ) : (
                      <>
                        <ImagePlus />
                        {busy === "plan"
                          ? "正在分析题干与标注…"
                          : planned
                            ? "绘图要求已就绪，请核对后生成预览"
                            : planner
                              ? "先生成绘图要求，再核对标注并出图"
                              : "生成后可直接在图上添加编号"}
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="im-caption">
                {image ? (
                  <>
                    <MousePointerClick />
                    {selected >= 0
                      ? "请点击「" + targets[selected]?.text + "」所指的位置"
                      : marks.length === 20
                        ? "已添加 20 个编号"
                        : "点击图中位置添加编号 " + (marks.length + 1)}
                  </>
                ) : (
                  <>
                    <TriangleAlert />
                    请重点核对器官位置、比例、箭头和标注。
                  </>
                )}
              </div>
              <div className="im-adopt">
                <label>
                  <input
                    type="checkbox"
                    disabled={!image || !!busy}
                    checked={verified}
                    onChange={(e) => check(e.target.checked)}
                  />
                  已核对图与题干
                </label>
                <button
                  className="primary"
                  disabled={!image || !!busy || !verified}
                  onClick={adopt}
                >
                  <Check />
                  {d.question.figure ? "替换原图" : "使用此图"}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
