import { Review } from "./Review";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ImagePlus,
  FileUp,
  PenLine,
  ClipboardPaste,
  Plus,
  Trash2,
  ScanText,
  Crop,
  BookPlus,
  Eye,
  Edit3,
  LoaderCircle,
  Check,
  FolderOpen,
} from "lucide-react";
import { Select, ask } from "./Controls";
import { api } from "./api";
import {
  newQuestion,
  splitQuestions,
  readFile,
  cropFigure,
  type SourcePage,
} from "./ingest";
import { subjects, QuestionBody } from "./Cards";
import { FigureEditor } from "./QuestionBody";
import { checks, type Question } from "./board";
import type { ModelInfo } from "./ModelSettings";
import { MathText } from "./MathText";
import "./studio.css";

export function Intake({
  models,
  bank,
  close,
  save,
}: {
  models: ModelInfo;
  bank: Question[];
  close: () => void;
  save: (qs: Question[], show: boolean) => void;
}) {
  const [drafts, store] = useState<Question[]>([newQuestion()]),
    [idx, choose] = useState(0),
    [pages, load] = useState<SourcePage[]>([]),
    [pos, jump] = useState(0);
  const [raw, write] = useState(""),
    [range, setRange] = useState(""),
    [error, warn] = useState(""),
    [busy, working] = useState(""),
    [upload, uploading] = useState(false);
  const [tab, view] = useState("手动录入"),
    [showImage, show] = useState(true),
    [preview, peek] = useState(false),
    [engine, select] = useState("ocr");
  const [box, mark] = useState<number[]>(),
    anchor = useRef<number[] | undefined>(undefined),
    img = useRef<HTMLImageElement>(null),
    input = useRef<HTMLInputElement>(null),
    ctrl = useRef<AbortController | null>(null);
  const q = drafts[idx],
    current = pages[pos],
    remote = models.model && models.ai.active !== "cpu";
  const update = (patch: Partial<Question>) =>
    store((ds) => ds.map((d) => (d.id === q.id ? { ...d, ...patch } : d)));
  const change = (i: number) => {
    choose(i);
    warn("");
    peek(false);
  };
  function push(list: Question[]) {
    const keep = drafts.filter(
      (d) =>
        d.stem ||
        d.answer ||
        d.solution ||
        d.figure ||
        d.choices?.some(Boolean),
    );
    store([...keep, ...list]);
    change(keep.length);
  }
  async function leave() {
    if (
      (drafts.some(
        (d) =>
          d.stem ||
          d.answer ||
          d.figure ||
          d.solution ||
          d.choices?.some(Boolean),
      ) ||
        raw ||
        pages.length) &&
      !(await ask("退出将清除尚未入库的录入草稿，确认退出？"))
    )
      return;
    ctrl.current?.abort();
    close();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector(".ui-dialog,.ui-popup,.im-cover")
      )
        void leave();
    };
    const paste = (e: ClipboardEvent) => {
      if (document.querySelector(".im-cover")) return;
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length && !busy) {
        e.preventDefault();
        void filesIn(files);
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  });
  useEffect(() => () => ctrl.current?.abort(), []);
  async function filesIn(files: File[]) {
    if (!files.length || busy) return;
    if (files.length > 20) return warn("一次最多选择 20 个文件。");
    if (
      (pages.length || raw) &&
      !(await ask(
        "重新载入文件会替换左侧原件和文字，右侧草稿会保留。是否继续？",
      ))
    )
      return;
    const a = new AbortController();
    ctrl.current = a;
    warn("");
    working("读取本地文件");
    try {
      const all: SourcePage[] = [];
      for (const f of files) {
        a.signal.throwIfAborted();
        all.push(...(await readFile(f, range, a.signal, working)));
        if (all.length > 40) throw Error("本次页数较多，请分批载入。");
      }
      a.signal.throwIfAborted();
      view("文件识别");
      load(all);
      jump(0);
      mark(undefined);
      const text = all
        .map((p) => p.text)
        .filter(Boolean)
        .join("\n");
      write(text);
      show(!text);
    } catch (e) {
      if (!a.signal.aborted) warn((e as Error).message);
    } finally {
      working("");
      ctrl.current = null;
    }
  }
  async function recognize(all: boolean) {
    const targets = (all ? pages : [current]).filter((p) => p?.image);
    if (!targets.length) return;
    if (
      engine === "transcribe" &&
      !(await ask(
        "将向 " +
          models.provider +
          " 的 " +
          (models.ai.profiles.find((p) => p.id === models.ai.active)?.vision ||
            models.model) +
          " 发送 " +
          targets.length +
          " 张完整页面图片用于转录，每页一次请求，可能计费。请先检查学生信息。继续吗？",
      ))
    )
      return;
    if (
      raw.trim() &&
      !(await ask("识别结果将替换左侧文字，右侧草稿会保留。继续吗？"))
    )
      return;
    const a = new AbortController();
    ctrl.current = a;
    warn("");
    let text = "";
    try {
      for (const [i, page] of targets.entries()) {
        working("正在识别 " + (i + 1) + " / " + targets.length + " 页");
        const out = await api(
          "studio",
          "POST",
          { action: engine, image: page.image, revision: models.ai.revision },
          a.signal,
        );
        text += (text ? "\n" : "") + out.text.trim();
        if (text) {
          write(text);
          show(false);
        }
      }
      if (!text) warn("未识别到文字，请换用更清晰的图片或识图模型。");
    } catch (e) {
      if (!a.signal.aborted)
        warn((e as Error).message + " 已识别的文字会保留。");
    } finally {
      working("");
      ctrl.current = null;
    }
  }
  function parse() {
    const list = splitQuestions(
      raw,
      q.subject || "数学",
      current?.name || "文本",
    );
    if (!list.length || list.length > 150)
      return warn("请检查题号和题干，每次最多拆分 150 题。");
    push(list);
    show(!!current?.image);
  }
  const point = (e: React.PointerEvent) => {
    const r = img.current!.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    ];
  };
  async function attach() {
    if (!img.current || !box) return;
    try {
      uploading(true);
      update({
        figure: { type: "upload", url: await cropFigure(img.current, box) },
      });
      mark(undefined);
      warn("");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      uploading(false);
    }
  }
  function remove() {
    if (drafts.length === 1) {
      store([newQuestion()]);
      change(0);
    } else {
      store(drafts.filter((_, i) => i !== idx));
      change(Math.min(idx, drafts.length - 2));
    }
  }
  async function finish(onBoard: boolean) {
    const key = (d: Question) =>
      [d.stem, ...(d.choices || []), JSON.stringify(d.figure || null)]
        .join("")
        .replace(/\s/g, "");
    const seen = new Set(bank.map(key));
    let missing = 0;
    for (const [i, d] of drafts.entries()) {
      const choice = d.choices;
      let problem = "";
      if (!d.stem.trim()) problem = "请填写题干";
      else if (
        choice &&
        (choice.some((v) => !v.trim()) ||
          new Set(choice.map((v) => v.trim())).size !== 4)
      )
        problem = "四个选项应填写完整且互不相同";
      else if (
        choice &&
        d.answer &&
        (!(d.format === "单选题" ? /^[A-D]$/ : /^[A-D]{2,4}$/).test(
          d.answer.trim().toUpperCase(),
        ) ||
          new Set(d.answer.trim().toUpperCase()).size !==
            d.answer.trim().length)
      )
        problem = "选择题答案请填写选项字母";
      else if (seen.has(key(d))) problem = "这道题已在题库或本批草稿中";
      if (problem) {
        change(i);
        return warn("第 " + (i + 1) + " 题，" + problem);
      }
      if (!d.answer.trim() || !d.solution.trim()) missing++;
      seen.add(key(d));
    }
    if (
      !(await ask(
        "请确认已逐题核对本批 " +
          drafts.length +
          " 道题。" +
          (missing ? missing + " 题未填答案或解析，入库后可继续编辑。" : "") +
          (onBoard ? "入库并同时添加到当前白板？" : "确认保存至本地题库？"),
      ))
    )
      return;
    save(
      drafts.map((d) => ({
        ...d,
        stem: d.stem.trim(),
        answer: d.choices ? d.answer.trim().toUpperCase() : d.answer.trim(),
        solution: d.solution.trim(),
        topics: d.topics?.map((t) => t.trim()).filter(Boolean),
      })),
      onBoard,
    );
  }
  return (
    <div
      className="studio intake"
      role="dialog"
      aria-label="题目录入"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void filesIn(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="st-top">
        <button onClick={leave}>
          <ArrowLeft />
          返回
        </button>
        <strong>题目录入</strong>
        <span className="st-muted">本地题库 · {bank.length} 题</span>
        <div className="st-grow" />
        <button
          className="st-border also-board"
          disabled={!!busy || upload}
          onClick={() => finish(true)}
        >
          入库并上板
        </button>
        <button
          className="primary"
          disabled={!!busy || upload}
          onClick={() => finish(false)}
        >
          <BookPlus />
          核对入库 · {drafts.length}
        </button>
      </div>
      {error && (
        <div className="st-alert" role="alert">
          {error}
          <button onClick={() => warn("")}>关闭</button>
        </div>
      )}
      <div className="in-grid">
        <div className="in-source">
          <div className="st-tabs">
            {["手动录入", "粘贴文本", "文件识别"].map((t, i) => {
              const Icon = [PenLine, ClipboardPaste, ScanText][i];
              return (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => view(t)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </div>
          <input
            type="file"
            multiple
            hidden
            ref={input}
            accept="image/png,image/jpeg,image/webp,.pdf,.docx,.txt,.md"
            onChange={(e) => {
              void filesIn(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
          {tab === "手动录入" ? (
            <div className="in-manual">
              <div className="st-row">
                <Eye />
                <b>试题预览</b>
                <span className="st-grow" />
                <small>{q.format}</small>
              </div>
              <div className="in-paper">
                {q.stem || q.figure ? (
                  <>
                    <QuestionBody q={q} />
                    <hr />
                    <b>答案</b>
                    <MathText text={q.answer || "未填写"} />
                    <b>解析</b>
                    <MathText text={q.solution || "未填写"} />
                  </>
                ) : (
                  <div className="st-empty">
                    <PenLine />
                    <h3>从一道题开始</h3>
                    在编辑区输入题干，公式和配图将在这里预览。
                  </div>
                )}
              </div>
              <button
                className="st-border"
                onClick={() => {
                  view("文件识别");
                  input.current?.click();
                }}
              >
                <FileUp />
                从图片、扫描件或文档导入
              </button>
            </div>
          ) : (
            <>
              {tab === "文件识别" && (
                <div className="st-row in-files">
                  <button
                    className="st-border"
                    disabled={!!busy}
                    onClick={() => input.current?.click()}
                  >
                    <FolderOpen />
                    选择文件
                  </button>
                  <input
                    aria-label="PDF 页码"
                    placeholder="PDF 页码，如 1-5"
                    value={range}
                    onChange={(e) => setRange(e.target.value)}
                  />
                </div>
              )}
              {tab === "文件识别" && !pages.length && !busy ? (
                <button
                  className="in-drop"
                  onClick={() => input.current?.click()}
                >
                  <ImagePlus />
                  <b>点击或拖入文件</b>
                  <span>图片、扫描件、PDF、DOCX、TXT、Markdown</span>
                  <small>可直接粘贴截图，PDF 每次最多 20 页</small>
                </button>
              ) : (
                <>
                  {tab === "文件识别" && !!pages.length && (
                    <>
                      <div className="st-row in-files">
                        <Select
                          aria-label="原件页"
                          value={pos}
                          onChange={(e) => {
                            jump(+e.target.value);
                            mark(undefined);
                            show(true);
                          }}
                        >
                          {pages.map((p, i) => (
                            <option key={i} value={i}>
                              {p.name}
                            </option>
                          ))}
                        </Select>
                        {current?.image && (
                          <button
                            className="soft"
                            onClick={() => show(!showImage)}
                          >
                            {showImage ? "查看文字" : "查看原图"}
                          </button>
                        )}
                      </div>
                      {current?.image && (
                        <div className="st-row in-files">
                          <Select
                            aria-label="识别方式"
                            value={engine}
                            onChange={(e) => select(e.target.value)}
                          >
                            <option value="ocr">Windows 本机识别</option>
                            {remote && (
                              <option value="transcribe">AI 识图模型</option>
                            )}
                          </Select>
                          <button
                            disabled={!!busy}
                            className="st-border"
                            onClick={() => recognize(false)}
                          >
                            识别此页
                          </button>
                          {pages.length > 1 && (
                            <button
                              disabled={!!busy}
                              onClick={() => recognize(true)}
                            >
                              全部识别
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                  {busy ? (
                    <div className="st-empty">
                      <LoaderCircle className="spin" />
                      {busy}
                      <button onClick={() => ctrl.current?.abort()}>
                        取消
                      </button>
                    </div>
                  ) : tab === "文件识别" && showImage && current?.image ? (
                    <>
                      <div className="in-scroll">
                        <div
                          className="in-image"
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId);
                            anchor.current = point(e);
                            mark(undefined);
                          }}
                          onPointerMove={(e) => {
                            if (!anchor.current) return;
                            const [x, y] = point(e),
                              [a, b] = anchor.current;
                            mark([
                              Math.min(x, a),
                              Math.min(y, b),
                              Math.abs(x - a),
                              Math.abs(y - b),
                            ]);
                          }}
                          onPointerUp={() => (anchor.current = undefined)}
                          onPointerCancel={() => (anchor.current = undefined)}
                        >
                          <img
                            ref={img}
                            draggable={false}
                            src={current.image}
                            alt="识别原件"
                          />
                          {box && (
                            <div
                              style={{
                                left: box[0] * 100 + "%",
                                top: box[1] * 100 + "%",
                                width: box[2] * 100 + "%",
                                height: box[3] * 100 + "%",
                              }}
                            />
                          )}
                        </div>
                      </div>
                      <div className="st-row">
                        <small>拖动框选原图中的插图</small>
                        <button
                          className="soft"
                          disabled={
                            !box || box[2] < 0.01 || box[3] < 0.01 || upload
                          }
                          onClick={attach}
                        >
                          <Crop />
                          设为本题配图
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <textarea
                        aria-label="待拆分文字"
                        className="in-raw"
                        placeholder={
                          "粘贴整份试题，每题以题号另起一行。\n\n1. 细胞的控制中心是（　）\nA. 细胞膜  B. 细胞核  C. 液泡  D. 细胞壁\n答案：B\n解析：细胞核控制着细胞的生命活动。"
                        }
                        value={raw}
                        onChange={(e) => write(e.target.value)}
                      />
                      <div className="st-row">
                        <small>按题号拆分，保留原有草稿</small>
                        <button
                          disabled={!raw.trim()}
                          className="soft"
                          onClick={parse}
                        >
                          <ScanText />
                          拆分为草稿
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
        <div className="in-edit">
          <div className="st-row in-actions">
            <b>录入草稿</b>
            <Select
              aria-label="当前草稿"
              value={idx}
              onChange={(e) => change(+e.target.value)}
            >
              {drafts.map((d, i) => (
                <option key={d.id} value={i}>
                  {"第 " +
                    (i + 1) +
                    " 题 · " +
                    (d.stem.slice(0, 15) || "未填写")}
                </option>
              ))}
            </Select>
            <button
              className="soft"
              onClick={() => push([{ ...newQuestion(), subject: q.subject }])}
            >
              <Plus />
              新增
            </button>
            <button
              aria-label="移除草稿"
              disabled={upload}
              onClick={async () => {
                if ((!q.stem && !q.figure) || (await ask("移除当前题目草稿？")))
                  remove();
              }}
            >
              <Trash2 />
            </button>
          </div>
          <div className="in-form" key={q.id}>
            <div className="st-fields">
              <label>
                学科
                <Select
                  aria-label="录入学科"
                  value={q.subject || "数学"}
                  onChange={(e) => update({ subject: e.target.value })}
                >
                  {subjects.slice(1).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </label>
              <label>
                题型
                <Select
                  aria-label="录入题型"
                  value={q.format || ""}
                  onChange={(e) =>
                    update({
                      format: e.target.value,
                      choices: e.target.value.includes("选题")
                        ? q.choices || ["", "", "", ""]
                        : undefined,
                    })
                  }
                >
                  {[
                    "单选题",
                    "多选题",
                    "填空题",
                    "判断题",
                    "计算题",
                    "解答题",
                    "简答题",
                    "材料题",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </label>
              <label>
                知识点
                <input
                  aria-label="录入知识点"
                  value={q.topics?.join("，") || ""}
                  placeholder="用逗号分隔"
                  onChange={(e) =>
                    update({ topics: e.target.value.split(/[,，、]/) })
                  }
                />
              </label>
            </div>
            <label>
              题干 <small>支持 LaTeX 公式</small>
              <textarea
                aria-label="录入题干"
                rows={4}
                value={q.stem}
                onChange={(e) => update({ stem: e.target.value })}
              />
            </label>
            <FigureEditor
              q={q}
              set={(figure) => update({ figure })}
              busy={uploading}
            />
            {q.choices?.map((v, i) => (
              <label className="in-option" key={i}>
                {"ABCD"[i]}
                <input
                  aria-label={"选项 " + "ABCD"[i]}
                  value={v}
                  onChange={(e) =>
                    update({
                      choices: q.choices!.map((c, k) =>
                        k === i ? e.target.value : c,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <label>
              参考答案
              <input
                aria-label="录入答案"
                placeholder={q.choices ? "填写选项字母" : "可留空稍后补录"}
                value={q.answer}
                onChange={(e) => update({ answer: e.target.value })}
              />
            </label>
            <label>
              解析
              <textarea
                aria-label="录入解析"
                rows={3}
                value={q.solution}
                onChange={(e) => update({ solution: e.target.value })}
              />
            </label>
            <Review q={q} apply={update} />
            {tab !== "手动录入" && (
              <>
                <button className="soft" onClick={() => peek(!preview)}>
                  {preview ? <Edit3 /> : <Eye />}排版预览
                </button>
                {preview && <QuestionBody q={q} />}
              </>
            )}
          </div>
          <div className="st-row in-bottom">
            <button disabled={!idx} onClick={() => change(idx - 1)}>
              上一题
            </button>
            <small>
              {idx + 1} / {drafts.length}
            </small>
            <button
              disabled={idx === drafts.length - 1}
              onClick={() => change(idx + 1)}
            >
              下一题
            </button>
            <div className="st-grow" />
            <Check />
            <small>核对原件后再入库</small>
          </div>
        </div>
      </div>
    </div>
  );
}
