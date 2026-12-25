import { reviewOption } from "./Review";
import { auditBatch } from "./audit";
import {
  automaticDrawing,
  figureHint,
  drawNeeded,
  needsDrawing,
} from "./autoDrawing";
import { FigureSwitch } from "./QuestionBody";
import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Plus,
  Trash2,
  MessagesSquare,
  FileText,
  Sparkles,
  Settings2,
  LoaderCircle,
  SlidersHorizontal,
  PenLine,
  BookOpen,
} from "lucide-react";
import { ask, Select } from "./Controls";
import { appendDraft, draftPaper } from "./Exam";
import { PaperView } from "./PaperView";
import type { ModelInfo } from "./ModelSettings";
import {
  total,
  quantity,
  validatePlan,
  templateQuestions,
  types,
  generatePart,
  remotePlan,
  localPlan,
  type Plan,
  type Conversation,
} from "./planner";
import type { Workspace, Question } from "./board";
import "./studio.css";

const samples = [
  "人教版高二数学期末考试，满分150分，120分钟",
  "初二地理读图练习，等高线与气候",
  "七年级生物，细胞和食物网读图练习",
];
const summary = (p: Plan) =>
  p.title +
  "\n" +
  quantity(p) +
  " 道题，" +
  total(p) +
  " 分，" +
  p.minutes +
  " 分钟。" +
  p.sections.map((s) => s.format + " " + s.count + " 道").join("、") +
  "。";
