import { auditBatch, type ReviewOptions } from "./audit";
import {
  drawNeeded,
  needsDrawing,
  type DrawingProgress,
  type AutoDrawing,
} from "./autoDrawing";
import { api } from "./api";
import { useRef, useState, useEffect } from "react";
import { LoaderCircle, Sparkles, TriangleAlert, Check } from "lucide-react";
import { ask } from "./Controls";
import { cardsFor, uid, type Question, type Item, type Page } from "./board";
import { autoFigure } from "./figures";
import { QuestionBody } from "./QuestionBody";

type Job = {
  review?: ReviewOptions;
  subject: string;
  count: number;
  topics?: string[];
  parent?: string;
  illustrate?: boolean;
  picture?: string;
  auto?: AutoDrawing;
  input?: object;
  offline?: Question[];
  normalize: (q: Question, i: number) => Question;
  done?: (qs: Question[]) => void;
};
export type StartJob = (job: Job) => void;
export type Batch = {
  page: string;
  nodes: Item[];
  completed: number;
  drawing?: DrawingProgress;
  error?: string;
  cancel: () => void;
  retry: () => void;
  keep: () => void;
};
async function request(
  input: object,
  stream: boolean,
  signal: AbortSignal,
  preview: (qs: Question[]) => void,
): Promise<Question[]> {
  const res = await fetch("/api/generate-stream", {
    method: "POST",
    headers: { "X-EduCanvas": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, stream }),
    signal,
  });
  if (!res.ok || !res.body)
    throw Error((await res.json()).error || "无法生成题目");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw Error("生成中断，未收到完整题目");
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.error) throw Error(event.error);
        if (event.questions) return event.questions;
        if (event.preview) preview(event.preview);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Keep drafts outside the saved workspace, including undo/redo, captures and the exam.
export function useGeneration(
  page: Page,
  begin: (ids: string[], topics: boolean) => void,
  commit: (qs: Question[], parent: string | undefined, nodes: Item[]) => void,
  notice: (s: string) => void,
) {
  const [batch, set] = useState<Batch>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const start: StartJob = (job) => {
    if (active.current) return notice("请先处理白板上的出题任务");
    const ids = Array.from({ length: job.count }, () => uid());
    const empty = ids.map((id) => ({
      id,
      subject: job.subject,
      stem: "",
      answer: "",
      solution: "",
      tag: "",
      topics: job.topics || [],
      requestedTopics: job.topics || [],
    }));
    let sourceURL = "";
    const slots = cardsFor(page.items, empty, job.parent);
    const prepare = (raw: Question[]) =>
      raw.slice(0, ids.length).map((q, i) => ({
        ...job.normalize(q, i),
        id: ids[i],
        figure: sourceURL
          ? { type: "upload" as const, url: sourceURL }
          : job.illustrate === false
            ? undefined
            : autoFigure(q.stem, q.figure),
      }));
    const layout = (questions: Question[]) =>
      cardsFor(
        page.items,
        [...questions, ...empty.slice(questions.length)],
        job.parent,
      ).map((n, i) => ({
        ...n,
        id: slots[i].id,
        parent: i ? slots[0].id : n.parent,
      }));
    async function run(stream: boolean) {
      const controller = new AbortController();
      active.current = controller;
      let ready: Question[] = [];
      let drawing: DrawingProgress | undefined;
      function cancel() {
        if (active.current !== controller) return;
        if (drawing) {
          save(ready);
          controller.abort();
          return;
        }
        controller.abort();
        active.current = null;
        set(undefined);
      }
      function save(qs: Question[]) {
        if (active.current !== controller || controller.signal.aborted) return;
        active.current = null;
        set(undefined);
        commit(qs, job.parent, slots);
        job.done?.(qs);
        if (qs.length < job.count)
          notice(
            "收到 " +
              qs.length +
              " / " +
              job.count +
              " 道有效题目，请核对后入库",
          );
      }
      function show(error?: string) {
        if (controller.signal.aborted) return;
        set({
          page: page.id,
          nodes: layout(ready),
          completed: ready.length,
          drawing,
          error,
          cancel,
          keep: () => save(ready),
          retry: async () => {
            if (drawing && job.auto) {
              if (
                (await ask(
                  "仅重试失败的配图？已生成的题目和图片会保留。" +
                    job.auto.notice,
                )) &&
                active.current === controller
              )
                void images();
              return;
            }
            if (
              (await ask(
                "用普通模式重新请求本批题目？先前的预览会清除，模型服务可能再次计费。",
              )) &&
              active.current === controller
            )
              void run(false);
          },
        });
      }
      async function images() {
        if (job.auto) {
          try {
            await drawNeeded(ready, job.auto, controller.signal, (progress) => {
              drawing = progress;
              show();
            });
          } catch (e) {
            if (controller.signal.aborted) return;
            show((e as Error).message);
            return;
          }
          if (controller.signal.aborted) return;
          const missed = ready.filter(needsDrawing);
          if (missed.length) {
            show(
              missed.length + " 张图未完成。" + (missed[0].imageIssue || ""),
            );
            return;
          }
        }
        if (job.review?.enabled) {
          await auditBatch(ready, job.review, controller.signal, (index) => {
            drawing = {
              step: "AI 复核",
              index,
              current: index + 1,
              total: ready.length,
            };
            show();
          });
          controller.signal.throwIfAborted();
        }
        save(ready);
      }
      show();
      begin(
        slots.map((n) => n.id),
        !!job.topics,
      );
      try {
        if (job.offline)
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        if (controller.signal.aborted) return;
        if (job.picture && !sourceURL) {
          const blob = await (
            await fetch(job.picture, { signal: controller.signal })
          ).blob();
          sourceURL = (await api("images", "POST", blob, controller.signal))
            .url;
        }
        const raw =
          job.offline ||
          (await request(
            {
              ...job.input,
              illustrate: job.illustrate,
              autoImages: !!job.auto,
            },
            stream,
            controller.signal,
            (qs) => {
              ready = prepare(qs);
              show();
            },
          ));
        if (!raw.length) throw Error("没有生成可用题目，请调整要求");
        ready = prepare(raw);
        await images();
      } catch (e) {
        if (controller.signal.aborted) return;
        const msg = (e as Error).message;
        show(msg);
        notice(msg);
      }
    }
    void run(true);
  };
  return { batch, start };
}

