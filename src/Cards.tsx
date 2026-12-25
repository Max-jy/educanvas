import { Review } from "./Review";
import { needsDrawing } from "./autoDrawing";
import { DrawButton } from "./Illustrator";
import { QuestionBody, FigureEditor } from "./QuestionBody";
export { QuestionBody } from "./QuestionBody";
import { PendingNodes, type Batch } from "./Generation";
import { ask, Select } from "./Controls";
import { MathText } from "./MathText";
import { useState } from "react";
import {
  BookPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Network,
  Pencil,
  Plus,
  ScanSearch,
  Sparkles,
  Trash2,
  GripHorizontal,
  TriangleAlert,
  FileCheck2,
  Focus,
  FlaskConical,
} from "lucide-react";
import { checks, topicsFor, questionText, syncTopics } from "./board";
import type { Item, Question, Workspace } from "./board";
import "./cards.css";
export type CardActions = {
  batch?: Batch;
  topicStart: (
    tags?: string[],
    from?: Item,
    subject?: string,
    stage?: string,
  ) => void;
  bank: Question[];
  paper: string[];
  focus?: { ids: string[] };
  applyPicture: (q: Question) => void;
  approve: (q: Question) => void;
  amend: (q: Question) => void;
  togglePaper: (q: Question) => void;
  derive: (source: Item, text: string) => void;
};
type Layer = CardActions & {
  list: Item[];
  shown: Item[];
  show: boolean;
  tool: string;
  ox: number;
  oy: number;
  z: number;
  preview: (list?: Item[]) => void;
  edit: (list: Item[]) => void;
  zoom: (k: number, x: number, y: number) => void;
};
function Node({ node: i, p }: { node: Item; p: Layer }) {
  const [expanded, reveal] = useState(false);
  const [drag, move] = useState<{ x: number; y: number; id: number }>();
  const q = i.q,
    reviewed = !!q && p.bank.some((b) => b.id === q.id),
    rank = q ? p.paper.indexOf(q.id) : -1;
  const siblings = p.list.filter((n) => n.parent === i.id && n.q);
  const rm = async () => {
    if (
      !(await ask(
        q
          ? "从本页移除此题卡？已存入题库的内容会保留。"
          : "从本页移除此知识点分组和下方题卡？题库中的内容会保留。",
      ))
    )
      return;
    const ids = new Set([i.id]);
    if (!q) for (const n of siblings) ids.add(n.id);
    const lonely =
      q && p.list.filter((r) => r.parent === i.parent && r.q).length === 1;
    if (lonely && i.parent) ids.add(i.parent);
    p.edit(
      syncTopics(
        p.list
          .filter((n) => !ids.has(n.id))
          .map((n) =>
            n.parent && ids.has(n.parent) ? { ...n, parent: undefined } : n,
          ),
      ),
    );
  };
  const grab = (e: React.PointerEvent) => {
    if (
      e.button !== 0 ||
      (e.target as HTMLElement).closest("button,input,label,.q-answer")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    move({ x: e.clientX, y: e.clientY, id: e.pointerId });
  };
  const shift = (e: React.PointerEvent) => {
    const dx = (e.clientX - drag!.x) / p.z,
      dy = (e.clientY - drag!.y) / p.z;
    return p.list.map((n) =>
      n.id === i.id ? { ...n, x: n.x + dx, y: n.y + dy } : n,
    );
  };
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== drag?.id) return;
    if (
      e.type !== "pointercancel" &&
      Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3
    )
      p.edit(shift(e));
    p.preview();
    move(undefined);
  };
  const issues = q && !p.show && !reviewed ? checks(q) : [];
  const tags = q ? topicsFor(q) : i.topics || [];
  return (
    <section
      data-node={i.id}
      className={
        "board-node " +
        (q ? "task-node" : "group-node") +
        (expanded ? " raised" : "") +
        (drag ? " dragging" : "")
      }
      style={{ width: i.w, left: i.x, top: i.y, minHeight: i.h }}
      onPointerDown={grab}
      onPointerMove={(e) => {
        if (e.pointerId === drag?.id) p.preview(shift(e));
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onWheel={(e) => {
        if ((e.target as HTMLElement).closest(".q-answer")) return;
        const parent = e.currentTarget.closest("main")!.getBoundingClientRect();
        p.zoom(
          e.deltaY > 0 ? 0.91 : 1.1,
          e.clientX - parent.left,
          e.clientY - parent.top,
        );
      }}
    >
      {q ? (
        <>
          <div className="node-head">
            <span className="serial">{i.n}</span>
            <b>{q.format || "练习题"}</b>
            <span className="q-level">
              {q.tag.split(" · ")[1] || q.subject}
            </span>
            <GripHorizontal className="grip" />
            {!p.show && (
              <>
                {issues.length > 0 && (
                  <button
                    onClick={() => reveal(true)}
                    data-hint={issues.join(" ")}
                    className="flag"
                  >
                    <TriangleAlert />
                    {issues.length}
                  </button>
                )}
                {rank >= 0 && <span className="in-paper">卷 {rank + 1}</span>}
                <span className={reviewed ? "approved" : "pending"}>
                  {reviewed
                    ? "已核对"
                    : q.figure?.type === "upload" &&
                        q.figure.draft &&
                        !q.figure.draft.checked
                      ? "待核图"
                      : needsDrawing(q)
                        ? "缺配图"
                        : "待核对"}
                </span>
              </>
            )}
          </div>
          {(!!tags.length || !p.show) && (
            <div className="tag-row">
              {tags.map((t) => (
                <button
                  aria-label={"围绕「" + t + "」出题"}
                  disabled={p.show}
                  key={t}
                  data-hint={"围绕「" + t + "」出题"}
                  onClick={() =>
                    p.topicStart([t], undefined, q.subject, q.stage)
                  }
                >
                  {t}
                </button>
              ))}
              {!p.show && (
                <button
                  aria-label="结合本题和其他知识点出题"
                  className="fusion"
                  data-hint="结合本题和其他知识点出题"
                  onClick={() => p.topicStart([], i)}
                >
                  <Plus />
                  融合出题
                </button>
              )}
            </div>
          )}
          <QuestionBody q={q} />
          {(!p.show || reviewed) && (
            <button
              className="answer-bar"
              aria-expanded={expanded}
              onClick={() => reveal(!expanded)}
            >
              {expanded ? <ChevronDown /> : <ChevronRight />}
              {p.show ? "揭示答案" : "答案与解析"}
            </button>
          )}
          {expanded && (!p.show || reviewed) && (
            <div className="q-answer">
              {issues.map((issue) => (
                <div className="issue" key={issue}>
                  {issue}
                </div>
              ))}
              <b>
                <MathText text={q.answer} />
              </b>
              <div>
                <MathText text={q.solution} />
              </div>
            </div>
          )}
          {!p.show && (
            <div className="node-tools">
              <button
                className={reviewed ? "verified" : "verify"}
                onClick={() => (issues.length ? p.amend(q) : p.approve(q))}
              >
                {reviewed ? <Check /> : <span />}
                {reviewed ? "已核对入库" : "核对入库"}
              </button>
              <button
                className={rank >= 0 ? "verified" : ""}
                data-hint={rank >= 0 ? "从试卷移除" : "加入试卷"}
                onClick={() => (issues.length ? p.amend(q) : p.togglePaper(q))}
              >
                {rank >= 0 ? <FileCheck2 /> : <BookPlus />}
                {rank >= 0 ? "已组卷" : "组卷"}
              </button>
              <button
                className="derive"
                data-hint="基于本题继续出题"
                onClick={() => p.derive(i, questionText(q))}
              >
                <Sparkles />
                变式
              </button>
              <DrawButton
                direct
                question={q}
                apply={(figure) => p.applyPicture({ ...q, figure })}
              />
              <button
                aria-label="编辑题卡"
                data-hint="编辑题卡"
                onClick={() => p.amend(q)}
              >
                <Pencil />
              </button>
              <button aria-label="移除题卡" data-hint="移除题卡" onClick={rm}>
                <Trash2 />
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="node-head">
            <Network />
            <b>{i.text} · 知识点</b>
            <span className="q-total">{siblings.length} 题</span>
          </div>
          <div className="topic-tags">
            {tags.length ? (
              tags.map((t) => (
                <button
                  disabled={p.show}
                  key={t}
                  onClick={() =>
                    p.topicStart([t], i, undefined, siblings[0]?.q?.stage)
                  }
                >
                  {t}
                </button>
              ))
            ) : (
              <span>综合练习</span>
            )}
          </div>
          <div className="group-tools">
            <button
              onClick={() =>
                p.edit(
                  p.list.map((n) =>
                    n.id === i.id ? { ...n, folded: !n.folded } : n,
                  ),
                )
              }
            >
              {i.folded ? <ChevronRight /> : <ChevronDown />}
              {i.folded ? "展开" : "收起"}
            </button>
            {!p.show && (
              <>
                <button
                  aria-label="按这些知识点出题"
                  data-hint="按这些知识点出题"
                  onClick={() =>
                    p.topicStart(tags, i, undefined, siblings[0]?.q?.stage)
                  }
                >
                  <Plus />
                  出题
                </button>
                <button aria-label="移除分组" data-hint="移除分组" onClick={rm}>
                  <Trash2 />
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
export function CardLayer(p: Layer) {
  return (
    <div
      className={
        "card-world " + (["crop", "hand"].includes(p.tool) ? "pass" : "")
      }
      style={{
        transform:
          "translate(" + p.ox + "px," + p.oy + "px) scale(" + p.z + ")",
      }}
    >
      {p.batch && <PendingNodes batch={p.batch} />}
      {p.shown
        .filter((i) => i.type === "topic" || i.type === "question")
        .map((i) => (
          <Node key={i.id + String(p.show)} node={i} p={p} />
        ))}
    </div>
  );
}
export const formats = ["自动题型", "单选题", "填空题", "计算题", "简答题"];
export const subjects = [
  "自动学科",
  "数学",
  "物理",
  "化学",
  "语文",
  "英语",
  "生物",
  "科学",
  "历史",
  "地理",
  "其他",
];
export function Editor({
  q,
  save,
}: {
  q: Question;
  save: (q: Question) => void;
}) {
  const [loading, uploading] = useState(false);
  const [draft, set] = useState(q);
  const [tags, tag] = useState(topicsFor(q).join("，"));
  const valid = [
    draft.stem,
    draft.answer,
    draft.solution,
    ...(draft.choices || []),
  ].every((s) => s.trim());
  return (
    <div className="question-editor">
      <Review q={draft} apply={(patch) => set({ ...draft, ...patch })} />
      <div className="row">
        <Select
          aria-label="学科"
          value={draft.subject || "自动学科"}
          onChange={(e) => set({ ...draft, subject: e.target.value })}
        >
          {subjects.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
        <Select
          aria-label="题型"
          value={draft.format || "自动题型"}
          onChange={(e) =>
            set({
              ...draft,
              format: e.target.value,
              choices: /单选|多选/.test(e.target.value)
                ? draft.choices || ["", "", "", ""]
                : undefined,
            })
          }
        >
          {[...formats, "多选题", "判断题", "解答题", "材料题"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </div>
      <label>
        知识点
        <input
          placeholder="多个知识点用逗号分隔"
          value={tags}
          onChange={(e) => tag(e.target.value)}
        />
      </label>
      <label>
        题干
        <textarea
          value={draft.stem}
          onChange={(e) => set({ ...draft, stem: e.target.value })}
        />
      </label>
      <FigureEditor
        q={draft}
        set={(figure) => set((old) => ({ ...old, figure }))}
        busy={uploading}
      />
      {draft.choices?.map((v, i) => (
        <label key={i}>
          选项 {"ABCD"[i]}
          <input
            value={v}
            onChange={(e) =>
              set({
                ...draft,
                choices: draft.choices?.map((a, j) =>
                  j === i ? e.target.value : a,
                ),
              })
            }
          />
        </label>
      ))}
      <label>
        答案
        <input
          value={draft.answer}
          onChange={(e) => set({ ...draft, answer: e.target.value })}
        />
      </label>
      <label>
        解析
        <textarea
          value={draft.solution}
          onChange={(e) => set({ ...draft, solution: e.target.value })}
        />
      </label>
      <div className="math-draft">
        <small>试题预览</small>
        <MathText
          text={[
            draft.stem,
            ...(draft.choices || []).map((v, i) => "ABCD"[i] + ". " + v),
            draft.answer,
            draft.solution,
          ].join("\n")}
        />
      </div>
      <button
        disabled={!valid || loading}
        className="primary"
        onClick={() =>
          save({
            ...draft,
            requestedTopics:
              tags === topicsFor(q).join("，") ? q.requestedTopics : undefined,
            topics: [
              ...new Set(
                tags
                  .split(/[,，、\n]+/)
                  .map((t) => t.trim().slice(0, 18))
                  .filter(Boolean),
              ),
            ].slice(0, 5),
          })
        }
      >
        <Check />
        确认核对并保存
      </button>
    </div>
  );
}
export function Research({
  doc,
  jump,
  example,
  inference,
  use,
}: {
  doc: Workspace;
  jump: (page: number, item: Item) => void;
  example: () => void;
  inference: React.ReactNode;
  use: (text: string, subject?: string, stage?: string) => void;
}) {
  const [tag, filter] = useState(""),
    [todo, pending] = useState(false);
  const rows = doc.pages.flatMap((page, idx) =>
    page.items
      .filter((i) => i.q)
      .map((i) => ({
        idx,
        i,
        q: i.q!,
        ok: doc.bank.some((b) => b.id === i.q?.id),
      })),
  );
  const tags = [...new Set(rows.flatMap((r) => topicsFor(r.q)))];
  const visible = rows.filter(
    (r) => (!todo || !r.ok) && (!tag || topicsFor(r.q).includes(tag)),
  );
  return (
    <div className="research">
      <div className="between">
        <span>
          共 {doc.pages.length} 页 · {rows.length} 张题卡
        </span>
        <button className="soft" onClick={example}>
          <FlaskConical />
          打开物理示例
        </button>
      </div>
      {inference}
      <h4>按知识点筛选</h4>
      <div className="row filters">
        <button className={!tag ? "active" : ""} onClick={() => filter("")}>
          全部
        </button>
        {tags.map((t) => (
          <button
            key={t}
            className={tag === t ? "active" : ""}
            onClick={() => filter(t)}
          >
            {t} · {rows.filter((r) => topicsFor(r.q).includes(t)).length}
          </button>
        ))}
      </div>
      <div className="between">
        <button className={todo ? "active" : ""} onClick={() => pending(!todo)}>
          <ScanSearch />
          仅待核对 · {rows.filter((r) => !r.ok).length}
        </button>
        {tag && (
          <button
            className="link"
            onClick={() => use(tag, visible[0]?.q.subject, visible[0]?.q.stage)}
          >
            <Sparkles />
            围绕此知识点出题
          </button>
        )}
      </div>
      {visible.map(({ i, idx, q, ok }) => (
        <button
          className="research-row"
          key={i.id}
          onClick={() => jump(idx, i)}
        >
          <span>
            第 {idx + 1} 页 · {q.format || "练习题"} ·{" "}
            {ok ? "已核对" : "待核对"}
          </span>
          <b>
            <MathText text={q.stem} />
          </b>
          <Focus />
        </button>
      ))}
      {!visible.length && (
        <p>
          {rows.length
            ? "当前筛选下没有题卡。"
            : "用出题助手生成题目，或从历史记录上板，即可在这里按知识点查看。物理示例会在新页打开。"}
        </p>
      )}
    </div>
  );
}