const metrics = () => {};
export function PaperChat({
  doc,
  models,
  patch,
  close,
  open,
}: {
  doc: Workspace;
  models: ModelInfo;
  patch: (o: Partial<Workspace>) => void;
  close: () => void;
  open: () => void;
}) {
  const conv = doc.conversation || { log: [] };
  const { log, plan, paperId } = conv;
  const paper = doc.exam?.papers.find((p) => p.id === paperId);
  const canAI = !!models.model && models.ai.active !== "cpu";
  const [engine, select] = useState(canAI ? "ai" : "local"),
    [input, write] = useState(""),
    [busy, work] = useState(""),
    [err, warn] = useState(""),
    [version, teacher] = useState(false),
    [view, tab] = useState(paper ? "预览" : "方案");
  const [illustrate, setIllustrate] = useState(true);
  const [received, progress] = useState<Question[]>([]),
    ctrl = useRef<AbortController | null>(null),
    scroll = useRef<HTMLDivElement>(null);
  const [mobile, flip] = useState(false);
  const ai = engine === "ai" && canAI;
  const [example] = useState(() => localPlan(samples[0]));
  const p = plan || example;
  const chat = (data: Partial<Conversation>) =>
    patch({ conversation: { ...conv, ...data } });
  const edit = (changes: Partial<Plan>) => {
    chat({ plan: { ...p, ...changes } });
    warn("");
    progress([]);
  };
  const modify = (i: number, a: Partial<Plan["sections"][number]>) =>
    edit({
      sections: p.sections.map((s, j) => (i === j ? { ...s, ...a } : s)),
    });
  const cancel = () => ctrl.current?.abort();
  async function leave() {
    if (
      (busy || received.length > 0) &&
      !(await ask(
        "返回将清除本次未完成的组卷草稿，已发送给模型的请求仍可能计费。继续吗？",
      ))
    )
      return;
    cancel();
    close();
  }
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".ui-dialog,.ui-popup"))
        void leave();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  useEffect(() => cancel, []);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [log.length, busy, err]);
  async function send(message: string) {
    if (!message.trim() || busy) return;
    if (
      ai &&
      !(await ask(
        "将本条组卷要求和当前命题方案发送给 " +
          models.provider +
          " 的 " +
          models.model +
          "，用于拟定试卷结构。将请求 1 次，可能产生费用。继续吗？",
      ))
    )
      return;
    const a = new AbortController();
    ctrl.current = a;
    warn("");
    work("正在拟定试卷方案");
    try {
      const next = ai
        ? await remotePlan(message, plan, models, a.signal)
        : localPlan(message, plan);
      if (a.signal.aborted) return;
      chat({
        plan: next,
        log: [
          ...log,
          { role: "teacher" as const, text: message },
          {
            role: "assistant" as const,
            text:
              summary(next) + "\n可继续修改要求，或确认方案后生成整套试卷。",
          },
        ].slice(-40),
      });
      tab("方案");
      flip(true);
      progress([]);
      write("");
    } catch (e) {
      if (!a.signal.aborted) warn((e as Error).message);
    } finally {
      work("");
      ctrl.current = null;
    }
  }
  async function generate() {
    if (busy) return;
    warn("");
    try {
      validatePlan(p);
    } catch (e) {
      return warn((e as Error).message);
    }
    let list: Question[] = ai ? [...received] : [];
    const tasks = p.sections.flatMap((s) =>
      Array.from({ length: s.count }, () => s),
    );
    const review = reviewOption(models, tasks.length);
    const auto = automaticDrawing(
      models,
      ai && illustrate,
      tasks.length - list.length + list.filter(needsDrawing).length,
    );
    let calls = 0;
    for (let j = list.length; j < tasks.length;) {
      let k = j;
      while (k < tasks.length && k - j < 4 && tasks[k] === tasks[j]) k++;
      j = k;
      calls++;
    }
    if (
      ai &&
      !(await ask(
        "将试卷方案、命题范围与本次已生成的题干发送给 " +
          models.provider +
          " 的 " +
          models.model +
          "。分题型生成，计划请求 " +
          calls +
          " 次，可能产生费用。" +
          (auto?.notice || "") +
          "\n继续吗？",
        review.option,
      ))
    )
      return;
    const a = new AbortController();
    ctrl.current = a;
    work("准备试题");
    tab("方案");
    try {
      if (!ai) list = templateQuestions(p);
      else
        while (list.length < tasks.length) {
          const s = tasks[list.length],
            n = Math.min(
              4,
              tasks.slice(list.length).filter((v) => v === s).length,
            );
          work(
            "正在生成" + s.format + " · " + list.length + " / " + tasks.length,
          );
          const result = await generatePart(
            p,
            s,
            n,
            list,
            models,
            a.signal,
            illustrate,
            !!auto,
          );
          a.signal.throwIfAborted();
          const key = (q: Question) => q.stem.replace(/[\s，。、？]/g, "");
          const next = result.filter(
            (q) => !list.some((t) => key(t) === key(q)),
          );
          list = [...list, ...next];
          progress(list);
          if (next.length < n)
            throw Error(
              "模型返回的独立题目不足。本次已保留 " +
                list.length +
                " 道，可继续补齐。",
            );
        }
      a.signal.throwIfAborted();
      if (auto) {
        list = [...list];
        try {
          await drawNeeded(list, auto, a.signal, ({ current, total, step }) =>
            work(step + " · " + current + " / " + total),
          );
          a.signal.throwIfAborted();
        } finally {
          progress([...list]);
        }
        const missing = list.filter(needsDrawing);
        if (
          missing.length &&
          !(await ask(
            missing.length +
              " 道题配图未完成。" +
              (missing[0].imageIssue || "") +
              "要保留题目并创建待核对的试卷吗？取消可留在此页重试配图。",
          ))
        )
          return;
        a.signal.throwIfAborted();
      }
      if (ai && review.config.enabled) {
        list = [...list];
        await auditBatch(list, review.config, a.signal, (i) =>
          work("AI 复核 · " + (i + 1) + " / " + list.length),
        );
        a.signal.throwIfAborted();
      }
      const created = draftPaper(p, list);
      patch({
        ...appendDraft(doc, created),
        conversation: {
          plan: p,
          paperId: created.id,
          log: [
            ...log,
            {
              role: "assistant" as const,
              text:
                "已创建《" +
                p.title +
                "》，共 " +
                list.length +
                " 道题，" +
                total(p) +
                " 分。请在组卷工作台逐题核对。",
            },
          ].slice(-40),
        },
      });
      progress([]);
      tab("预览");
      flip(true);
      teacher(false);
    } catch (e) {
      warn(
        a.signal.aborted
          ? "生成已停止。已完成的题目可在本页继续补齐。"
          : (e as Error).message,
      );
    } finally {
      ctrl.current = null;
      work("");
    }
  }
  async function reset() {
    if (
      (log.length || plan) &&
      !(await ask("开始新的组卷对话？已生成的试卷会留在组卷工作台。"))
    )
      return;
    patch({ conversation: undefined });
    warn("");
    write("");
    progress([]);
    tab("方案");
    flip(false);
  }
  function exam() {
    if (!paper) return;
    patch({
      paper: paper.entries.map((e) => e.q.id),
      exam: { current: paper.id, papers: doc.exam!.papers },
    });
    open();
  }
  const preview = view === "预览" && paper;
  return (
    <div className="studio pc" role="dialog" aria-label="对话组卷页面">
      <div className="st-top">
        <button onClick={leave}>
          <ArrowLeft />
          返回
        </button>
        <strong>
          <MessagesSquare />
          对话组卷
        </strong>
        <button disabled={!!busy} className="st-border" onClick={reset}>
          <Plus />
          新对话
        </button>
        <span className="st-grow" />
        <span className="st-muted">方案与对话保存在本机</span>
        {paper && (
          <button disabled={!!busy} className="primary" onClick={exam}>
            <FileText />
            进入组卷
          </button>
        )}
      </div>
      <div className="pc-mobile st-tabs">
        <button aria-pressed={!mobile} onClick={() => flip(false)}>
          对话
        </button>
        <button aria-pressed={mobile} onClick={() => flip(true)}>
          命题方案与试卷
        </button>
      </div>
      {err && (
        <div className="st-alert" role="alert">
          {err}
          <button onClick={() => warn("")}>关闭</button>
        </div>
      )}
      <div className={"pc-grid " + (mobile ? "pc-right" : "pc-left")}>
        <div className="pc-dialogue">
          <div className="pc-thread" ref={scroll}>
            {!log.length && (
              <div className="pc-welcome">
                <div className="pc-star">
                  <Sparkles />
                </div>
                <h1>这次想出一份什么试卷？</h1>
                <p>
                  说出年级、学科和考试范围。确定题型和分值后，就能生成带答案与解析的整卷。
                </p>
                <div className="pc-examples">
                  {samples.map((s, i) => (
                    <button key={s} disabled={!!busy} onClick={() => send(s)}>
                      {[<BookOpen />, <SlidersHorizontal />, <PenLine />][i]}
                      <span>{s}</span>
                      <ArrowUp />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {log.map((m, i) => (
              <div className={"pc-message " + m.role} key={i}>
                {m.role === "assistant" && (
                  <b>
                    <Sparkles />
                    命题助手
                  </b>
                )}
                <div>{m.text}</div>
              </div>
            ))}
            {busy && (
              <div className="st-row">
                <LoaderCircle className="spin" />
                {busy}
                <button onClick={cancel}>停止</button>
              </div>
            )}
          </div>
          <div className="pc-compose">
            <textarea
              value={input}
              aria-label="组卷要求"
              maxLength={1500}
              placeholder={
                plan
                  ? "继续调整，例如改为 90 分钟，满分 100 分"
                  : "例如，人教版高二数学期末考试，侧重数列和导数"
              }
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void send(input);
                }
              }}
            />
            <div className="st-row">
              <Select
                aria-label="组卷模式"
                value={ai ? "ai" : "local"}
                disabled={!!busy}
                onChange={(e) => {
                  select(e.target.value);
                  progress([]);
                }}
              >
                <option value="local">本地模板</option>
                {canAI && <option value="ai">{"AI · " + models.model}</option>}
              </Select>
              <div className="st-grow" />
              <button
                aria-label="发送组卷要求"
                disabled={!input.trim() || !!busy}
                className="primary"
                onClick={() => send(input)}
              >
                <ArrowUp />
              </button>
            </div>
          </div>
          <small className="pc-hint">
            {ai
              ? "模型只在确认后收到本次要求和方案"
              : "本地支持高中数学、地理与生物读图。更多题型请在设置中启用兼容模型。"}
          </small>
        </div>
        <div className="pc-detail">
          <div className="pc-bar st-row">
            <button
              className={!preview ? "soft" : ""}
              onClick={() => tab("方案")}
            >
              <Settings2 />
              命题方案
            </button>
            <button
              className={preview ? "soft" : ""}
              disabled={!paper || !!busy}
              onClick={() => tab("预览")}
            >
              <FileText />
              最近试卷
            </button>
            <div className="st-grow" />
            {preview ? (
              <button className="st-border" onClick={() => teacher(!version)}>
                {version ? "学生版" : "查看答案"}
              </button>
            ) : (
              <small>{plan ? "可直接修改" : "示例方案"}</small>
            )}
          </div>
          {preview ? (
            <PaperView
              paper={preview}
              teacher={version}
              sheet={false}
              metrics={metrics}
              zoom={0}
              selected=""
              title={exam}
              edit={exam}
              pick={() => {}}
            />
          ) : (
            <>
              <div className="pc-plan" inert={!!busy}>
                <div className="pc-form">
                  <input
                    className="pc-title"
                    aria-label="试卷名称"
                    value={p.title}
                    onChange={(e) => edit({ title: e.target.value })}
                  />
                  <div className="pc-stats">
                    {[
                      ["题量", quantity(p), "题"],
                      ["满分", total(p), "分"],
                      ["时长", p.minutes, "分钟"],
                    ].map(([t, n, u]) => (
                      <span key={t}>
                        {t}
                        <b>{n}</b>
                        {u}
                      </span>
                    ))}
                  </div>
                  <div className="st-fields">
                    {(
                      [
                        "grade",
                        "subject",
                        "edition",
                        "level",
                        "minutes",
                      ] as const
                    ).map((k, i) => (
                      <label key={k}>
                        {["年级", "学科", "教材", "难度", "时长（分钟）"][i]}
                        <input
                          aria-label={"方案" + k}
                          value={p[k] || ""}
                          type={k === "minutes" ? "number" : "text"}
                          onChange={(e) =>
                            edit({
                              [k]:
                                k === "minutes"
                                  ? +e.target.value
                                  : e.target.value,
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    命题范围
                    <textarea
                      rows={2}
                      value={p.scope}
                      onChange={(e) => edit({ scope: e.target.value })}
                    />
                  </label>
                  <div className="st-row">
                    <b>题型与分值</b>
                    <span className="st-grow" />
                    <button
                      disabled={p.sections.length >= types.length}
                      onClick={() =>
                        edit({
                          sections: [
                            ...p.sections,
                            {
                              format:
                                types.find(
                                  (f) =>
                                    !p.sections.some((s) => s.format === f),
                                ) || "",
                              count: 1,
                              points: 5,
                            },
                          ],
                        })
                      }
                    >
                      <Plus />
                      增加题型
                    </button>
                  </div>
                  <div className="pc-section labels">
                    <span>题型</span>
                    <span>题数</span>
                    <span>每题分值</span>
                    <span>小计</span>
                  </div>
                  {p.sections.map((s, i) => (
                    <div className="pc-section" key={i}>
                      <Select
                        aria-label={"第" + (i + 1) + "节题型"}
                        value={s.format}
                        onChange={(e) => modify(i, { format: e.target.value })}
                      >
                        {types.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </Select>
                      <input
                        type="number"
                        aria-label={s.format + "题数"}
                        value={s.count || ""}
                        onChange={(e) => modify(i, { count: +e.target.value })}
                      />
                      <input
                        type="number"
                        aria-label={s.format + "每题分值"}
                        value={s.points || ""}
                        onChange={(e) => modify(i, { points: +e.target.value })}
                      />
                      <b>{s.count * s.points} 分</b>
                      <button
                        aria-label={"移除" + s.format}
                        onClick={() =>
                          edit({
                            sections: p.sections.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                  {ai && (
                    <FigureSwitch
                      hint={figureHint(models)}
                      value={illustrate}
                      set={setIllustrate}
                    />
                  )}
                  <small>
                    {ai
                      ? "生成内容为原创草稿。请根据实际教材及教学进度核对。"
                      : "模板按支持的考点生成，教材和难度用于方案标记。精确控制教材章节和难度请使用 AI。"}
                  </small>
                </div>
              </div>
              <div className="pc-bottom st-row">
                {busy ? (
                  <>
                    <LoaderCircle className="spin" />
                    {busy}
                    <button onClick={cancel}>停止</button>
                  </>
                ) : (
                  <>
                    <small>
                      {received.length
                        ? "本页已保留 " + received.length + " 题"
                        : "生成新卷，已有试卷不变"}
                    </small>
                    <button className="primary" onClick={generate}>
                      <Sparkles />
                      {received.length
                        ? received.length === quantity(p)
                          ? illustrate
                            ? "继续配图"
                            : "创建试卷"
                          : "继续生成余题"
                        : "生成整套试卷"}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
