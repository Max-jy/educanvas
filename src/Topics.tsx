import { FigureSwitch } from "./QuestionBody";
import { ask, Select } from "./Controls";
import { MathText } from "./MathText";
import { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Plus,
  Minus,
  Sparkles,
  ArrowLeft,
  Star,
  Library,
  FolderHeart,
  Search,
  X,
  Network,
  Monitor,
  Pencil,
  Trash2,
  LoaderCircle,
  ChevronRight,
  ListFilter,
  SlidersHorizontal,
  CircleCheck,
} from "lucide-react";
import { topicsFor, type Workspace, type Question } from "./board";
import { catalogue, type TopicChapter } from "./topicCatalog";
import "./Topics.css";
import { hasRecipe } from "./offlineTopics";

export type TopicSpec = {
  subject: string;
  stage: string;
  topics: string[];
  format: string;
  level: string;
  count: number;
  note: string;
  combine: boolean;
  illustrate?: boolean;
};
export type TopicSettings = {
  stage?: string;
  subject?: string;
  custom?: Record<string, string[]>;
  stars?: Record<string, string[]>;
};
type Props = {
  doc: Workspace;
  patch: (o: Partial<Workspace>) => void;
  close: () => void;
  generate: (spec: TopicSpec) => void;
  initial?: Partial<TopicSpec>;
  source?: string;
  busy?: boolean;
  error?: string;
  model?: string;
  imageHint?: string;
  settings: () => void;
  covered: boolean;
  exam: (filter: Pick<TopicSpec, "subject" | "stage" | "topics">) => void;
};
const tabs = [
  ["catalog", "学科目录", BookOpen],
  ["board", "当前白板", Monitor],
  ["all", "全局知识点", Library],
  ["stars", "我的收藏", Star],
  ["custom", "自定义", FolderHeart],
] as const;
type Tab = (typeof tabs)[number][0];
const stages = ["小学", "初中", "高中"];
const formats = ["自动题型", "单选题", "填空题", "计算题", "简答题"];
const distinct = (arr: string[]) => Array.from(new Set(arr.filter(Boolean)));
const norm = (s: string) => s.trim().replace(/\s/g, "").toLocaleLowerCase();
const groupKey = (stage: string, subject: string) => stage + "·" + subject;
const asChapters = (obj: Map<string, Set<string>>) =>
  Array.from(obj, ([name, values]) => ({ name, points: Array.from(values) }));
