import { ReviewContext, reviewOption } from "./Review";
import { automaticDrawing, figureHint } from "./autoDrawing";
import { DrawingContext, Illustrator, type Drawing } from "./Illustrator";
import { PaperChat } from "./PaperChat";
import { Intake } from "./Intake";
import { MessagesSquare, FileInput } from "lucide-react";
import { useGeneration } from "./Generation";
import { imageBlob } from "./figures";
import { ask, Tooltips } from "./Controls";
import { MathText } from "./MathText";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  Network,
  FileText,
  ChevronDown,
  Settings,
  HardDrive,
  Download,
  X,
  Tags,
  Trash2,
  Plus,
  MonitorPlay,
  ArrowLeft,
} from "lucide-react";
import "@fontsource/long-cang/400.css";
import "@fontsource/kalam/latin-400.css";
import "katex/dist/katex.min.css";
import katex from "katex";
import "./style.css";
import {
  topicsFor,
  cardsFor,
  displayed,
  questionText,
  replaceCard,
  cardHeight,
  physicsSample,
  blank,
  demo,
  capture,
  renderedCapture,
  extent,
  item,
  loadImage,
  ink,
} from "./board";
import type { Workspace, Item, Question } from "./board";
import { Board } from "./Canvas";
import type { Source } from "./Canvas";
import { Assistant, api } from "./Assistant";
import { ModelSettings, type ModelInfo } from "./ModelSettings";
import { QuestionBody, Editor, Research } from "./Cards";
import { Exam, withPaper } from "./Exam";
import { Topics, type TopicSpec } from "./Topics";
import { offlineTopics } from "./offlineTopics";
import { TopicInference } from "./TopicInference";
type Init = ModelInfo & {
  current?: { doc: Workspace; rev: number };
};
function download(url: string, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  a.click();
}
function useStorage(init: Init, doc: Workspace) {
  const [state, status] = useState("已保存到本地");
  const rev = useRef(init.current?.rev || 0),
    sent = useRef(init.current?.doc),
    latest = useRef(doc),
    writing = useRef(false);
  const save = async () => {
    if (writing.current) return;
    writing.current = true;
    try {
      while (sent.current !== latest.current) {
        const snapshot = latest.current;
        const r = await api("state", "PUT", {
          rev: rev.current,
          doc: snapshot,
        });
        sent.current = snapshot;
        rev.current = r.rev;
      }
      status("已保存到本地");
    } catch (e) {
      status("保存失败 · " + (e as Error).message);
    } finally {
      writing.current = false;
    }
  };
  useEffect(() => {
    latest.current = doc;
    if (sent.current === doc) return;
    status("保存中…");
    const t = setTimeout(save, 180);
    return () => clearTimeout(t);
  }, [doc]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (sent.current !== latest.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const flush = () => {
      if (document.hidden) save();
    };
    window.addEventListener("beforeunload", guard);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);
  return { state, save };
}
function App({ init }: { init: Init }) {
  const [modal, dialog] = useState(() => {
    const v = new URLSearchParams(location.search).get("view") || "";
    return ["research", "topics", "exam", "chat", "intake"].includes(v)
      ? v
      : "";
  });
  const [preset, plan] = useState<Partial<TopicSpec>>({});
  const [examFilter, selectExamTopics] =
    useState<Pick<TopicSpec, "subject" | "stage" | "topics">>();
  function openExam(selection?: typeof examFilter) {
    selectExamTopics(selection);
    dialog("exam");
  }
  const [origin, connect] = useState<Item>();
  const [generationError, warn] = useState("");
  const [drawing, draw] = useState<Drawing>();
  const [models, configure] = useState<ModelInfo>(init);
  useEffect(() => {
    if (/^\?view=(research|topics|exam|chat|intake)$/.test(location.search))
      history.replaceState(null, "", location.pathname);
    const refresh = () => {
      api("models")
        .then(configure)
        .catch(() => {});
    };
    if (
      modal === "settings" ||
      modal === "topicSettings" ||
      ["topics", "intake", "chat"].includes(modal)
    )
      refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [modal]);
  const [doc, update] = useState<Workspace>(() => init.current?.doc || demo()),
    { state, save } = useStorage(init, doc);
  const [tool, setTool] = useState("pen"),
    [panel, open] = useState(() => innerWidth > 850),
    [show, teach] = useState(false),
    [quiet, focusBoard] = useState(false);
  const [source, material] = useState<Source>({ image: "", text: "" }),
    [msg, message] = useState(""),
    [input, write] = useState(""),
    [query, search] = useState("");
  const [editing, amend] = useState<Question>();
  const [focus, locate] = useState<{ ids: string[] }>();
  const latest = useRef(doc);
  latest.current = doc;
  const timer = useRef<number>(0),
    hist = useRef<Record<string, { past: Item[][]; future: Item[][] }>>({});
  const index = doc.pages.findIndex((p) => p.id === doc.active),
    page = doc.pages[index],
    stack = (hist.current[page.id] ??= { past: [], future: [] });
  const { bank, paper } = doc;
  const patch = (o: Partial<Workspace>) =>
    update((prev) => ({ ...prev, ...o }));
  function notice(s: string) {
    message(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => message(""), 3800);
  }
  function edit(items: Item[], record = true) {
    if (record) {
      stack.past.push(page.items);
      if (stack.past.length > 70) stack.past.shift();
      stack.future = [];
    }
    update((d) => ({
      ...d,
      pages: d.pages.map((p) => (p.id === page.id ? { ...p, items } : p)),
    }));
  }
  function undo(redo: boolean) {
    const list = (redo ? stack.future : stack.past).pop();
    if (list) {
      (redo ? stack.past : stack.future).push(page.items);
      edit(
        list.map((i) => {
          const q =
            i.q &&
            [...bank, ...doc.history, ...page.items.map((v) => v.q)].find(
              (b) => b?.id === i.q!.id,
            );
          return q ? { ...i, q, h: cardHeight(q), text: questionText(q) } : i;
        }),
        false,
      );
    }
  }
  function go(i: number) {
    locate(undefined);
    material({ text: "", image: "" });
    if (i < 0) {
      const n = blank();
      patch({ pages: [...doc.pages, n], active: n.id });
    } else patch({ active: doc.pages[i].id });
    dialog("");
    setTool("pen");
  }
  const [objectId, editingObject] = useState("");
  const original = page.items.find((i) => i.id === objectId);
  const [rendering, setRendering] = useState(false);
  function editObject(i: Item) {
    editingObject(i.id);
    write(i.text || "");
    dialog(i.type === "image" ? "math" : "text");
  }
  function add(t: string) {
    const lines = t
      .trim()
      .split("\n")
      .flatMap((l) => l.match(/.{1,22}/gu) || [""]);
    if (!t.trim()) return;
    const w = Math.min(730, Math.max(...lines.map((l) => l.length)) * 29 + 10);
    if (original) {
      const ratio = original.size / 28;
      edit(
        page.items.map((i) =>
          i === original
            ? {
                ...i,
                w: w * ratio,
                h: lines.length * 41 * ratio,
                text: lines.join("\n"),
              }
            : i,
        ),
      );
      dialog("");
      return;
    }
    edit([
      ...page.items,
      item("text", 420 - w / 2, 265, w, lines.length * 41, {
        size: 28,
        text: lines.join("\n"),
      }),
    ]);
    dialog("");
    setTool("select");
    notice("已添加，拖动文字可调整位置");
  }
  async function insert(blob: Blob, width?: number, latex?: string) {
    const { url } = await api("images", "POST", blob),
      img = await loadImage(url);
    const w = width || Math.min(520, img.width, (img.width * 400) / img.height),
      h = (w * img.height) / img.width;
    if (latex && original) {
      const current = latest.current.pages.find((p) => p.id === page.id);
      if (!current || !current.items.includes(original))
        throw Error("公式已变更，请重新选择。");
      const width = (original.h * img.width) / img.height;
      edit(
        current.items.map((i) =>
          i === original ? { ...i, src: url, text: latex, w: width } : i,
        ),
      );
      dialog("");
      return;
    }
    update((d) => {
      const before = d.pages.find((p) => p.id === page.id);
      if (!before) return d;
      stack.past.push(before.items);
      stack.future = [];
      return {
        ...d,
        pages: d.pages.map((p) =>
          p.id === page.id
            ? {
                ...p,
                items: [
                  ...p.items,
                  item("image", 420 - w / 2, 315 - h / 2, w, h, {
                    src: url,
                    text: latex,
                  }),
                ],
              }
            : p,
        ),
      };
    });
    dialog("");
    setTool("select");
    notice("已插入，拖动可移动，右下角可缩放");
  }
  async function upload(file: File) {
    try {
      await insert(await imageBlob(file));
    } catch (e) {
      notice((e as Error).message);
    }
  }
  const formula = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (modal === "math" && formula.current)
      katex.render(input, formula.current, {
        throwOnError: false,
        trust: false,
        maxSize: 15,
      });
  }, [input, modal]);
  async function math() {
    if (rendering) return;
    setRendering(true);
    try {
      const el = formula.current!;
      if (
        !input.trim() ||
        !el.querySelector(".katex") ||
        el.querySelector(".katex-error")
      )
        throw Error("请输入有效的公式");
      const { toBlob } = await import("html-to-image");
      await document.fonts.ready;
      const b = await toBlob(el, {
        pixelRatio: 2,
        preferredFontFormat: "woff2",
        filter: (n) =>
          !(n instanceof Element && n.classList.contains("katex-mathml")),
      });
      if (!b) throw Error("无法生成公式");
      if (formula.current === el)
        await insert(b, Math.min(710, el.offsetWidth), input);
    } catch (e) {
      notice((e as Error).message);
    } finally {
      setRendering(false);
    }
  }
  function modalOpen(s: string) {
    editingObject("");
    write(s === "rename" ? doc.name : s === "math" ? "y = ax^2 + bx + c" : "");
    dialog(s);
  }
  function saveQ(q: Question, pictureOnly = false) {
    update((d) => ({
      ...d,
      bank:
        pictureOnly && !d.bank.some((b) => b.id === q.id)
          ? d.bank
          : [q, ...d.bank.filter((b) => b.id !== q.id)],
      history: d.history.map((h) => (h.id === q.id ? q : h)),
      pages: d.pages.map((page) => ({
        ...page,
        items: replaceCard(page.items, q),
      })),
    }));
    notice(pictureOnly ? "配图已保存到题卡" : "已核对并保存到本地题库");
    dialog("");
  }
  async function approve(q: Question) {
    if (!bank.some((b) => b.id === q.id)) {
      saveQ(q);
      return;
    }
    if (
      !(await ask(
        "撤销核对会从题库和当前试卷移除这道题，保留白板题卡和其他试卷副本。继续吗？",
      ))
    )
      return;
    patch({
      bank: bank.filter((b) => b.id !== q.id),
      ...withPaper(
        doc,
        paper.filter((id) => id !== q.id),
        bank,
      ),
    });
  }
  async function togglePaper(q: Question) {
    if (!bank.some((b) => b.id === q.id)) {
      if (!(await ask("请先核对题目、答案和解析。确认无误并加入题库与试卷？")))
        return;
      saveQ(q);
    }
    patch(
      withPaper(
        doc,
        paper.includes(q.id)
          ? paper.filter((id) => id !== q.id)
          : [...paper, q.id],
        bank.some((b) => b.id === q.id) ? bank : [...bank, q],
      ),
    );
  }
  const { batch, start } = useGeneration(
    page,
    (ids, byTopic) => {
      if (byTopic) {
        dialog("");
        open(false);
      }
      if (innerWidth < 1100) open(false);
      setTool("select");
      locate({ ids });
    },
    (qs, parent, slots) => place(qs, parent, true, slots),
    notice,
  );
  function place(
    qs: Question[],
    parent?: string,
    generated = false,
    slots?: Item[],
  ) {
    const current = latest.current,
      target = current.pages.find((b) => b.id === page.id);
    if (!target) return;
    const existing = target.items.filter((i) =>
      qs.some((q) => i.q?.id === q.id),
    );
    const missing = qs.filter((q) => !existing.some((i) => i.q?.id === q.id));
    const nodes = cardsFor(target.items, missing, parent);
    if (slots)
      nodes.forEach((n, i) => {
        n.id = slots[i].id;
        if (i) n.parent = slots[0].id;
      });
    const needed = new Set(
      [...existing.map((i) => i.parent), parent].filter(Boolean),
    );
    for (const n of [...target.items].reverse())
      if (needed.has(n.id)) needed.add(n.parent);
    const items = target.items.map((i) =>
      needed.has(i.id) && i.folded ? { ...i, folded: false } : i,
    );
    if (nodes.length || items.some((i, k) => target.items[k] !== i)) {
      stack.past.push(target.items);
      stack.future = [];
      if (stack.past.length > 70) stack.past.shift();
      update((d) => ({
        ...d,
        pages: d.pages.map((b) =>
          b.id === page.id ? { ...b, items: [...items, ...nodes] } : b,
        ),
      }));
    }
    if (generated)
      update((d) => ({ ...d, history: [...qs, ...d.history].slice(0, 80) }));
    if (current.active !== page.id) {
      notice("新题卡已添加至原板书页");
      return;
    }
    setTool("select");
    locate({ ids: [...existing, ...nodes].map((i) => i.id) });
    if (!generated) {
      open(false);
      dialog("");
    }
    if (generated && innerWidth < 1100) open(false);
  }
  function jump(idx: number, i: Item) {
    const dest = doc.pages[idx],
      needed = new Set([i.id]);
    for (const n of [...dest.items].reverse())
      if (needed.has(n.id) && n.parent) needed.add(n.parent);
    patch({
      active: dest.id,
      pages: doc.pages.map((b) =>
        b.id === dest.id
          ? {
              ...b,
              items: b.items.map((n) =>
                needed.has(n.id) && n.folded ? { ...n, folded: false } : n,
              ),
            }
          : b,
      ),
    });
    open(false);
    dialog("");
    setTool("select");
    locate({ ids: [i.id] });
  }
  function example() {
    const existing = doc.pages.findIndex(
      (p) => p.name === "光的反射 · 课堂示例",
    );
    if (existing >= 0 && doc.pages[existing].items.some((i) => i.q)) {
      const items = doc.pages[existing].items;
      jump(
        existing,
        items.find((i) => i.q)!,
      );
      locate({ ids: items.map((i) => i.id) });
      return;
    }
    const qs = physicsSample(),
      newPage = {
        ...blank(),
        name: "光的反射 · 课堂示例",
        items: [
          item("reflection", 0, 12, 218, 185, {
            text: "光的反射，入射光与镜面成 35° 角，求反射角。",
          }),
          ...cardsFor([], qs),
        ],
      };
    patch({ pages: [...doc.pages, newPage], active: newPage.id });
    dialog("");
    open(false);
    setTool("select");
    locate({ ids: newPage.items.map((i) => i.id) });
  }
  function topicStart(
    tags: string[] = [],
    from?: Item,
    subject?: string,
    stage?: string,
  ) {
    if (batch) {
      const target = doc.pages.findIndex((p) => p.id === batch.page);
      if (target < 0) {
        batch.cancel();
        return;
      }
      if (index !== target) go(target);
      dialog("");
      setTool("select");
      locate({ ids: batch.nodes.map((n) => n.id) });
      return;
    }
    plan({
      topics: tags,
      subject:
        subject ||
        from?.q?.subject ||
        (from?.text && from.type === "topic" && from.text) ||
        undefined,
      stage: stage || from?.q?.stage,
      format: from?.q?.format,
      combine: !!from?.q,
    });
    connect(from);
    warn("");
    dialog("topics");
  }
  function exitTopics() {
    dialog("");
  }
  async function generateTopics(spec: TopicSpec) {
    if (batch) return;
    const ai = models.ai,
      remote = !!models.model && ai.active !== "cpu";
    const stem = origin?.q ? questionText(origin.q) : "";
    const label = spec.combine ? "综合题" : "知识点出题";
    warn("");
    const review = reviewOption(models, spec.count);
    const auto = automaticDrawing(
      models,
      spec.illustrate !== false,
      spec.count,
    );
    if (
      (remote || auto) &&
      !(await ask(
        "将向 " +
          models.provider +
          " 的 " +
          models.model +
          " 发送以下知识点和出题设置" +
          (stem ? "、母题题干及选项" : "") +
          "，可能产生费用。\n" +
          spec.topics.join("、") +
          (auto?.notice || "") +
          "\n确认继续？",
        review.option,
      ))
    )
      return;
    try {
      if (!models.model && (spec.note || stem))
        throw Error(
          "教学目标、补充要求或母题融合需先在设置中启用 AI（可选本机千问）。",
        );
      start({
        ...spec,
        review: review.config,
        auto,
        parent: origin?.id,
        input: models.model
          ? {
              ...spec,
              kind: label,
              byTopic: true,
              text: stem,
              revision: ai.revision,
            }
          : undefined,
        offline: models.model ? undefined : offlineTopics(spec),
        normalize: (q, index) => {
          const requestedTopics = spec.combine
            ? spec.topics
            : [
                q.topics?.find((t) => spec.topics.includes(t)) ||
                  spec.topics[index % spec.topics.length],
              ];
          const actual = (q.topics || [])
            .filter((t) => !requestedTopics.includes(t))
            .slice(0, 2);
          return {
            ...q,

            subject: spec.subject,
            stage: spec.stage,
            format:
              spec.format === "自动题型" ? q.format || "练习题" : spec.format,
            topics: [...requestedTopics, ...actual].slice(0, 5),
            requestedTopics,
            tag:
              label +
              " · " +
              spec.level +
              " · " +
              (models.model ? "AI" : "本地"),
          };
        },
        done: (qs) => {
          if (latest.current.active === page.id && qs.length === spec.count)
            notice(
              "已生成 " +
                qs.length +
                " 道" +
                label.replace("知识点出题", "知识点练习") +
                "，请核对题目与考点",
            );
        },
      });
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function derive(text: string, parent?: string) {
    material({ text, image: "", parent });
    setTool("select");
    open(true);
    dialog("");
  }
  useEffect(() => {
    const limit = matchMedia("(max-width:850px)");
    const adjust = () => open(!limit.matches);
    limit.addEventListener("change", adjust);
    return () => limit.removeEventListener("change", adjust);
  }, []);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (document.querySelector(".im-cover")) return;
      if (/INPUT|TEXTAREA/.test((e.target as HTMLElement)?.tagName)) return;
      const f = e.clipboardData?.files[0];
      if (
        !modal &&
        !document.querySelector(".tidy-dialog") &&
        f?.type.startsWith("image/")
      )
        upload(f);
    };
    const key = (e: KeyboardEvent) => {
      if (document.querySelector(".ui-dialog,.ui-popup,.im-cover,.tidy-dialog"))
        return;
      if (e.key === "Escape" && !e.defaultPrevented) {
        if (modal === "topics") {
          if (!document.querySelector(".tp-cover")) exitTopics();
          return;
        }
        if (["exam", "chat", "intake"].includes(modal)) return;
        if (modal === "topicSettings") {
          dialog("topics");
          return;
        }
        if (!modal) focusBoard(false);
        dialog("");
        teach(false);
        if (innerWidth <= 850) open(false);
      }
    };
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("paste", paste);
      window.removeEventListener("keydown", key);
    };
  });
  const titles: Record<string, string> = {
    rename: "白板设置",
    text: original ? "编辑文字" : "添加文字",
    math: original ? "编辑公式" : "插入公式",
    pages: "白板页面",
    settings: "AI 模型设置",
    storage: "本地存储与备份",
    bank: "我的题库",
    exam: "组卷工作台",
    research: "教研台 · 知识点",
    amend: "编辑题卡",
  };
  const closeSheet = () => dialog(modal === "topicSettings" ? "topics" : "");
  const backup = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(doc)], { type: "application/json" }),
    );
    download(url, doc.name + ".json");
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  return (
    <ReviewContext.Provider value={models}>
      <DrawingContext.Provider value={draw}>
        <div
          inert={!!drawing}
          className={
            "app" + (show ? " presenting" : quiet ? " board-quiet" : "")
          }
        >
          {!show ? (
            <header inert={!!modal}>
              <div className="brand">
                <img src="/logo.svg" />
                知绘白板
              </div>
              <i />
              <button className="title" onClick={() => modalOpen("rename")}>
                <span>{page.name || doc.name}</span>
                <ChevronDown size={16} />
              </button>
              <button
                data-hint={state}
                className={
                  "status " + (state.startsWith("保存失败") ? "bad" : "")
                }
                onClick={() => modalOpen("storage")}
              >
                <HardDrive size={17} />
                <span>{state}</span>
              </button>
              <div className="grow" />
              <button
                className="nav st-launch"
                data-hint="对话组卷"
                aria-label="对话组卷"
                onClick={() => dialog("chat")}
              >
                <MessagesSquare />
                <span>对话组卷</span>
              </button>
              <button
                className="nav st-launch add"
                data-hint="题目录入"
                aria-label="题目录入"
                onClick={() => dialog("intake")}
              >
                <FileInput />
                <span>录入</span>
              </button>
              <button
                className="nav topics-entry"
                data-hint={batch ? "定位白板出题任务" : "按知识点出题"}
                aria-label="知识点"
                onClick={() => topicStart()}
              >
                <Tags />
                <span>
                  {batch
                    ? batch.error
                      ? batch.drawing
                        ? "配图未完成"
                        : "生成中断"
                      : batch.drawing
                        ? (batch.drawing.step === "AI 复核"
                            ? "复核 "
                            : "配图 ") +
                          batch.drawing.current +
                          "/" +
                          batch.drawing.total
                        : "生成 " +
                          batch.completed +
                          "/" +
                          (batch.nodes.length - 1)
                    : "知识点"}
                </span>
              </button>
              <button
                className="nav research-btn"
                data-hint="教研台"
                onClick={() => dialog("research")}
              >
                <Network />
                <span>教研台</span>
              </button>
              <button
                className="nav"
                data-hint="我的题库"
                onClick={() => dialog("bank")}
              >
                <BookOpen />
                <span>题库</span>
              </button>
              <button
                className="nav"
                data-hint="组卷工作台"
                onClick={() => openExam()}
              >
                <FileText />
                <span>组卷</span>
                {paper.length > 0 && (
                  <small className="paper-count">{paper.length}</small>
                )}
              </button>
              <i />
              <button
                aria-label="设置"
                data-hint="设置"
                onClick={() => dialog("settings")}
              >
                <Settings />
              </button>
              <button
                className="primary present"
                onClick={() => {
                  teach(true);
                  setTool("pen");
                }}
              >
                <MonitorPlay />
                <span>开始授课</span>
              </button>
            </header>
          ) : (
            <button className="exit" onClick={() => teach(false)}>
              <ArrowLeft />
              退出授课
            </button>
          )}
          <section
            inert={!!modal}
            className={
              "desktop " + (panel && !show && !quiet ? "withPanel" : "")
            }
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
            }}
          >
            <Board
              editObject={editObject}
              models={models}
              replaceMaterial={material}
              {...{
                index,
                tool,
                setTool,
                show,
                edit,
                undo,
                notice,
                upload,
                panel: panel && !quiet,
                quiet,
                toggleQuiet: () => focusBoard((v) => !v),
              }}
              bank={bank}
              paper={paper}
              batch={batch?.page === page.id ? batch : undefined}
              focus={focus}
              approve={approve}
              applyPicture={(q) => saveQ(q, true)}
              amend={(q) => {
                amend(q);
                dialog("amend");
              }}
              topicStart={topicStart}
              togglePaper={togglePaper}
              derive={(i, t) => derive(t, i.id)}
              pages={doc.pages}
              grid={doc.grid}
              canUndo={!!stack.past.length}
              canRedo={!!stack.future.length}
              dialog={modalOpen}
              page={go}
              open={() => open(true)}
              onSelect={(s) => {
                focusBoard(false);
                material(s);
                open(true);
                teach(false);
              }}
            />
            <div className="panel" hidden={show || !panel || quiet}>
              <Assistant
                {...{ source, bank, notice }}
                byTopic={() => topicStart()}
                add={(q) => place([q])}
                setSource={material}
                history={doc.history}
                crop={() => {
                  setTool("crop");
                  if (innerWidth <= 850) open(false);
                }}
                close={() => open(false)}
                models={models}
                settings={() => dialog("settings")}
                start={start}
                busy={!!batch}
                save={saveQ}
              />
            </div>
          </section>
          {(modal === "topics" || modal === "topicSettings") && (
            <Topics
              exam={openExam}
              settings={() => {
                warn("");
                dialog("topicSettings");
              }}
              covered={modal === "topicSettings"}
              doc={doc}
              patch={patch}
              initial={preset}
              source={origin?.q ? questionText(origin.q) : undefined}
              generate={generateTopics}
              close={exitTopics}
              imageHint={figureHint(models)}
              model={models.model || "本地模板"}
              busy={!!batch}
              error={generationError}
            />
          )}
          {modal === "chat" && (
            <PaperChat
              doc={doc}
              models={models}
              patch={patch}
              close={() => dialog("")}
              open={() => openExam()}
            />
          )}
          {modal === "intake" && (
            <Intake
              models={models}
              bank={bank}
              close={() => dialog("")}
              save={(qs, board) => {
                update((d) => ({ ...d, bank: [...qs, ...d.bank] }));
                if (board) place(qs);
                else {
                  search("");
                  dialog("bank");
                }
                notice("已录入 " + qs.length + " 道题");
              }}
            />
          )}
          {modal === "exam" && (
            <Exam
              status={state}
              chat={() => dialog("chat")}
              initial={examFilter}
              byTopic={topicStart}
              doc={doc}
              patch={patch}
              close={() => dialog("")}
              bank={() => dialog("bank")}
            />
          )}
          {modal && !["topics", "exam", "intake", "chat"].includes(modal) && (
            <div
              className="modal"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeSheet();
              }}
            >
              <div
                role="dialog"
                className={
                  "sheet " + (modal === "topicSettings" ? "settings" : modal)
                }
              >
                <div className="between">
                  <h2>
                    {titles[modal === "topicSettings" ? "settings" : modal]}
                  </h2>
                  <button
                    aria-label="关闭"
                    data-hint="关闭"
                    onClick={closeSheet}
                  >
                    <X />
                  </button>
                </div>
                {modal === "amend" && editing && (
                  <Editor q={editing} save={saveQ} />
                )}
                {modal === "research" && (
                  <Research
                    doc={doc}
                    jump={jump}
                    example={example}
                    use={(tag, subject, stage) =>
                      topicStart([tag], undefined, subject, stage)
                    }
                    inference={
                      <TopicInference doc={doc} models={models} patch={patch} />
                    }
                  />
                )}
                {modal === "rename" && (
                  <>
                    <label>白板名称</label>
                    <input
                      value={input}
                      onChange={(e) => write(e.target.value)}
                      maxLength={45}
                    />
                    <div className="row">
                      <button
                        className="soft"
                        onClick={async () => {
                          try {
                            download(
                              await renderedCapture(
                                displayed(page.items),
                                page.items.length
                                  ? extent(displayed(page.items))
                                  : { x: 0, y: 0, w: 840, h: 630 },
                              ),
                              doc.name + ".png",
                            );
                          } catch {
                            notice("无法生成题卡图片，请重试");
                          }
                        }}
                      >
                        <Download />
                        导出本页 PNG
                      </button>
                      <button
                        disabled={!input.trim()}
                        className="primary"
                        onClick={() => {
                          patch({ name: input.trim() });
                          dialog("");
                        }}
                      >
                        保存名称
                      </button>
                    </div>
                    <label>画布背景</label>
                    <div className="row">
                      {["点阵", "方格", "纯白"].map((v, i) => (
                        <button
                          key={v}
                          className={
                            doc.grid === ["dots", "lines", "white"][i]
                              ? "soft"
                              : ""
                          }
                          onClick={() =>
                            patch({ grid: ["dots", "lines", "white"][i] })
                          }
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                    <button
                      className="danger"
                      onClick={async () => {
                        if (await ask("清空当前页？可使用撤销恢复。")) {
                          edit([]);
                          dialog("");
                        }
                      }}
                    >
                      <Trash2 />
                      清空本页
                    </button>
                  </>
                )}
                {modal === "pages" && (
                  <>
                    <div className="pagegrid">
                      {doc.pages.map((p, i) => (
                        <button
                          key={p.id}
                          className={index === i ? "active" : ""}
                          onClick={() => go(i)}
                        >
                          <img
                            src={capture(
                              displayed(p.items),
                              p.items.length
                                ? extent(displayed(p.items))
                                : { x: 0, y: 0, w: 840, h: 630 },
                            )}
                          />
                          {p.name || "第 " + (i + 1) + " 页"}
                        </button>
                      ))}
                    </div>
                    <button className="primary" onClick={() => go(-1)}>
                      <Plus />
                      新增空白页
                    </button>
                  </>
                )}
                {["text", "math"].includes(modal) && (
                  <>
                    <textarea
                      autoFocus
                      disabled={rendering}
                      maxLength={600}
                      placeholder={
                        modal === "math" ? "输入 LaTeX 公式" : "输入板书内容"
                      }
                      value={input}
                      onChange={(e) => write(e.target.value)}
                    />
                    {modal === "math" && (
                      <div className="formula-preview">
                        <div
                          ref={formula}
                          style={{
                            width: "max-content",
                            padding: 8,
                            fontSize: 28,
                            color: original?.color || ink,
                          }}
                        />
                      </div>
                    )}
                    <button
                      className="primary"
                      disabled={rendering || !input.trim()}
                      onClick={() => (modal === "math" ? math() : add(input))}
                    >
                      {rendering
                        ? "正在排版…"
                        : original
                          ? "保存修改"
                          : "插入白板"}
                    </button>
                  </>
                )}
                {(modal === "settings" || modal === "topicSettings") && (
                  <ModelSettings
                    info={models}
                    update={configure}
                    done={(s) => {
                      notice(s);
                      closeSheet();
                    }}
                    storage={() => dialog("storage")}
                  />
                )}
                {modal === "storage" && (
                  <>
                    <h3>本机文件</h3>
                    <p>{state}</p>
                    <p>
                      板书、题库和组卷保存在 data/workspace.json，图片保存在
                      data/images。完整备份请复制整个 data 文件夹。
                    </p>
                    <div className="row">
                      <button className="soft" onClick={backup}>
                        <Download />
                        导出数据（不含图片）
                      </button>
                      <button onClick={save}>立即保存</button>
                    </div>
                    <button className="soft" onClick={() => dialog("settings")}>
                      AI 模型设置
                    </button>
                    <p>
                      模型配置由 Windows
                      当前账户加密，导出的白板数据不包含密钥。
                    </p>
                  </>
                )}
                {modal === "bank" && (
                  <>
                    <div className="st-row bank-tools">
                      <button className="soft" onClick={() => dialog("intake")}>
                        <FileInput />
                        题目录入
                      </button>
                      <button onClick={() => dialog("chat")}>
                        <MessagesSquare />
                        对话组卷
                      </button>
                    </div>
                    <input
                      placeholder="搜索题干或知识点"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    {!bank.length && (
                      <p>题库还是空的。先在出题助手中审核题目并入库。</p>
                    )}
                    {bank
                      .filter((q) =>
                        [q.stem, ...topicsFor(q)].join(" ").includes(query),
                      )
                      .map((q) => (
                        <article key={q.id}>
                          <small>{q.tag}</small>
                          <div className="row">
                            {topicsFor(q).map((t) => (
                              <button
                                key={t}
                                className="link"
                                onClick={() =>
                                  topicStart([t], undefined, q.subject, q.stage)
                                }
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                          <QuestionBody q={q} />
                          <details>
                            <summary>答案与解析</summary>
                            <MathText text={q.answer} />
                            <br />
                            <MathText text={q.solution} />
                          </details>
                          <div className="row">
                            <button onClick={() => place([q])}>
                              添加到白板
                            </button>
                            <button
                              onClick={() => {
                                amend(q);
                                dialog("amend");
                              }}
                            >
                              编辑
                            </button>
                            <button
                              className="soft"
                              onClick={() => togglePaper(q)}
                            >
                              {paper.includes(q.id) ? "从试卷移除" : "加入试卷"}
                            </button>
                            <button
                              data-hint="删除题目"
                              onClick={async () => {
                                if (
                                  await ask(
                                    "从题库和当前试卷中删除此题？其他试卷保留副本。",
                                  )
                                )
                                  patch({
                                    bank: bank.filter((b) => b.id !== q.id),
                                    ...withPaper(
                                      doc,
                                      paper.filter((id) => id !== q.id),
                                      bank,
                                    ),
                                  });
                              }}
                            >
                              <Trash2 />
                            </button>
                          </div>
                        </article>
                      ))}
                    <button className="primary" onClick={() => openExam()}>
                      查看试卷（{paper.length}）
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
          {msg && (
            <div role="status" className="toast">
              {msg}
            </div>
          )}
          <Tooltips />
        </div>
        {drawing && (
          <Illustrator
            drawing={drawing}
            info={models}
            update={configure}
            close={() => draw(undefined)}
          />
        )}
      </DrawingContext.Provider>
    </ReviewContext.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
api("state")
  .then((init) => root.render(<App init={init} />))
  .catch(() => root.render(<p>无法读取本机工作台，请启动服务后刷新。</p>));
