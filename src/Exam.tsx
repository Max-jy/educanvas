import { Review } from "./Review";
import {
  FileDown,
  NotebookPen,
  GraduationCap,
  BookMarked,
  SeparatorHorizontal,
  LoaderCircle,
  MessagesSquare,
} from "lucide-react";
import { FigureEditor } from "./QuestionBody";
import { ask, Select } from "./Controls";
import { MathText } from "./MathText";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Trash2,
  Plus,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Settings2,
  Printer,
  Search,
  FilePlus2,
  RefreshCw,
  X,
  Pencil,
  BookOpen,
  Layers,
  ClipboardList,
  ZoomIn,
  ZoomOut,
  FileText,
} from "lucide-react";
import { topicsFor, questionText, uid, checks } from "./board";
import type { Workspace, Question } from "./board";
import { PaperView, formats } from "./PaperView";
import "./Exam.css";

export type Entry = {
  origin: Question;
  q: Question;
  points: number | null;
  space: number;
  breakBefore?: boolean;
};
export type Paper = {
  id: string;
  title: string;
  subtitle: string;
  time: string;
  fields: string;
  notes: string;
  layout: number;
  seal: boolean;
  sealWidth?: number;
  answerStyle?: "blank" | "solid" | "dotted";
  lineHeight?: number;
  compact?: boolean;
  scoring?: boolean;
  size: number;
  group: boolean;
  entries: Entry[];
};
export type ExamSettings = { current: string; papers: Paper[] };
type Props = {
  initial?: { topics: string[]; stage: string; subject: string };
  byTopic: (
    tags?: string[],
    from?: undefined,
    subject?: string,
    stage?: string,
  ) => void;
  status: string;
  doc: Workspace;
  patch: (o: Partial<Workspace>) => void;
  close: () => void;
  bank: () => void;
  chat: () => void;
};
export const typeOf = (q: Question) =>
  q.format || (q.choices?.length ? "单选题" : "解答题");
const order = [
  "单选题",
  "多选题",
  "填空题",
  "判断题",
  "计算题",
  "简答题",
  "解答题",
  "练习题",
];
const titleOf = (p: Paper) => p.title.trim() || "未命名试卷";
const blank = (title: string): Paper => ({
  id: uid(),
  title,
  subtitle: "",
  time: "45",
  fields: "班级 __________    姓名 __________    学号 __________",
  notes: "",
  layout: 0,
  seal: false,
  size: 15,
  group: true,
  entries: [],
});
const presets = [
  {
    title: "随堂练习",
    hint: "A4 单栏 · 紧凑",
    Icon: NotebookPen,
    values: {
      layout: 0,
      seal: false,
      scoring: false,
      compact: true,
      size: 14,
      lineHeight: 7,
      answerStyle: "blank",
    },
  },
  {
    title: "阶段检测",
    hint: "A4 单栏 · 评分栏",
    Icon: BookMarked,
    values: {
      layout: 0,
      seal: false,
      scoring: true,
      compact: false,
      size: 15,
      lineHeight: 8,
      answerStyle: "dotted",
    },
  },
  {
    title: "正式考试",
    hint: "A3 双栏 · 密封线",
    Icon: GraduationCap,
    values: {
      layout: 2,
      seal: true,
      sealWidth: 22,
      scoring: true,
      compact: false,
      size: 16,
      lineHeight: 9,
      answerStyle: "solid",
    },
  },
] as const;
function entry(q: Question): Entry {
  const short = !!q.choices || /选择|单选|判断|填空/.test(typeOf(q));
  return { q, origin: q, points: short ? 3 : 10, space: short ? 0 : 4 };
}
function grouped(p: Paper) {
  if (!p.group) return p;
  const rank = (e: Entry) => {
    const n = order.indexOf(typeOf(e.q));
    return n < 0 ? order.length : n;
  };
  return {
    ...p,
    entries: [...p.entries].sort(
      (a, b) => rank(a) - rank(b) || typeOf(a.q).localeCompare(typeOf(b.q)),
    ),
  };
}
function settings(
  doc: Workspace,
  ids = doc.paper,
  bank = doc.bank,
): ExamSettings {
  const init =
    doc.exam?.papers?.find((p) => p.id === doc.exam?.current) ||
    blank(doc.name + " · 练习卷");
  const old = new Map(init.entries.map((e) => [e.q.id, e])),
    src = new Map(bank.map((q) => [q.id, q]));
  const entries = [...new Set(ids)].flatMap((id) => {
    const e = old.get(id),
      q = src.get(id);
    return e ? [e] : q ? [entry(q)] : [];
  });
  const active = grouped({ ...init, entries });
  return {
    current: init.id,
    papers: doc.exam?.papers.some((p) => p.id === init.id)
      ? doc.exam.papers.map((p) => (p.id === init.id ? active : p))
      : [active],
  };
}
function changed(s: ExamSettings) {
  const p = s.papers.find((p) => p.id === s.current)!;
  return { paper: p.entries.map((e) => e.q.id), exam: s };
}
export function draftPaper(
  plan: import("./planner").Plan,
  questions: Question[],
) {
  const p = blank(plan.title);
  const points = plan.sections.flatMap((s) => Array(s.count).fill(s.points));
  return {
    ...p,
    subtitle: [plan.grade, plan.subject, plan.edition].join(" · "),
    time: String(plan.minutes),
    entries: questions.map((q, i) => ({ ...entry(q), points: points[i] })),
  };
}
export function appendDraft(doc: Workspace, paper: Paper) {
  const old = settings(doc);
  return changed({ papers: [...old.papers, paper], current: paper.id });
}
export function withPaper(
  doc: Workspace,
  ids: string[],
  bank: Question[],
): Partial<Workspace> {
  return changed(settings(doc, ids, bank));
}
const normalize = (s: string) =>
  s.replace(/[\s，。！？、,?!]/g, "").toLowerCase();
