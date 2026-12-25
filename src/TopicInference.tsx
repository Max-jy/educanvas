import { ask } from "./Controls";
import { useState } from "react";
import { api } from "./Assistant";
import { syncTopics, topicsFor, type Question, type Workspace } from "./board";
import { catalogue } from "./topicCatalog";
import type { ModelInfo } from "./ModelSettings";

function match(q: Question) {
  const candidates = Object.values(catalogue).flatMap((stage) =>
    (stage[q.subject || "数学"] || []).flatMap((ch) => ch.points),
  );
  return [
    ...new Set([
      ...candidates.filter((t) => q.stem.includes(t)),
      ...topicsFor(q),
    ]),
  ].slice(0, 3);
}
export function TopicInference({
  doc,
  models,
  patch,
}: {
  doc: Workspace;
  models: ModelInfo;
  patch: (v: Partial<Workspace>) => void;
}) {
  const [suggest, set] = useState<Record<string, string> | null>(null),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const pending = [
    ...new Map(
      doc.pages
        .find((p) => p.id === doc.active)
        ?.items.flatMap((i) =>
          i.q && !i.q.topics?.length ? [[i.q.id, i.q] as const] : [],
        ),
    ).values(),
  ];
  const [start, offset] = useState(0);
  const batch = pending.slice(start, start + 5);
  if (!pending.length) return null;
  async function fill(ai: boolean) {
    if (
      ai &&
      models.ai.active !== "cpu" &&
      !(await ask(
        "将向 " +
          models.provider +
          " 的 " +
          models.model +
          " 发送 " +
          batch.length +
          " 道题干以识别知识点，可能产生费用。继续吗？",
      ))
    )
      return;
    wait(true);
    warn("");
    try {
      const data: string[][] = ai
        ? await api("classify", "POST", {
            revision: models.ai.revision,
            stems: batch.map((q) => q.stem.slice(0, 500)),
          })
        : batch.map(match);
      set(Object.fromEntries(batch.map((q, i) => [q.id, data[i].join("，")])));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function confirmTags() {
    const update = (q: Question) => {
      const tags = [
        ...new Set(
          (suggest?.[q.id] || "")
            .split(/[,，、]+/)
            .map((t) => t.trim().slice(0, 24))
            .filter(Boolean),
        ),
      ].slice(0, 5);
      return tags.length
        ? { ...q, topics: tags, requestedTopics: undefined }
        : q;
    };
    patch({
      pages: doc.pages.map((p) => ({
        ...p,
        items: syncTopics(
          p.items.map((i) => (i.q ? { ...i, q: update(i.q) } : i)),
        ),
      })),
      history: doc.history.map(update),
      bank: doc.bank.map(update),
    });
    offset(0);
    set(null);
  }
  return (
    <div className="tp-infer">
      <div className="between">
        <b>本页 {pending.length} 道题待补全知识点</b>
        <div>
          <button disabled={busy} onClick={() => fill(false)}>
            目录匹配
          </button>
          {models.model && (
            <button disabled={busy} className="soft" onClick={() => fill(true)}>
              {busy ? "识别中…" : "AI 识别"}
            </button>
          )}
        </div>
      </div>
      {pending.length > 5 && (
        <div>
          第 {start + 1} 至 {start + batch.length} 题
          <button
            disabled={busy}
            onClick={() => {
              set(null);
              warn("");
              offset(start + 5 >= pending.length ? 0 : start + 5);
            }}
          >
            {start + 5 >= pending.length ? "回到首批" : "下一批"}
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {suggest && (
        <>
          <p>每批最多 5 题。多个知识点用逗号分隔，留空跳过。</p>
          {batch.map((q) => (
            <label key={q.id}>
              {q.stem.slice(0, 65)}
              <input
                aria-label={"知识点 " + q.id}
                value={suggest[q.id] || ""}
                onChange={(e) => set({ ...suggest, [q.id]: e.target.value })}
              />
            </label>
          ))}
          <button onClick={() => set(null)}>取消</button>
          <button className="primary" onClick={confirmTags}>
            确认补全
          </button>
        </>
      )}
    </div>
  );
}