export function PendingNodes({ batch: b }: { batch: Batch }) {
  const count = b.nodes.length - 1,
    reviewing = b.drawing?.step === "AI 复核";
  return (
    <>
      {b.nodes.map((item, i) => {
        const ready = i > 0 && i <= b.completed;
        return (
          <section
            key={item.id}
            data-slot={item.id}
            className={
              "board-node pending-node " +
              (!i ? "job-summary" : ready ? "filled" : "skeleton") +
              (b.error ? " failed" : "")
            }
            style={{
              left: item.x,
              top: item.y,
              width: item.w,
              minHeight: item.h,
            }}
          >
            {!i ? (
              <>
                <strong>
                  {b.error ? <TriangleAlert /> : <Sparkles />}
                  {b.drawing
                    ? b.error
                      ? "配图未完成"
                      : reviewing
                        ? "正在 AI 复核"
                        : "正在配图"
                    : b.error
                      ? "生成中断"
                      : item.text + " · 出题中"}
                </strong>
                <div className="job-status" role="status">
                  {b.drawing
                    ? "已出 " +
                      b.completed +
                      (reviewing ? " 题 · 复核 " : " 题 · 配图 ") +
                      b.drawing.current +
                      " / " +
                      b.drawing.total
                    : "已返回 " + b.completed + " / " + count + " 题"}
                </div>
                <progress
                  max={b.drawing?.total || count}
                  value={b.drawing?.current || b.completed}
                />
                {b.error ? (
                  <>
                    <div className="job-error">{b.error}</div>
                    <div className="job-actions">
                      <button onClick={b.retry}>
                        {b.drawing ? "重试配图" : "重新生成"}
                      </button>
                      {!!b.completed && (
                        <button onClick={b.keep}>
                          {b.drawing ? "保留题目" : "保留已返回"}
                        </button>
                      )}
                    </div>
                    {!b.drawing && <button onClick={b.cancel}>关闭</button>}
                  </>
                ) : (
                  <div className="job-tags">{item.topics?.join(" · ")}</div>
                )}
              </>
            ) : (
              <>
                <div className="job-head">
                  <strong>
                    {ready ? (
                      <>
                        <Check />
                        已返回
                      </>
                    ) : b.error ? (
                      "未完成"
                    ) : (
                      "生成中"
                    )}
                  </strong>
                  第 {i} 题
                </div>
                {ready ? (
                  <QuestionBody q={item.q!} />
                ) : (
                  <div className="job-lines">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                )}
                <div className="job-foot">
                  {(!ready || b.drawing?.index === i - 1) && !b.error && (
                    <LoaderCircle className="spin" />
                  )}
                  {b.drawing && ready
                    ? reviewing
                      ? item.q?.audit
                        ? "已复核"
                        : b.drawing.index === i - 1
                          ? "AI 复核中…"
                          : "等待复核"
                      : item.q?.imageIssue
                        ? "配图失败"
                        : item.q?.figure
                          ? "配图完成"
                          : !needsDrawing(item.q!)
                            ? "无需配图"
                            : b.drawing.index === i - 1
                              ? b.drawing.step + "…"
                              : "等待配图"
                    : ready
                      ? b.error
                        ? "可保留这道题"
                        : "等待其余题目"
                      : b.error
                        ? "未收到完整题目"
                        : "正在生成第 " + i + " / " + count + " 题…"}
                  {!b.error && (
                    <button
                      onClick={b.cancel}
                      data-hint={
                        b.drawing
                          ? "停止后保留已出的题和图片"
                          : "取消整批，已发送的请求仍可能计费"
                      }
                    >
                      {b.drawing
                        ? reviewing
                          ? "停止复核"
                          : "停止配图"
                        : "取消" + (count > 1 ? "整批" : "")}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
