import { Review, reviewOption } from "./Review";
import { automaticDrawing, figureHint } from "./autoDrawing";
import { imageBlob } from "./figures";
import { readPNG } from "./ingest";
import { ImagePlus } from "lucide-react";
import { ask, Select } from "./Controls";
import { MathText } from "./MathText";
import React, { useState } from "react";
import {
  Sparkles,
  History,
  PanelRightClose,
  ScanLine,
  Keyboard,
  Minus,
  Plus,
  ArrowLeft,
  ArrowRight,
  Check,
  BookPlus,
  LoaderCircle,
  SquareDashedMousePointer,
  Feather,
  HardDrive,
  Settings2,
  RefreshCw,
} from "lucide-react";
import type { Question } from "./board";
import { QuestionBody, formats, subjects } from "./Cards";
import { checks } from "./board";
import type { Source } from "./Canvas";
export { api } from "./api";
import type { StartJob } from "./Generation";
import { FigureSwitch, FigureEditor } from "./QuestionBody";
const signed = (n: number) => (n > 0 ? " + " + n : n < 0 ? " − " + -n : "");
const squared = (a: number) => (a ? "(x" + signed(-a) + ")²" : "x²");
export function local(
  text: string,
  kind: string,
  level: string,
  count: number,
  format = "自动题型",
) {
  const expression = text
    .toLowerCase()
    .replace(/[－−]/g, "-")
    .replace(/\s/g, "")
    .replaceAll("^2", "²");
  if (!/x²|二次函数/.test(expression))
    throw Error(
      "本地模式仅支持二次函数，请框选示例函数、输入含 x² 的文字，或配置视觉模型识别图片。",
    );
  const match = expression.match(/x²([+-]\d*)x([+-]\d+)?/);
  const center = match
    ? Math.round(-Number(match[1].length === 1 ? match[1] + "1" : match[1]) / 2)
    : 1;
  const seed = Math.floor(Math.random() * 4);
  return Array.from({ length: count }, (_, i) => {
    const a =
        (Number.isFinite(center) && Math.abs(center) < 20 ? center : 1) +
        ((i + seed) % 5) +
        1,
      d = ((i + seed) % 3) + 1,
      b = a * a - d * d;
    const f = "y = x²" + signed(-2 * a) + "x" + signed(b),
      fact = squared(a) + signed(-d * d);
    const ask =
      kind === "相似题"
        ? "求抛物线的顶点坐标和对称轴。"
        : kind === "变式题"
          ? "求该函数与 x 轴的交点。"
          : "求 y < 0 时 x 的取值范围。";
    const ans =
      kind === "相似题"
        ? "顶点 (" + a + ", " + -d * d + ")，对称轴 x = " + a + "。"
        : kind === "变式题"
          ? "(" + (a - d) + ", 0) 和 (" + (a + d) + ", 0)。"
          : a - d + " < x < " + (a + d) + "。";
    const extra =
      level === "适中"
        ? ["并求最小值。", "最小值为 " + -d * d + "。"]
        : level === "提高"
          ? [
              "若图像沿 y 轴平移后与 x 轴相切，求平移方向和距离。",
              "向上平移 " + d * d + " 个单位。",
            ]
          : ["", ""];
    const formatFields = { topics: ["二次函数", "配方法"], subject: "数学" };
    if (format === "单选题") {
      const index = (i + seed) % 4;
      const choices = [
        "(" + -a + ", " + -d * d + ")",
        "(" + a + ", " + d * d + ")",
        "(" + -a + ", " + d * d + ")",
      ];
      choices.splice(index, 0, "(" + a + ", " + -d * d + ")");
      return {
        ...formatFields,
        format,
        choices,
        stem: "已知二次函数 " + f + "，下列哪一项是它的图像的顶点坐标？",
        answer: "ABCD"[index],
        solution:
          "配方得 y = " + fact + "，所以顶点坐标为 " + choices[index] + "。",
      };
    }
    if (format === "填空题")
      return {
        ...formatFields,
        format,
        stem: "二次函数 " + f + " 的最小值为 ______。",
        answer: String(-d * d),
        solution: "配方得 y = " + fact + "，当 x = " + a + " 时取得最小值。",
      };
    return {
      ...formatFields,
      format: format === "自动题型" ? "计算题" : format,
      stem: "已知二次函数 " + f + "，" + ask + extra[0],
      answer: ans + extra[1],
      solution:
        "配方得 y = " +
        fact +
        "，开口向上，顶点纵坐标为 " +
        -d * d +
        "。令 y = 0，解得 x = " +
        (a - d) +
        " 或 x = " +
        (a + d) +
        "。两根之间图像位于 x 轴下方。" +
        (level === "提高"
          ? "要使顶点落在 x 轴上，需将纵坐标增加 " + d * d + "。"
          : ""),
    };
  });
}
import type { ModelInfo } from "./ModelSettings";
type Props = {
  byTopic: () => void;
  source: Source;
  setSource: (s: Source) => void;
  crop: () => void;
  close: () => void;
  models: ModelInfo;
  bank: Question[];
  history: Question[];
  start: StartJob;
  busy: boolean;
  save: (q: Question) => void;
  add: (q: Question) => void;
  settings: () => void;
  notice: (s: string) => void;
};
function Options({
  values,
  value,
  set,
}: {
  values: string[];
  value: string;
  set: (v: string) => void;
}) {
  return (
    <div className="options">
      {values.map((v) => (
        <button
          key={v}
          className={v === value ? "pick" : ""}
          onClick={() => set(v)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export function Assistant(p: Props) {
  const { source: s, setSource, models } = p;
  const active = models.ai.profiles.find((m) => m.id === models.ai.active);
  const model = (s.image && active?.vision) || models.model;
  const sourceInput = React.useRef<HTMLInputElement>(null);
  const [reuse, usePicture] = useState(false);
  const visual = !!model && active?.id !== "cpu";
  const attach = !!s.image && visual && reuse;
  async function uploadSource(file: File) {
    try {
      const image = await readPNG(await imageBlob(file));
      if (image.length > 9500000) throw Error("图片过大，请裁剪后再试。");
      setSource({ image, text: "", diagram: true });
    } catch (e) {
      warn((e as Error).message);
    }
  }

  const [subject, discipline] = useState(subjects[0]),
    [format, style] = useState(formats[0]);
  const [kind, type] = useState("相似题"),
    [level, difficulty] = useState("适中"),
    [count, amount] = useState(active?.id === "cpu" ? 1 : 3),
    [note, detail] = useState("");
  const [mode, view] = useState("form"),
    [manual, input] = useState(!!s.text && !s.image),
    [drafts, result] = useState<Question[]>([]),
    [illustrate, setIllustrate] = useState(true),
    [error, warn] = useState("");
  const [uploading, loading] = useState(false);
  const [edit, change] = useState<Question>();
  React.useEffect(() => {
    warn("");
    if (active?.id === "cpu") amount(1);
  }, [models.ai.revision]);
  React.useEffect(() => {
    if (active?.textOnly && s.image && s.text.trim()) {
      setSource({ ...s, text: s.text, image: "" });
      p.notice("已取出板书中的文字，手写和图片未识别。请核对后生成。");
    }
  }, [s, active?.textOnly]);
  React.useEffect(() => {
    input(!s.image && !!s.text);
    usePicture(!!s.diagram);
    view("form");
    if (s.parent) type("变式题");
    warn("");
  }, [s]);
  async function generate() {
    warn("");
    if (!s.image && !s.text.trim()) return warn("请先圈选板书或输入题目。");
    if (s.image && active?.textOnly)
      return warn("本机千问只支持文字，请手动输入题目或切换到识图模型。");
    if (!model && !["自动学科", "数学"].includes(subject))
      return warn(
        "圈选和手动输入的本地模板只支持数学。可点「按知识点出题」或切换至 AI 模型。",
      );
    if (!model && note.trim())
      return warn("本地规则无法处理自定义要求，请清空补充要求或配置模型。");
    const review = reviewOption(models, count);
    const auto = automaticDrawing(models, illustrate && !attach, count);
    if (
      ((model && active?.id !== "cpu") || auto) &&
      !(await ask(
        "将向 " +
          models.provider +
          " 的 " +
          model +
          " 发送" +
          (s.image ? "上方图片" : "输入的题目") +
          "和出题要求。" +
          (attach ? "每道题都会附上这张完整图片，请先裁去答案。" : "") +
          (auto?.notice || "") +
          "\n请确认已移除隐私信息，是否继续？",
        review.option,
      ))
    )
      return;
    try {
      p.start({
        review: review.config,
        subject,
        auto,
        count,
        illustrate: attach || illustrate,
        picture: attach ? s.image : undefined,
        parent: s.parent,
        input: model
          ? {
              image: s.image,
              keepImage: attach,
              subject,
              format,
              revision: models.ai.revision,
              text: s.image ? "" : s.text,
              count,
              kind,
              level,
              note,
            }
          : undefined,
        offline: model
          ? undefined
          : local(s.text, kind, level, count, format).map((q) => ({
              ...q,
              id: "",
              tag: "",
            })),
        normalize: (q) => ({
          ...q,
          subject: q.subject || (subject === "自动学科" ? "综合" : subject),
          format: q.format || (format === "自动题型" ? "练习题" : format),
          tag:
            kind +
            " · " +
            level +
            (model
              ? active?.id === "cpu"
                ? " · 本机 AI"
                : " · AI"
              : " · 本地"),
        }),
        done: (qs) => {
          result(qs);
          view("results");
        },
      });
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <aside>
      <div className="aihead">
        <span className="star">
          <Sparkles size={22} fill="currentColor" />
        </span>
        <strong>
          {mode === "form"
            ? "AI 出题助手"
            : mode === "results"
              ? "题目草稿"
              : "生成记录"}
        </strong>
        <button
          aria-label="生成记录"
          data-hint="生成记录"
          onClick={() => view(mode === "history" ? "form" : "history")}
        >
          <History />
        </button>
        <button aria-label="收起面板" data-hint="收起面板" onClick={p.close}>
          <PanelRightClose />
        </button>
      </div>
      {mode === "form" ? (
        <div className="form">
          <div className="fields">
            <div className="between">
              <h4>题目来源</h4>
              {visual && (
                <>
                  <input
                    ref={sourceInput}
                    hidden
                    type="file"
                    aria-label="选择出题素材图"
                    accept="image/png,image/webp,image/jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadSource(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className="link"
                    aria-label="上传原图出题"
                    data-hint="上传地图、照片或示意图出题"
                    onClick={() => sourceInput.current?.click()}
                  >
                    <ImagePlus />
                    传图
                  </button>
                </>
              )}
              <button className="link" onClick={p.byTopic}>
                按知识点出题
              </button>
              <button
                className="link"
                onClick={() => {
                  input(!manual);
                  setSource({ image: "", text: manual ? "" : " " });
                }}
              >
                {manual ? (
                  <>
                    <SquareDashedMousePointer />
                    圈选板书
                  </>
                ) : (
                  <>
                    <Keyboard />
                    手动输入
                  </>
                )}
              </button>
            </div>
            {manual ? (
              <textarea
                className="source"
                autoFocus
                placeholder="输入原题或知识点，如二次函数"
                maxLength={3500}
                value={s.text === " " ? "" : s.text}
                onChange={(e) => {
                  setSource({ ...s, text: e.target.value || " ", image: "" });
                  warn("");
                }}
              />
            ) : (
              <button className="source box" onClick={p.crop}>
                {s.image ? (
                  <>
                    <img src={s.image} />
                    <span>
                      <RefreshCw size={14} /> 重新圈选
                    </span>
                  </>
                ) : (
                  <>
                    <ScanLine size={30} />
                    <b>圈选白板内容</b>
                    <small>
                      {active?.textOnly
                        ? "仅提取已有文字，手写需配识图模型"
                        : "框选板书、公式或图片"}
                    </small>
                  </>
                )}
              </button>
            )}
            <div className="parameters">
              <Select
                aria-label="学科"
                value={subject}
                onChange={(e) => discipline(e.target.value)}
              >
                {subjects.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
              <Select
                aria-label="题型"
                value={format}
                onChange={(e) => style(e.target.value)}
              >
                {formats.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </div>
            <h4>出题类型</h4>
            <Options
              values={["相似题", "变式题", "拓展题"]}
              value={kind}
              set={type}
            />
            <h4>题目难度</h4>
            <Options
              values={["基础", "适中", "提高"]}
              value={level}
              set={difficulty}
            />
            <div className="between quantity">
              <h4>出题数量</h4>
              <div className="counter">
                <button disabled={count <= 1} onClick={() => amount(count - 1)}>
                  <Minus />
                </button>
                {count}
                <button disabled={count >= 5} onClick={() => amount(count + 1)}>
                  <Plus />
                </button>
              </div>
            </div>
            <h4 className="diagram-setting">
              <span>
                补充要求 <em>（选填）</em>
              </span>
              {s.image && visual ? (
                <button
                  type="button"
                  role="switch"
                  aria-label="沿用原图"
                  aria-checked={attach}
                  className="diagram-switch"
                  data-hint="把当前图片作为每道题的配图，请勿包含答案。关闭后改用智能配图。"
                  onClick={() => usePicture(!reuse)}
                >
                  沿用原图
                  <i />
                </button>
              ) : (
                <FigureSwitch
                  hint={figureHint(models)}
                  value={illustrate}
                  set={setIllustrate}
                />
              )}
            </h4>
            {s.image && visual && !attach && (
              <FigureSwitch
                hint={figureHint(models)}
                value={illustrate}
                set={setIllustrate}
              />
            )}
            <div className="details">
              <textarea
                placeholder="例如：结合实际情境，侧重函数图像的理解…"
                maxLength={200}
                value={note}
                onChange={(e) => detail(e.target.value)}
              />
              <small>{note.length}/200</small>
            </div>
          </div>
          <div className="foot">
            {error && <div className="error">{error}</div>}
            <button
              className="primary generate"
              disabled={p.busy}
              onClick={generate}
            >
              {p.busy ? <LoaderCircle className="spin" /> : <Sparkles />}
              {p.busy ? "正在白板生成…" : "生成题目"}
            </button>
            <button className="local" onClick={p.settings}>
              {model ? <Settings2 /> : <HardDrive />}
              <span className="model-name" data-hint={model || ""}>
                {active?.id === "cpu"
                  ? "本机千问 · 仅文字"
                  : model || "本地模式"}
              </span>
              <span>·</span>
              {model ? "模型设置" : "配置 AI 模型"}
              <ArrowRight />
            </button>
          </div>
        </div>
      ) : (
        <div className="results">
          <button className="link" onClick={() => view("form")}>
            <ArrowLeft />
            返回出题
          </button>
          {mode === "results" && (
            <button
              className="soft"
              style={{ float: "right", height: 28 }}
              onClick={p.close}
            >
              查看白板题卡
            </button>
          )}
          {mode === "history" && !p.history.length ? (
            <p>还没有生成记录</p>
          ) : (
            <p>
              {mode === "results"
                ? "题卡已上板，请逐题核对。"
                : "可将历史题目重新放到当前白板。"}
            </p>
          )}
          {(mode === "results"
            ? drafts.map((d) => p.history.find((h) => h.id === d.id) || d)
            : p.history
          ).map((q, i) => (
            <article key={q.id}>
              <small>
                {i + 1}. {q.tag}
              </small>
              {edit?.id === q.id ? (
                <>
                  {(["stem", "answer", "solution"] as const).map((k) => (
                    <textarea
                      key={k}
                      value={edit[k]}
                      onChange={(e) => change({ ...edit, [k]: e.target.value })}
                    />
                  ))}
                  <Review
                    q={edit}
                    apply={(patch) => change({ ...edit, ...patch })}
                  />
                  <FigureEditor
                    q={edit}
                    set={(figure) =>
                      change((old) =>
                        old?.id === q.id ? { ...old, figure } : old,
                      )
                    }
                    busy={loading}
                  />
                  <button
                    className="primary"
                    disabled={uploading || !edit.stem.trim()}
                    onClick={() => {
                      p.save(edit);
                      result((ds) => ds.map((d) => (d.id === q.id ? edit : d)));
                      change(undefined);
                    }}
                  >
                    确认入库
                  </button>
                  <button onClick={() => change(undefined)}>取消</button>
                </>
              ) : (
                <>
                  <QuestionBody q={p.history.find((h) => h.id === q.id) || q} />
                  {checks(q).map((msg) => (
                    <div key={msg} className="issue">
                      {msg}
                    </div>
                  ))}
                  <details>
                    <summary>答案与解析</summary>
                    <p>
                      <MathText text={q.answer} />
                    </p>
                    <MathText text={q.solution} />
                  </details>
                  <div className="row">
                    <button className="link" onClick={() => p.add(q)}>
                      <Feather />
                      上板
                    </button>
                    <button className="link" onClick={() => change(q)}>
                      {p.bank.some((b) => b.id === q.id) ? (
                        <>
                          <Check />
                          已入库
                        </>
                      ) : (
                        <>
                          <BookPlus />
                          审核入库
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </aside>
  );
}