const equal = (a: Question, b: Question) =>
  JSON.stringify(a) === JSON.stringify(b);
const summary = (q: Question) => q.stem.replace(/\s+/g, " ").slice(0, 125);
export const sum = (rows: Entry[]) =>
  rows.reduce((a, e) => a + Math.round(10 * (e.points || 0)), 0) / 10;
function Numeric({
  value,
  onChange,
  max = 100,
  step = 0.1,
  label,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  max?: number;
  step?: number;
  label: string;
}) {
  const [draft, set] = useState<string | null>(null);
  return (
    <input
      className="ex-number"
      inputMode="decimal"
      placeholder="—"
      aria-label={label}
      data-hint={label}
      value={draft ?? value ?? ""}
      onChange={(e) => {
        const raw = e.target.value.normalize("NFKC").trim();
        if (
          !/^\d{0,3}(\.\d?)?$/.test(raw) ||
          +raw > max ||
          (step === 1 && raw.includes("."))
        )
          return;
        set(raw);
        if (raw !== ".") onChange(raw ? Number(raw) : null);
      }}
      onBlur={() => set(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

export function Exam({
  status: saveState,
  doc,
  patch,
  close,
  bank,
  chat,
  initial,
  byTopic,
}: Props) {
  const config = useMemo(() => settings(doc), [doc.exam, doc.paper, doc.bank]);
  const paper = config.papers.find((p) => p.id === config.current)!;
  const entries = paper.entries;
  const flagged = useMemo(
    () => entries.filter((e) => checks(e.q).length),
    [entries],
  );
  const [variant, version] = useState("学生版");
  const teacher = variant === "教师版",
    sheet = variant === "答题卡";
  const [info, metrics] = useState({ pages: 1, percent: 100 });
  const [part, tab] = useState("source"),
    [source, scope] = useState("all"),
    [keyword, search] = useState(""),
    [kind, type] = useState(""),
    [status, review] = useState(""),
    [topic, filter] = useState(initial ? "@selection" : "");
  const [dialog, modal] = useState(""),
    [selected, select] = useState(""),
    [message, notify] = useState(""),
    [editing, edit] = useState<Entry>(),
    [loading, uploading] = useState(false),
    [illustrated, withImage] = useState(false),
    [checked, confirmEdit] = useState(false);
  const [zoom, scale] = useState(0),
    [fold, toggle] = useState<string[]>([]);
  const timer = useRef<number>(0);
  function note(text: string) {
    notify(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 3000);
  }
  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector(".ui-dialog,.ui-popup,.im-cover")
      ) {
        e.stopImmediatePropagation();
        if (dialog) modal("");
        else close();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [dialog]);
  const sourceMap = new Map<
    string,
    { q: Question; boards: string[]; parent?: string }
  >();
  for (const page of doc.pages) {
    const items = new Map(page.items.map((i) => [i.id, i]));
    for (const i of page.items)
      if (i.q) {
        const prev = sourceMap.get(i.q.id);
        const root = items.get(i.parent || "")?.parent;
        sourceMap.set(i.q.id, {
          q: i.q,
          boards: [...(prev?.boards || []), page.id],
          parent: root ? items.get(root)?.q?.id : undefined,
        });
      }
  }
  const reviewed = new Set(doc.bank.map((q) => q.id));
  for (const q of doc.bank)
    sourceMap.set(q.id, { boards: [], ...sourceMap.get(q.id), q });
  const all = [...sourceMap.values()];
  const kinds = [...new Set(all.map((s) => typeOf(s.q)))],
    topics = [...new Set(all.flatMap((s) => topicsFor(s.q)))];
  const hits = all.filter(
    ({ q, boards }) =>
      (source === "all" ||
        (source === "bank" ? reviewed.has(q.id) : boards.includes(source))) &&
      (!status || (status === "ok") === reviewed.has(q.id)) &&
      (!illustrated || !!q.figure) &&
      (!kind || typeOf(q) === kind) &&
      (!topic ||
        (topic === "@selection" && initial
          ? (!q.subject || q.subject === initial.subject) &&
            (!q.stage || q.stage === initial.stage) &&
            topicsFor(q).some((t) => initial.topics.includes(t))
          : topicsFor(q).includes(topic))) &&
      normalize(questionText(q) + " " + topicsFor(q).join(" ")).includes(
        normalize(keyword),
      ),
  );
  const parents = new Set(all.map((s) => s.parent).filter(Boolean)),
    match = new Set(hits.map((s) => s.q.id));
  const rows = all.map(({ q, parent }) => {
    const ancestors: string[] = [];
    while (parent && sourceMap.has(parent) && !ancestors.includes(parent)) {
      ancestors.push(parent);
      parent = sourceMap.get(parent)?.parent;
    }
    return { q, ancestors };
  });
  const relatives = new Set(
    rows.filter((r) => match.has(r.q.id)).flatMap((r) => r.ancestors),
  );
  const candidate = rows.filter(
    (r) =>
      (match.has(r.q.id) || relatives.has(r.q.id)) &&
      !r.ancestors.some((id) => fold.includes(id)),
  );
  function save(next: Paper, other?: Partial<Workspace>) {
    patch({
      ...changed({
        current: next.id,
        papers: config.papers.map((p) =>
          p.id === next.id ? grouped(next) : p,
        ),
      }),
      ...other,
    });
  }
  function set(o: Partial<Paper>) {
    save({ ...paper, ...o });
  }
  function switchTo(id: string, papers = config.papers) {
    patch(changed({ current: id, papers }));
    select("");
    version("学生版");
    modal("");
  }
  function create(copy: boolean) {
    const next = copy
      ? { ...paper, id: uid(), title: titleOf(paper) + " · 副本" }
      : blank("新试卷 " + (config.papers.length + 1));
    switchTo(next.id, [...config.papers, next]);
    if (!copy) modal("layout");
  }
  async function del() {
    if (!(await ask("删除试卷「" + titleOf(paper) + "」？原题将保留。")))
      return;
    const rest = config.papers.filter((p) => p.id !== paper.id);
    if (!rest.length) rest.push(blank("新试卷"));
    switchTo(rest[0].id, rest);
  }
  function focus(id: string, to = "outline") {
    select(id);
    tab(to);
    requestAnimationFrame(() =>
      document
        .querySelectorAll<HTMLElement>(".exam-work [data-qid]")
        .forEach((el) => {
          if (el.dataset.qid === id)
            el.scrollIntoView({ block: "nearest", inline: "nearest" });
        }),
    );
  }
  function open(e: Entry, add = false) {
    edit(e);
    confirmEdit(false);
    modal(add ? "review" : "edit");
  }
  async function put(q: Question, idx = entries.length) {
    if (entries.some((e) => e.q.id === q.id)) {
      focus(q.id);
      return;
    }
    if (!reviewed.has(q.id)) {
      open(entry(q), true);
      return;
    }
    if (
      entries.some((e) => normalize(e.q.stem) === normalize(q.stem)) &&
      !(await ask("卷内已有相同题干，仍要加入吗？"))
    )
      return;
    const next = [...entries];
    next.splice(idx, 0, entry(q));
    set({ entries: next });
    select(q.id);
  }
  function batch() {
    const seen = new Set(entries.map((e) => normalize(e.q.stem))),
      ids = new Set(entries.map((e) => e.q.id));
    const extra = hits.flatMap(({ q }) => {
      const key = normalize(q.stem);
      if (!reviewed.has(q.id) || seen.has(key) || ids.has(q.id)) return [];
      seen.add(key);
      return [entry(q)];
    });
    if (extra.length) set({ entries: [...entries, ...extra] });
    note(
      "加入 " +
        extra.length +
        " 题，跳过待核对或重复题 " +
        (hits.length - extra.length) +
        " 道",
    );
  }
  function update(id: string, props: Partial<Entry>) {
    set({
      entries: entries.map((e) => (e.q.id === id ? { ...e, ...props } : e)),
    });
  }
  async function remove(e: Entry) {
    if (
      !equal(e.q, e.origin) &&
      !(await ask("移除后会丢失本题的卷内修改，继续吗？"))
    )
      return;
    set({ entries: entries.filter((n) => n !== e) });
  }
  async function restore(e: Entry) {
    const q = sourceMap.get(e.q.id)?.q;
    if (!q || !reviewed.has(q.id)) return note("请先在题库中核对原题");
    if (
      !equal(e.q, e.origin) &&
      !(await ask("同步原题将覆盖卷内修改，继续吗？"))
    )
      return;
    update(q.id, { q, origin: q });
  }
  async function commit(e: Entry, archive = false) {
    if (
      !checked ||
      ![e.q.stem, e.q.answer, e.q.solution, ...(e.q.choices || [])].every((v) =>
        v.trim(),
      )
    )
      return note("请补全题目并勾选核对");
    const q = e.q;
    if (dialog === "review") {
      if (
        entries.some((x) => normalize(x.q.stem) === normalize(q.stem)) &&
        !(await ask("试卷已有相同题干，仍然加入吗？"))
      )
        return;
      save(
        { ...paper, entries: [...entries, { ...e, origin: e.origin }] },
        { bank: [e.origin, ...doc.bank.filter((b) => b.id !== e.origin.id)] },
      );
    } else if (archive && !reviewed.has(q.id)) {
      save(
        {
          ...paper,
          entries: entries.map((item) =>
            item.q.id === q.id ? { ...e, origin: q } : item,
          ),
        },
        { bank: [q, ...doc.bank] },
      );
      note("已核对并存入题库");
    } else update(q.id, e);
    modal("");
    focus(q.id);
  }
  function reorder(from: number, to: number) {
    if (from === to || !entries[to] || !entries[from]) return;
    if (paper.group && typeOf(entries[from].q) !== typeOf(entries[to].q))
      return note("分节时只能在同一题型内调整，跨节移动请先关闭分节");
    const next = [...entries];
    next.splice(to, 0, next.splice(from, 1)[0]);
    set({ entries: next });
    select(entries[from].q.id);
  }
  function startDrag(e: React.PointerEvent, id: string, source: boolean) {
    if (e.button !== 0) return;
    const origin = e.clientY,
      x = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget as HTMLElement;
    let target: HTMLElement | null = null;
    function move(ev: PointerEvent) {
      target?.classList.remove("drop-target");
      target =
        document
          .elementFromPoint(ev.clientX, ev.clientY)
          ?.closest<HTMLElement>("[data-pos]") ?? null;
      target?.classList.add("drop-target");
    }
    function stop(ev: PointerEvent) {
      target?.classList.remove("drop-target");
      el.removeEventListener("pointerup", stop);
      el.removeEventListener("pointercancel", stop);
      el.removeEventListener("pointermove", move);
      if (
        ev.type === "pointercancel" ||
        !target ||
        Math.hypot(x - ev.clientX, origin - ev.clientY) < 5
      )
        return;
      const pos = Number(target.dataset.pos);
      if (source) put(sourceMap.get(id)!.q, pos);
      else
        reorder(
          entries.findIndex((e) => e.q.id === id),
          Math.min(entries.length - 1, pos),
        );
    }
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
  }

  const missing = entries.filter((e) => e.points === null);
  const stale = entries.filter((e) => {
    const q = sourceMap.get(e.q.id)?.q;
    return q && !equal(q, e.origin);
  });
  const sample = entries.some((e) => e.q.tag.includes("示例"));
  const detached = entries.filter((e) => !reviewed.has(e.q.id));
  function newQuestions() {
    if (topic === "@selection" && initial)
      return byTopic(initial.topics, undefined, initial.subject, initial.stage);
    const q = hits[0]?.q;
    byTopic(topic ? [topic] : [], undefined, q?.subject, q?.stage);
  }
  const [exporting, exportBusy] = useState(false);
  async function output(word: boolean) {
    if (
      detached.length &&
      !(await ask("部分题目尚未入库，将使用卷内副本。已核对并继续？"))
    )
      return;
    if (sample && !(await ask("试卷含课堂示例题，确认打印或导出？"))) return;
    await document.fonts.ready;
    if (word) {
      exportBusy(true);
      try {
        const { wordFile } = await import("./word");
        const blob = await wordFile(paper, variant);
        const url = URL.createObjectURL(blob),
          a = document.createElement("a");
        a.href = url;
        a.download =
          titleOf(paper).replace(/[\\/:*?"<>|]/g, "_") +
          "-" +
          variant +
          ".docx";
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        note(variant + "已导出，Word 会根据字体重新分页");
      } catch (e) {
        await ask("Word 导出未完成。" + (e as Error).message);
      } finally {
        exportBusy(false);
      }
      return;
    }
    const before = document.title;
    document.title = titleOf(paper) + (" · " + variant);
    try {
      window.print();
    } finally {
      document.title = before;
    }
  }
  const sections = [...new Set(entries.map((e) => typeOf(e.q)))];
  const tags = ["source", "outline", "preview"];
  return (
    <div className="exam-work modal" role="dialog" aria-label="组卷工作台">
      <div className="ex-bar">
        <button onClick={close} data-hint="回到白板">
          <ArrowLeft />
          返回白板
        </button>
        <span className="ex-rule" />
        <strong className="ex-name">组卷</strong>
        <div className="ex-doc">
          <FileText />
          <Select
            aria-label="切换试卷"
            value={paper.id}
            onChange={(e) => switchTo(e.target.value)}
          >
            {config.papers.map((p) => (
              <option value={p.id} key={p.id}>
                {titleOf(p)}
              </option>
            ))}
          </Select>
        </div>
        <button
          className="soft ex-chat"
          aria-label="对话组卷"
          data-hint="对话组卷"
          onClick={chat}
        >
          <MessagesSquare />
          <span>对话组卷</span>
        </button>
        <button data-hint="新建试卷" onClick={() => create(false)}>
          <FilePlus2 />
          <span>新建试卷</span>
        </button>
        <button
          aria-label="复制试卷"
          data-hint="复制试卷"
          onClick={() => create(true)}
        >
          <Copy />
        </button>
        <button aria-label="删除试卷" data-hint="删除试卷" onClick={del}>
          <Trash2 />
        </button>
        <small
          className={"ex-saved" + (saveState.includes("失败") ? " failed" : "")}
        >
          {saveState.replace("到本地", "")}
        </small>
        <div className="ex-fill" />
        <div className="ex-quick">
          <Select
            aria-label="快速设置纸张"
            value={paper.layout}
            onChange={(e) => {
              const layout = Number(e.target.value);
              set({ layout, seal: formats[layout].seal });
            }}
          >
            {formats.map((v, i) => (
              <option key={i} value={i}>
                {v.name}
              </option>
            ))}
          </Select>
          <label className="ex-switch">
            <input
              type="checkbox"
              checked={paper.seal}
              disabled={teacher}
              onChange={(e) => set({ seal: e.target.checked })}
            />
            密封线
          </label>
        </div>
        <button className="ex-layout" onClick={() => modal("layout")}>
          <Settings2 />
          卷面设置
        </button>
        <div className="ex-toggle">
          {["学生版", "答题卡", "教师版"].map((v) => (
            <button
              key={v}
              className={variant === v ? "on" : ""}
              aria-pressed={variant === v}
              onClick={() => {
                version(v);
                if (innerWidth < 1100) tab("preview");
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ex-word"
          aria-label={"导出 Word " + variant}
          data-hint={"导出可编辑 Word · " + variant}
          disabled={!entries.length || exporting}
          onClick={() => void output(true)}
        >
          {exporting ? <LoaderCircle className="spin" /> : <FileDown />}
          <span>{exporting ? "导出中" : "Word"}</span>
        </button>
        <button
          className="primary"
          aria-label="打印 / PDF"
          data-hint={"打印" + variant + "或另存为 PDF"}
          disabled={!entries.length}
          onClick={() => void output(false)}
        >
          <Printer />
          <span>打印 / PDF</span>
        </button>
      </div>
      <div className="ex-tabs">
        {tags.map((n, i) => (
          <button
            key={n}
            className={n === part ? "on" : ""}
            onClick={() => tab(n)}
          >
            {["题源", "试卷大纲", "纸面预览"][i]}
          </button>
        ))}
      </div>
      <div className={"ex-body tab-" + part}>
        <div className="exam-source">
          <div className="ex-heading">
            <BookOpen />
            <b>题源</b>
            <span>{hits.length}</span>
            <div className="ex-fill" />
            <button className="ex-link" onClick={newQuestions}>
              按点出题
            </button>
            <button className="ex-link" onClick={bank}>
              管理题库
            </button>
          </div>
          <div className="ex-filters">
            <Select
              aria-label="题目来源"
              value={source}
              onChange={(e) => scope(e.target.value)}
            >
              <option value="all">全部题源</option>
              <option value="bank">我的题库</option>
              {doc.pages.map((p, i) =>
                p.items.some((t) => t.q) ? (
                  <option key={p.id} value={p.id}>
                    {p.id === doc.active ? "当前 · " : ""}
                    {p.name || "第 " + (i + 1) + " 页"}
                  </option>
                ) : null,
              )}
            </Select>
            <div className="ex-find">
              <Search />
              <input
                aria-label="搜索题目与知识点"
                placeholder="搜索题干、选项或知识点"
                value={keyword}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <div className="ex-segment" aria-label="核对状态">
              {["", "ok", "todo"].map((k, n) => (
                <button
                  key={k}
                  aria-pressed={status === k}
                  onClick={() => review(k)}
                >
                  {["全部", "已核对", "待核对"][n]}
                </button>
              ))}
            </div>
            <div className="ex-pair">
              <Select
                aria-label="题型筛选"
                value={kind}
                onChange={(e) => type(e.target.value)}
              >
                <option value="">全部题型</option>
                {kinds.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              <Select
                aria-label="知识点筛选"
                value={topic}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">全部知识点</option>
                {initial && (
                  <option value="@selection">
                    {initial.subject} · {initial.topics.join(" / ")}（任一）
                  </option>
                )}
                {topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </div>
            <label className="ex-check">
              <input
                type="checkbox"
                checked={illustrated}
                onChange={(e) => withImage(e.target.checked)}
              />
              只看有图题
            </label>
          </div>
          <div className="ex-scroll ex-src-list">
            {candidate.map(({ q, ancestors }) => {
              const n = entries.findIndex((e) => e.q.id === q.id),
                ok = reviewed.has(q.id);
              return (
                <div
                  key={q.id}
                  className={
                    "ex-src " +
                    (n >= 0 ? "included " : "") +
                    (match.has(q.id) ? "" : "muted")
                  }
                  style={{ marginLeft: Math.min(ancestors.length * 13, 44) }}
                >
                  <div className="ex-line">
                    {parents.has(q.id) ? (
                      <button
                        aria-label="切换子题"
                        data-hint="切换子题"
                        onClick={() =>
                          toggle(
                            fold.includes(q.id)
                              ? fold.filter((v) => v !== q.id)
                              : [...fold, q.id],
                          )
                        }
                      >
                        {fold.includes(q.id) ? <ChevronDown /> : <ChevronUp />}
                      </button>
                    ) : null}
                    <span className="ex-type">
                      {typeOf(q)}
                      {q.figure ? " · 有图" : ""}
                    </span>
                    <small className={ok ? "good" : "warn"}>
                      {ok ? "已核对" : "待核对"}
                    </small>
                    <div className="ex-fill" />
                    <button
                      aria-label={
                        n >= 0 ? "定位到试卷" : ok ? "加入试卷" : "核对并加入"
                      }
                      className={n >= 0 ? "ex-added" : "ex-add"}
                      data-hint={
                        n >= 0 ? "定位到试卷" : ok ? "加入试卷" : "核对并加入"
                      }
                      onClick={() => put(q)}
                    >
                      {n >= 0 ? "卷 " + (n + 1) : ok ? <Plus /> : "核对"}
                    </button>
                  </div>
                  <div
                    className="ex-snippet"
                    data-hint={questionText(q)}
                    onPointerDown={(e) => startDrag(e, q.id, true)}
                  >
                    <MathText text={summary(q)} />
                  </div>
                  <div className="ex-topic">
                    {topicsFor(q).map((t) => (
                      <button key={t} onClick={() => filter(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {!candidate.length && (
              <div className="ex-empty">
                {all.length ? "没有符合条件的试题" : "白板暂时没有题卡"}
                <button
                  onClick={
                    all.length
                      ? () => {
                          filter("");
                          withImage(false);
                          scope("all");
                          search("");
                          review("");
                          type("");
                          toggle([]);
                        }
                      : newQuestions
                  }
                >
                  {all.length ? "清空筛选" : "按知识点出题"}
                </button>
              </div>
            )}
          </div>
          <div className="ex-batch">
            <button onClick={batch} disabled={!hits.length}>
              <Plus />
              批量加入已核对题目
            </button>
          </div>
        </div>
        <div className="exam-outline">
          <div className="ex-heading">
            <ClipboardList />
            <b>试卷大纲</b>
            <div className="ex-fill" />
            <label className="ex-switch">
              <input
                type="checkbox"
                checked={paper.group}
                onChange={(e) => set({ group: e.target.checked })}
              />
              按题型分节
            </label>
          </div>
          <div className="ex-stats">
            <div>
              <b>{entries.length}</b> 道题
            </div>
            <div>
              <b>{sum(entries)}</b> 分
            </div>
            <div>
              <b>{paper.time || "—"}</b> 分钟
            </div>
          </div>
          {!!(
            missing.length ||
            stale.length ||
            sample ||
            detached.length ||
            flagged.length
          ) && (
            <div className="ex-issues">
              {flagged.length > 0 && (
                <button onClick={() => open(flagged[0])}>
                  {flagged.length} 题有疑点
                </button>
              )}
              {!!detached.length && (
                <button onClick={() => focus(detached[0].q.id)}>
                  {detached.length}{" "}
                  {detached.some((e) => e.q.tag.startsWith("对话组卷"))
                    ? "题待核对"
                    : "题仅保留副本"}
                </button>
              )}
              {sample && <small>含课堂示例</small>}
              {missing.length > 0 && (
                <button onClick={() => focus(missing[0].q.id)}>
                  {missing.length} 题未设分
                </button>
              )}
              {stale.length > 0 && (
                <button onClick={() => focus(stale[0].q.id)}>
                  {stale.length} 道原题有更新
                </button>
              )}
            </div>
          )}
          <div className="ex-scroll ex-list" data-pos={entries.length}>
            {entries.map((e, i) => {
              const q = e.q,
                t = typeOf(q),
                start = paper.group && (!i || typeOf(entries[i - 1].q) !== t),
                grp = entries.filter((r) => typeOf(r.q) === t);
              return (
                <div key={q.id}>
                  {start && (
                    <div className="ex-section">
                      <b>
                        {"一二三四五六七八九十"[sections.indexOf(t)] ||
                          sections.indexOf(t) + 1}
                        、{t}
                      </b>
                      <small>
                        {grp.length} 题 · {sum(grp)} 分
                      </small>
                      <div className="ex-fill" />
                      每题{" "}
                      <Numeric
                        label={t + "统一分值"}
                        value={
                          grp.every((g) => g.points === e.points)
                            ? e.points
                            : null
                        }
                        onChange={(v) =>
                          set({
                            entries: entries.map((a) =>
                              typeOf(a.q) === t ? { ...a, points: v } : a,
                            ),
                          })
                        }
                      />{" "}
                      分
                    </div>
                  )}
                  <div
                    data-qid={q.id}
                    data-pos={i}
                    className={
                      "ex-unit " + (selected === q.id ? "selected" : "")
                    }
                    onClick={() => {
                      select(q.id);
                      document
                        .querySelectorAll<HTMLElement>(
                          ".exam-sheets [data-qid]",
                        )
                        .forEach((el) => {
                          if (el.dataset.qid === q.id)
                            el.scrollIntoView({ block: "nearest" });
                        });
                    }}
                    onDoubleClick={() => open(e)}
                  >
                    <div className="ex-line">
                      <button
                        aria-label="拖动排序"
                        className="ex-grip"
                        data-hint="拖动排序"
                        onPointerDown={(ev) => startDrag(ev, q.id, false)}
                      >
                        <GripVertical />
                      </button>
                      <span className="ex-id">{i + 1}</span>
                      <div className="ex-cut" data-hint={q.stem}>
                        <MathText text={summary(q)} />
                      </div>
                      <Numeric
                        value={e.points}
                        onChange={(v) => update(q.id, { points: v })}
                        label={"第 " + (i + 1) + " 题分值"}
                      />
                      分
                    </div>
                    <div className="ex-line ex-actions">
                      <small className={reviewed.has(q.id) ? "good" : "warn"}>
                        {reviewed.has(q.id)
                          ? "已核对"
                          : q.tag.startsWith("对话组卷")
                            ? "待核对"
                            : "副本"}
                      </small>
                      {flagged.includes(e) && (
                        <button
                          className="qr-flag"
                          aria-label={"复核第 " + (i + 1) + " 题"}
                          data-hint={checks(q).join(" ")}
                          onClick={() => open(e)}
                        >
                          疑点
                        </button>
                      )}
                      {!stale.includes(e) && (
                        <div className="ex-rowtags">
                          {topicsFor(q)
                            .slice(0, 3)
                            .map((t) => (
                              <button
                                key={t}
                                onClick={() => {
                                  filter(t);
                                  tab("source");
                                }}
                              >
                                {t}
                              </button>
                            ))}
                        </div>
                      )}
                      {stale.includes(e) && (
                        <button data-hint="同步原题" onClick={() => restore(e)}>
                          <RefreshCw />
                          同步
                        </button>
                      )}
                      {!equal(e.origin, e.q) && <small>卷内已改</small>}
                      {!!e.space && <small>{e.space} 行留白</small>}
                      <div className="ex-fill" />
                      {i > 0 && (
                        <button
                          className="ex-break"
                          aria-label={"第 " + (i + 1) + " 题前换页"}
                          aria-pressed={!!e.breakBefore}
                          data-hint={
                            e.breakBefore ? "取消题前换页" : "本题另起一页"
                          }
                          onClick={(event) => {
                            event.stopPropagation();
                            update(q.id, { breakBefore: !e.breakBefore });
                          }}
                        >
                          <SeparatorHorizontal />
                          {e.breakBefore ? "换页" : ""}
                        </button>
                      )}
                      <button
                        aria-label="编辑卷内题目"
                        data-hint="编辑卷内题目"
                        onClick={() => open(e)}
                      >
                        <Pencil />
                      </button>
                      <button
                        aria-label="上移"
                        data-hint="上移"
                        disabled={!i}
                        onClick={() => reorder(i, i - 1)}
                      >
                        <ChevronUp />
                      </button>
                      <button
                        aria-label="下移"
                        data-hint="下移"
                        disabled={i === entries.length - 1}
                        onClick={() => reorder(i, i + 1)}
                      >
                        <ChevronDown />
                      </button>
                      <button
                        aria-label="从试卷移除"
                        data-hint="从试卷移除"
                        onClick={() => remove(e)}
                      >
                        <X />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {!entries.length && (
              <div className="ex-empty">
                <Layers />
                还没有加入试题<small>从题源选择题目，或拖到这里</small>
              </div>
            )}
          </div>
          <div className="ex-note">拖动题号排序，双击题目编辑卷内副本</div>
        </div>
        <div className="exam-preview">
          <div className="ex-previewbar">
            <b>纸面</b>
            <span>
              {formats[paper.layout].name} · {info.pages} 张
            </span>
            <small>{variant}</small>
            <button data-hint="编辑卷头" onClick={() => modal("layout")}>
              <Pencil />
              卷头
            </button>
            <div className="ex-fill" />
            <button
              aria-label="缩小预览"
              data-hint="缩小预览"
              onClick={() => scale(Math.max(40, (zoom || info.percent) - 10))}
            >
              <ZoomOut />
            </button>
            <button
              aria-label="自适应宽度"
              onClick={() => scale(0)}
              data-hint="自适应宽度"
            >
              {info.percent}%
            </button>
            <button
              aria-label="放大预览"
              data-hint="放大预览"
              onClick={() => scale(Math.min(200, (zoom || info.percent) + 10))}
            >
              <ZoomIn />
            </button>
          </div>
          <PaperView
            paper={paper}
            teacher={teacher}
            sheet={sheet}
            metrics={metrics}
            zoom={zoom}
            selected={selected}
            pick={(id) => focus(id)}
            title={() => modal("layout")}
            edit={(id) => open(entries.find((e) => e.q.id === id)!)}
          />
        </div>
      </div>
      {dialog && (
        <div
          className="ex-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) modal("");
          }}
        >
          <div
            className={
              "ex-window" + (dialog === "layout" ? " ex-layout-window" : "")
            }
            role="dialog"
            aria-modal="true"
          >
            <div className="ex-heading">
              <b>
                {dialog === "layout"
                  ? "卷面设置"
                  : dialog === "review"
                    ? "核对并加入试卷"
                    : "编辑卷内副本"}
              </b>
              <div className="ex-fill" />
              {dialog === "layout" && (
                <button className="primary" onClick={() => modal("")}>
                  完成
                </button>
              )}
              <button
                aria-label="收起设置"
                data-hint="收起设置"
                onClick={() => modal("")}
              >
                <X />
              </button>
            </div>
            {dialog === "layout" ? (
              <>
                <div className="ex-presets" aria-label="卷面模板">
                  {presets.map(({ title, hint, Icon, values }) => (
                    <button
                      key={title}
                      type="button"
                      aria-label={title}
                      aria-pressed={Object.entries(values).every(
                        ([k, v]) =>
                          (paper[k as keyof Paper] ??
                            (
                              {
                                lineHeight: 8,
                                sealWidth: 22,
                                compact: false,
                                answerStyle: "dotted",
                                scoring: true,
                              } as Record<string, unknown>
                            )[k]) === v,
                      )}
                      onClick={() => set({ ...values })}
                    >
                      <Icon />
                      <b>{title}</b>
                      <small>{hint}</small>
                    </button>
                  ))}
                </div>
                <div className="ex-template-note">
                  仅套用版式，保留题目、分值、卷头和各题留白行数。
                </div>
                <label>
                  试卷标题
                  <input
                    value={paper.title}
                    maxLength={85}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                </label>
                <label>
                  副标题
                  <input
                    value={paper.subtitle}
                    maxLength={130}
                    placeholder="例如 高二物理 · 期末复习"
                    onChange={(e) => set({ subtitle: e.target.value })}
                  />
                </label>
                <div className="ex-pair">
                  <label>
                    纸张与分栏
                    <Select
                      aria-label="纸张与分栏"
                      value={paper.layout}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        set({ layout: n, seal: formats[n].seal });
                      }}
                    >
                      {formats.map((s, n) => (
                        <option key={n} value={n}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label>
                    考试时长（分钟）
                    <input
                      type="number"
                      min="1"
                      max="600"
                      value={paper.time}
                      onChange={(e) => {
                        if (
                          /^\d{0,3}$/.test(e.target.value) &&
                          +e.target.value <= 600
                        )
                          set({
                            time: e.target.value === "0" ? "" : e.target.value,
                          });
                      }}
                    />
                  </label>
                </div>
                <div className="ex-pair">
                  <label>
                    题干字号
                    <Select
                      aria-label="题干字号"
                      value={paper.size}
                      onChange={(e) => set({ size: Number(e.target.value) })}
                    >
                      {[12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24].map((n) => (
                        <option key={n} value={n}>
                          {n} px{n === 15 ? " · 标准" : ""}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="ex-check">
                    <input
                      type="checkbox"
                      checked={paper.seal}
                      onChange={(e) => set({ seal: e.target.checked })}
                    />
                    学生卷与答题卡密封线
                  </label>
                </div>
                <label>
                  <span className="ex-check">
                    <input
                      type="checkbox"
                      checked={paper.scoring !== false}
                      onChange={(e) => set({ scoring: e.target.checked })}
                    />
                    分节时显示总分表和分题评分栏
                  </span>
                </label>
                <div className="ex-pair">
                  <label>
                    答题区样式
                    <Select
                      aria-label="答题区样式"
                      value={paper.answerStyle || "dotted"}
                      onChange={(e) =>
                        set({
                          answerStyle: e.target.value as Paper["answerStyle"],
                        })
                      }
                    >
                      <option value="dotted">点线</option>
                      <option value="solid">实线</option>
                      <option value="blank">空白</option>
                    </Select>
                  </label>
                  <label>
                    答题行高
                    <Select
                      aria-label="答题行高"
                      value={paper.lineHeight || 8}
                      onChange={(e) =>
                        set({ lineHeight: Number(e.target.value) })
                      }
                    >
                      {[6, 7, 8, 9, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} mm
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <div className="ex-pair">
                  {paper.seal && (
                    <label>
                      密封线位置
                      <Select
                        aria-label="密封线位置"
                        value={paper.sealWidth || 22}
                        onChange={(e) =>
                          set({ sealWidth: Number(e.target.value) })
                        }
                      >
                        {[18, 22, 26, 30].map((n) => (
                          <option key={n} value={n}>
                            距左 {n} mm
                          </option>
                        ))}
                      </Select>
                    </label>
                  )}
                  <label className="ex-check">
                    <input
                      type="checkbox"
                      checked={!!paper.compact}
                      onChange={(e) => set({ compact: e.target.checked })}
                    />
                    紧凑排版
                  </label>
                </div>
                <label>
                  学生填写栏
                  <input
                    maxLength={75}
                    value={paper.fields}
                    placeholder="留空关闭"
                    onChange={(e) => set({ fields: e.target.value })}
                  />
                </label>
                <label>
                  考试说明
                  <textarea
                    maxLength={350}
                    rows={3}
                    value={paper.notes}
                    placeholder="选填"
                    onChange={(e) => set({ notes: e.target.value })}
                  />
                </label>
              </>
            ) : (
              editing && (
                <>
                  <small>
                    {dialog === "review"
                      ? "核对后会将原题保存到题库并加入本卷。"
                      : !reviewed.has(editing.q.id)
                        ? "核对后可只保存卷内副本，也可以同时存入题库。"
                        : "修改仅保存在这份试卷中，原题不受影响。"}
                  </small>
                  {(["stem", "answer", "solution"] as const).map((k, i) => (
                    <div key={k}>
                      <label>
                        {["题干", "参考答案", "解析"][i]}
                        <textarea
                          rows={i === 1 ? 2 : 3}
                          value={editing.q[k]}
                          readOnly={dialog === "review"}
                          onChange={(ev) => {
                            edit({
                              ...editing,
                              q: { ...editing.q, [k]: ev.target.value },
                            });
                            confirmEdit(false);
                          }}
                        />
                      </label>
                      {!i &&
                        editing.q.choices?.map((v, n) => (
                          <label key={n}>
                            选项 {"ABCD"[n]}
                            <input
                              value={v}
                              readOnly={dialog === "review"}
                              onChange={(ev) => {
                                edit({
                                  ...editing,
                                  q: {
                                    ...editing.q,
                                    choices: editing.q.choices!.map((t, j) =>
                                      j === n ? ev.target.value : t,
                                    ),
                                  },
                                });
                                confirmEdit(false);
                              }}
                            />
                          </label>
                        ))}
                    </div>
                  ))}
                  <FigureEditor
                    q={editing.q}
                    busy={uploading}
                    set={
                      dialog === "review"
                        ? undefined
                        : (figure) => {
                            edit({ ...editing, q: { ...editing.q, figure } });
                            confirmEdit(false);
                          }
                    }
                  />
                  <div className="math-draft">
                    <small>试题预览</small>
                    <MathText
                      text={[
                        editing.q.stem,
                        ...(editing.q.choices || []).map(
                          (v, i) => "ABCD"[i] + ". " + v,
                        ),
                        editing.q.answer,
                        editing.q.solution,
                      ].join("\n")}
                    />
                  </div>
                  <Review
                    q={editing.q}
                    apply={
                      dialog === "review"
                        ? undefined
                        : (patch) => {
                            edit({ ...editing, q: { ...editing.q, ...patch } });
                            confirmEdit(false);
                          }
                    }
                  />
                  <div className="ex-pair">
                    <label>
                      分值
                      <Numeric
                        label="本题分值"
                        value={editing.points}
                        onChange={(v) => edit({ ...editing, points: v })}
                      />
                    </label>
                    <label>
                      答题空白（行）
                      <Numeric
                        label="答题留白行数"
                        max={40}
                        step={1}
                        value={editing.space}
                        onChange={(v) => edit({ ...editing, space: v || 0 })}
                      />
                    </label>
                  </div>
                  <div className="ex-line">
                    <label className="ex-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => confirmEdit(e.target.checked)}
                      />
                      我已核对题目与答案
                    </label>
                    <div className="ex-fill" />
                    {dialog !== "review" && !reviewed.has(editing.q.id) && (
                      <button
                        className="soft"
                        disabled={!checked || loading}
                        onClick={() => commit(editing, true)}
                      >
                        保存并入库
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={!checked || loading}
                      onClick={() => commit(editing)}
                    >
                      <Check />
                      {dialog === "review" ? "确认加入" : "保存副本"}
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
      {message && (
        <div role="status" className="ex-toast">
          {message}
        </div>
      )}
    </div>
  );
}