function addGroup(
  map: Map<string, Set<string>>,
  label: string,
  points: string[],
) {
  if (!points.length) return;
  const set = map.get(label) || new Set<string>();
  points.forEach((t) => set.add(t));
  map.set(label, set);
}
function inventory(doc: Workspace) {
  const board = new Map<string, Set<string>>(),
    all = new Map<string, Set<string>>();
  const index = (q: Question, here = false) => {
    const points = distinct([...(q.requestedTopics || []), ...topicsFor(q)]);
    const label = groupKey(q.stage || "", q.subject || "综合");
    addGroup(all, label, points);
    if (here) addGroup(board, label, points);
  };
  doc.pages.forEach((page) =>
    page.items.forEach((i) => {
      if (i.q) index(i.q, page.id === doc.active);
    }),
  );
  doc.history.forEach((q) => index(q));
  doc.bank.forEach((q) => index(q));
  for (const [key, points] of Object.entries(doc.topics?.custom || {}))
    addGroup(all, key, points);
  return { board: asChapters(board), all: asChapters(all) };
}
function initialContext(init: Partial<TopicSpec>, doc: Workspace) {
  const cur = doc.pages.find((page) => page.id === doc.active);
  const recent = cur?.items.find((i) => i.q)?.q;
  const subject =
    init.subject || doc.topics?.subject || recent?.subject || "数学";
  const stage = init.stage || doc.topics?.stage || recent?.stage || "初中";
  const match = stages.find(
    (st) =>
      catalogue[st][subject] &&
      init.topics?.some((t) =>
        catalogue[st][subject].some((c) => c.points.includes(t)),
      ),
  );
  const st =
    match && !init.stage
      ? match
      : catalogue[stage]?.[subject]
        ? stage
        : stages.find((s) => catalogue[s][subject]) || "初中";
  return { subject: catalogue[st][subject] ? subject : "数学", stage: st };
}
export function Topics({
  doc,
  patch,
  close,
  generate,
  initial = {},
  busy = false,
  error,
  model,
  imageHint,
  settings: openSettings,
  covered,
  exam,
  source,
}: Props) {
  const [illustrate, setIllustrate] = useState(initial.illustrate !== false);
  const settings = doc.topics || {};
  const [{ stage, subject }, context] = useState(() =>
    initialContext(initial, doc),
  );
  const [tab, view] = useState<Tab>("catalog"),
    [chapter, filter] = useState(""),
    [query, search] = useState("");
  const [selected, pick] = useState(() =>
    distinct(initial.topics || []).slice(0, 5),
  );
  const [format, setFormat] = useState(
    formats.includes(initial.format || "") ? initial.format! : "自动题型",
  );
  const [count, number] = useState(initial.count || 1),
    [level, difficulty] = useState(initial.level || "适中");
  const [combine, mode] = useState(initial.combine || !!source),
    [goal, objective] = useState("不限"),
    [note, describe] = useState(initial.note || "");
  const [editor, edit] = useState<string | null>(null),
    [input, type] = useState(""),
    [alert, warn] = useState("");
  const [available, limit] = useState(false);
  const [mobile, setMobile] = useState(false);
  const key = groupKey(stage, subject);
  const stars = settings.stars?.[key] || [],
    custom = settings.custom?.[key] || [];
  const directory = catalogue[stage][subject],
    known = directory.flatMap((d) => d.points);
  const learned = useMemo(
    () => inventory(doc),
    [doc.pages, doc.history, doc.bank, settings.custom, doc.active],
  );
  const collection: Record<Tab, TopicChapter[]> = {
    catalog: directory,
    board: learned.board,
    all: learned.all,
    stars: stars.length ? [{ name: "收藏的知识点", points: stars }] : [],
    custom: custom.length ? [{ name: "自定义知识点", points: custom }] : [],
  };
  const boardMode = tab === "all" || tab === "board";
  const groups = collection[tab];
  const rows = groups
    .filter((ch) => !chapter || ch.name === chapter)
    .map((ch) => ({
      ...ch,
      points: ch.points.filter(
        (t) =>
          (!available ||
            model !== "本地模板" ||
            boardMode ||
            hasRecipe(subject, t)) &&
          norm(ch.name + t).includes(norm(query)),
      ),
    }))
    .filter((ch) => ch.points.length);
  const total = rows.reduce((n, c) => n + c.points.length, 0);
  const minimum = Math.max(1, selected.length);
  const canCombine = !!source || selected.length > 1;
  const together = canCombine && combine;
  const qty = together ? 1 : Math.max(count, minimum);
  function navigate(to: Tab) {
    view(to);
    filter("");
    search("");
    warn("");
  }
  async function changeScope(st: string, sub: string) {
    const next = catalogue[st]?.[sub] ? sub : "数学";
    if (
      (st !== stage || next !== subject) &&
      selected.length &&
      !(await ask("切换学段或学科将清空已选知识点，是否继续？"))
    )
      return false;
    context({ stage: st, subject: next });
    patch({ topics: { ...settings, stage: st, subject: next } });
    pick([]);
    navigate("catalog");
    return true;
  }
  function scope(label: string) {
    if (!boardMode) return { st: stage, sub: subject, id: key };
    const [s, t] = label.split("·");
    const st = stages.includes(s)
      ? s
      : catalogue[stage]?.[t]
        ? stage
        : stages.find((x) => catalogue[x][t]) || stage;
    const sub = catalogue[st]?.[t]
      ? t
      : catalogue[st]?.[subject]
        ? subject
        : "数学";
    return { st, sub, id: groupKey(st, sub) };
  }
  async function toggle(t: string, label: string) {
    const { st, sub, id } = scope(label);
    if (id !== key) {
      if (!(await changeScope(st, sub))) return;
      view(tab);
      pick([t]);
      return;
    }
    if (selected.includes(t)) pick(selected.filter((v) => v !== t));
    else if (selected.length === 5) {
      warn("每次最多选择 5 个知识点。请先移除一项。");
      return;
    } else pick([...selected, t]);
    warn("");
  }
  function star(t: string, id: string) {
    const current = settings.stars?.[id] || [];
    patch({
      topics: {
        ...settings,
        stars: {
          ...settings.stars,
          [id]: current.includes(t)
            ? current.filter((p) => p !== t)
            : [t, ...current],
        },
      },
    });
  }
  function openEditor(old = "", value = old) {
    warn("");
    edit(old);
    type(value);
  }
  function modify(old: string, name: string) {
    const entry = name.trim();
    const updated = old
      ? custom.map((p) => (p === old ? entry : p)).filter(Boolean)
      : [entry, ...custom];
    const replace = (values: string[]) =>
      distinct(values.map((v) => (old && v === old ? entry : v)));
    patch({
      topics: {
        ...settings,
        stage,
        subject,
        custom: { ...settings.custom, [key]: updated },
        stars: { ...settings.stars, [key]: replace(stars) },
      },
    });
    if (old) pick(replace(selected));
    else if (selected.length < 5) pick(distinct([...selected, entry]));
    edit(null);
    navigate("custom");
  }
  function create() {
    if (!input.trim()) return warn("请输入知识点名称。");
    if (
      [...known, ...custom.filter((t) => t !== editor)].some(
        (t) => norm(t) === norm(input),
      )
    )
      return warn("该学段和学科下已有同名知识点。");
    modify(editor || "", input);
  }
  function submit() {
    if (busy || !selected.length) return;
    generate({
      subject,
      stage,
      topics: selected,
      format,
      level,
      count: qty,
      note: [goal === "不限" ? "" : "教学目标为" + goal, note.trim()]
        .filter(Boolean)
        .join("。"),
      combine: together,
      illustrate,
    });
  }
  return (
    <div
      className="tp-workbench"
      inert={covered}
      role="dialog"
      aria-modal="true"
      aria-label="知识点出题"
    >
      <div className="tp-top">
        <button
          className="tp-back"
          data-hint="返回白板"
          aria-label="返回白板"
          onClick={close}
        >
          <ArrowLeft />
        </button>
        <h2>知识点出题</h2>
        <div className="tp-doc">
          {doc.pages.find((p) => p.id === doc.active)?.name || doc.name}
        </div>
        <div className="tp-spacer" />
        {model && (
          <button
            className="tp-model"
            aria-label="切换出题模型"
            data-hint={"切换出题模型 · " + model}
            disabled={busy}
            onClick={openSettings}
          >
            <Sparkles />
            <span>{model}</span>
          </button>
        )}
        <button
          className="primary tp-mobile-open"
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? "继续选点" : "出题设置"} · {selected.length}
        </button>
      </div>
      <div className="tp-body" inert={busy || editor !== null}>
        <div className="tp-menu">
          <div className="tp-selectors">
            <label>
              学段
              <Select
                aria-label="学段"
                value={stage}
                onChange={(e) => changeScope(e.target.value, subject)}
              >
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
            <label>
              学科
              <Select
                aria-label="学科"
                value={subject}
                onChange={(e) => changeScope(stage, e.target.value)}
              >
                {Object.keys(catalogue[stage]).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
          </div>
          <div className="tp-tabs">
            {tabs.map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => navigate(id)}
                aria-pressed={tab === id}
              >
                <Icon />
                {label}
                <small>
                  {collection[id].reduce((n, c) => n + c.points.length, 0)}
                </small>
              </button>
            ))}
          </div>
          <div className="tp-chapters">
            <h3>{boardMode ? "来源学科" : "章节筛选"}</h3>
            <button
              aria-pressed={!chapter}
              onClick={() => {
                filter("");
                search("");
              }}
            >
              {boardMode ? "全部来源" : "全部章节"}
              <small>{groups.length}</small>
            </button>
            {groups.map((ch) => (
              <button
                key={ch.name}
                aria-pressed={chapter === ch.name}
                onClick={() => {
                  filter(ch.name);
                  search("");
                }}
              >
                {ch.name.replace(/^·/, "")}
                <small>{ch.points.length}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="tp-center">
          <div className="tp-heading">
            <h3>{tabs.find((t) => t[0] === tab)?.[1]}</h3>
            <ChevronRight />
            <span>{boardMode ? "全部学段" : stage + " · " + subject}</span>
            <span className="tp-total">{total} 个知识点</span>
          </div>
          <div className="tp-filters">
            <label>
              <Search />
              <input
                placeholder="搜索知识点或章节"
                aria-label="搜索知识点或章节"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  filter("");
                }}
              />
              {query && (
                <button aria-label="清空搜索" onClick={() => search("")}>
                  <X />
                </button>
              )}
            </label>
            <button
              className="tp-new"
              onClick={() => openEditor("", query.trim().slice(0, 20))}
            >
              <Plus />
              自定义知识点
            </button>
          </div>
          {alert && editor === null && (
            <div role="alert" className="tp-alert">
              {alert}
            </div>
          )}
          {boardMode && (
            <div className="tp-description">
              {tab === "board"
                ? "汇总本页题卡的知识点。"
                : "汇总全部白板、题库、生成记录和自定义知识点。"}{" "}
              选择知识点会匹配对应学科。
            </div>
          )}
          {model === "本地模板" && !boardMode && (
            <label className="tp-offline">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => limit(e.target.checked)}
              />
              仅显示本地模板支持的知识点
            </label>
          )}
          <div className="tp-scroll" key={key + tab + chapter + query}>
            {rows.map((ch) => {
              const id = scope(ch.name).id;
              return (
                <div className="tp-group" key={ch.name}>
                  <div className="tp-section">
                    <BookOpen />
                    <b>{ch.name.replace(/^·/, "")}</b>
                    <small>{ch.points.length}</small>
                  </div>
                  <div className="tp-grid">
                    {ch.points.map((t) => {
                      const on = id === key && selected.includes(t),
                        saved = settings.stars?.[id]?.includes(t);
                      return (
                        <div
                          className={"tp-item" + (on ? " tp-picked" : "")}
                          key={t}
                        >
                          <button
                            className="tp-toggle"
                            aria-label={"选择" + t}
                            aria-pressed={on}
                            onClick={() => toggle(t, ch.name)}
                          >
                            <span className="tp-checkbox">
                              {on && <Check />}
                            </span>
                            {t}
                          </button>
                          {tab === "custom" && (
                            <button
                              aria-label={"编辑" + t}
                              data-hint={"编辑" + t}
                              onClick={() => openEditor(t)}
                            >
                              <Pencil />
                            </button>
                          )}
                          <button
                            aria-label={(saved ? "取消收藏" : "收藏") + t}
                            className="tp-star"
                            data-hint={(saved ? "取消收藏" : "收藏") + t}
                            aria-pressed={!!saved}
                            onClick={() => star(t, id)}
                          >
                            <Star fill={saved ? "currentColor" : "none"} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {!total && (
              <div className="tp-empty">
                <ListFilter />
                <b>
                  {query
                    ? "没有找到匹配项"
                    : tab === "stars"
                      ? "还没有收藏"
                      : "这里还没有知识点"}
                </b>
                <p>
                  {query
                    ? "试试更短的关键词，或把它添加为自定义知识点。"
                    : tab === "stars"
                      ? "点击知识点旁的星标即可收藏。"
                      : boardMode
                        ? "生成题目后，知识点将自动收录在这里。"
                        : "在当前学段和学科下添加自己的教学内容。"}
                </p>
                {query || tab === "custom" ? (
                  <button
                    className="soft"
                    onClick={() => openEditor("", query.trim().slice(0, 20))}
                  >
                    <Plus />
                    添加知识点
                  </button>
                ) : (
                  <button className="soft" onClick={() => navigate("catalog")}>
                    浏览学科目录
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className={"tp-settings" + (mobile ? " tp-shown" : "")}>
          <div className="tp-setting-title">
            <SlidersHorizontal />
            <h3>出题设置</h3>
            <small>
              {stage} · {subject}
            </small>
          </div>
          <div className="tp-config">
            {source && (
              <details>
                <summary>查看母题</summary>
                <p>
                  <MathText text={source} />
                </p>
              </details>
            )}
            <div className="tp-label">
              <b>
                已选知识点 <span>{selected.length} / 5</span>
              </b>
              {!!selected.length && (
                <button
                  onClick={() => exam({ topics: selected, stage, subject })}
                >
                  按考点组卷
                </button>
              )}
              {selected.length > 0 && (
                <button
                  onClick={() => {
                    pick([]);
                    warn("");
                  }}
                >
                  清空
                </button>
              )}
            </div>
            <div className="tp-picked-list">
              {selected.length ? (
                selected.map((t) => (
                  <button
                    key={t}
                    aria-label={"移除" + t}
                    onClick={() => {
                      pick(selected.filter((x) => x !== t));
                      warn("");
                    }}
                  >
                    {t}
                    <X />
                  </button>
                ))
              ) : (
                <span>从目录中选择，可跨章节多选</span>
              )}
            </div>
            <div className="tp-label">
              <b>出题方式</b>
            </div>
            <div className="tp-options">
              <button
                disabled={!!source}
                aria-pressed={!together}
                onClick={() => mode(false)}
              >
                <CircleCheck />
                逐点出题
              </button>
              <button
                disabled={!canCombine}
                aria-pressed={together}
                onClick={() => mode(true)}
              >
                <Network />
                融合出题
              </button>
            </div>
            <div className="tp-description">
              {source
                ? "结合母题与已选知识点，生成 1 道综合题。"
                : together
                  ? "融合全部已选知识点，生成 1 道综合题。"
                  : canCombine
                    ? "每个知识点至少分配 1 道题。"
                    : "选中两个及以上知识点即可融合出题。"}
            </div>
            <div className="tp-pair">
              <label>
                题型
                <Select
                  aria-label="题型"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                >
                  {formats.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Select>
              </label>
              <label>
                教学目标
                <Select
                  aria-label="教学目标"
                  value={goal}
                  onChange={(e) => objective(e.target.value)}
                >
                  {[
                    "不限",
                    "概念理解",
                    "巩固练习",
                    "易错辨析",
                    "实际应用",
                    "综合迁移",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Select>
              </label>
            </div>
            <div className="tp-label">
              <b>难度</b>
            </div>
            <div className="tp-options">
              {["基础", "适中", "提高"].map((v) => (
                <button
                  key={v}
                  aria-pressed={level === v}
                  onClick={() => difficulty(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="tp-label">
              <b>出题数量</b>
              <div className="tp-count">
                <button
                  aria-label="减少题目"
                  disabled={together || qty <= minimum}
                  onClick={() => number(qty - 1)}
                >
                  <Minus />
                </button>
                {qty}
                <button
                  aria-label="增加题目"
                  disabled={together || qty >= 5}
                  onClick={() => number(qty + 1)}
                >
                  <Plus />
                </button>
              </div>
            </div>
            <FigureSwitch
              hint={imageHint}
              value={illustrate}
              set={setIllustrate}
            />
            <div className="tp-label">
              <b>
                补充要求 <small>选填</small>
              </b>
            </div>
            <textarea
              maxLength={180}
              placeholder="例如，结合生活情境，给出分步解析"
              aria-label="补充要求"
              value={note}
              onChange={(e) => describe(e.target.value)}
            />
          </div>
          <div className="tp-submit">
            {error && (
              <div className="tp-alert" role="alert">
                {error}
              </div>
            )}
            <button
              aria-label="生成题目"
              className="primary"
              disabled={busy || !selected.length}
              onClick={submit}
            >
              {busy ? <LoaderCircle className="spin" /> : <Sparkles />}
              {busy ? "正在生成题目…" : "生成题目"}
              {!busy && selected.length > 0 && <span>· {qty} 道</span>}
            </button>
          </div>
        </div>
      </div>
      {editor !== null && (
        <div
          className="tp-cover"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              edit(null);
              warn("");
            }
          }}
          role="dialog"
          aria-label="管理自定义知识点"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) edit(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <div className="tp-heading">
              <h3>{editor ? "编辑" : "新建"}知识点</h3>
              <div className="tp-spacer" />
              <button
                type="button"
                aria-label="关闭编辑"
                onClick={() => {
                  edit(null);
                  warn("");
                }}
              >
                <X />
              </button>
            </div>
            <p>
              {stage} · {subject} · 自定义
            </p>
            <input
              aria-label="知识点名称"
              value={input}
              maxLength={20}
              placeholder="知识点名称，最多 20 字"
              autoFocus
              onChange={(e) => {
                type(e.target.value);
                warn("");
              }}
            />
            {alert && (
              <div className="tp-alert" role="alert">
                {alert}
              </div>
            )}
            <div className="tp-form-controls">
              {editor && (
                <button
                  type="button"
                  className="danger"
                  onClick={async () => {
                    if (await ask("删除此自定义知识点？已有题卡将保留原标签。"))
                      modify(editor, "");
                  }}
                >
                  <Trash2 />
                  删除
                </button>
              )}
              <div className="tp-spacer" />
              <button
                type="button"
                onClick={() => {
                  edit(null);
                  warn("");
                }}
              >
                取消
              </button>
              <button type="submit" className="primary">
                {editor ? "保存" : "添加"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
