import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  TriangleAlert,
  ScanEye,
  LoaderCircle,
  Sparkles,
  X,
} from "lucide-react";
import { ask } from "./Controls";
import {
  auditOne,
  currentAudit,
  type Audit,
  type ReviewOptions,
} from "./audit";
import { MathText } from "./MathText";
import { checks, type Question } from "./board";
import { figureSrc } from "./figures";
import type { ModelInfo } from "./ModelSettings";
import "./review.css";

export const ReviewContext = createContext<ModelInfo | null>(null);
type Correction = Pick<Question, "answer" | "solution">;

type Props = { q: Question; apply?: (patch: Correction) => void };
export function reviewOption(models: ModelInfo, count: number) {
  const profile = models.ai.profiles.find((p) => p.id === models.ai.active);
  const config: ReviewOptions = {
    revision: models.ai.revision,
    enabled: false,
    images: false,
  };
  const option =
    models.model && models.ai.active !== "cpu" && !profile?.textOnly ? (
      <Consent
        models={models}
        config={config}
        count={count}
        vision={profile?.vision || models.model}
      />
    ) : null;
  return { config, option };
}
function Consent({
  models,
  config,
  count,
  vision,
}: {
  models: ModelInfo;
  config: ReviewOptions;
  count: number;
  vision: string;
}) {
  const [enabled, on] = useState(false);
  return (
    <div className="qr-consent">
      <label>
        <input
          type="checkbox"
          onChange={(e) => {
            config.enabled = e.target.checked;
            config.images = false;
            on(config.enabled);
          }}
        />
        生成后逐题 AI 复核
      </label>
      {enabled && (
        <>
          <small>
            将向 {models.provider} 的 {models.model}{" "}
            发送各题题干、选项、答案与解析，最多另调用 {count}{" "}
            次，可能计费。报告保存在本机。
          </small>
          <label>
            <input
              type="checkbox"
              onChange={(e) => (config.images = e.target.checked)}
            />
            有题图时一并发送给 {vision}
          </label>
        </>
      )}
    </div>
  );
}
export function Review({ q, apply }: Props) {
  const models = useContext(ReviewContext);
  const profile = models?.ai.profiles.find((p) => p.id === models.ai.active);
  const enabled =
    models?.model && models.ai.active !== "cpu" && !profile?.textOnly;
  const notes = checks(q, true),
    src = figureSrc(q.figure);
  const [report, set] = useState<Audit>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const running = useRef<AbortController | null>(null);
  const choices = JSON.stringify(q.choices);
  useEffect(() => {
    set(currentAudit(q));
    warn("");
    wait(false);
    return () => {
      running.current?.abort();
      running.current = null;
    };
  }, [q.id, q.stem, q.answer, q.solution, choices, src, models?.ai.revision]);
  const resultRef = useRef<HTMLDivElement>(null);
  const follow = useRef(false);
  useEffect(() => {
    if (follow.current && (report || error)) {
      resultRef.current?.scrollIntoView({ block: "nearest" });
      follow.current = false;
    }
  }, [report, error]);
  async function run(image: boolean) {
    if (!models || !enabled || running.current) return;
    const model = image ? profile?.vision || models.model : models.model;
    const ctl = new AbortController();
    running.current = ctl;
    try {
      if (
        !(await ask(
          "将向 " +
            models.provider +
            " 的 " +
            model +
            " 发送本题的题干、选项、参考答案和解析" +
            (image
              ? "，以及当前这张题图。请先检查图中是否含个人信息，并确认模型支持图片。"
              : "。本次不发送图片。") +
            "仅复核这一题，可能产生费用。",
        )) ||
        ctl.signal.aborted
      )
        return;
      wait(true);
      warn("");
      set(undefined);
      follow.current = true;
      const result = await auditOne(q, models.ai.revision, image, ctl.signal);
      if (!ctl.signal.aborted) set(result);
    } catch (e) {
      if (!ctl.signal.aborted)
        warn((e as Error).message || "复核未成功，请重试。");
    } finally {
      if (running.current === ctl) {
        running.current = null;
        wait(false);
      }
    }
  }
  return (
    <section
      className={"qr-box" + (notes.length ? " qr-warn" : "")}
      aria-label="试题校验"
    >
      <div className="qr-line">
        <strong>
          {notes.length ? <TriangleAlert /> : <ShieldCheck />}本地校验
        </strong>
        <span>
          {!q.stem.trim()
            ? "输入题干后自动检查"
            : notes.length
              ? notes.length + " 处待复核"
              : "已检查的规则未发现异常"}
        </span>
      </div>
      {!!q.stem.trim() &&
        notes.map((n) => (
          <div key={n} className="qr-note">
            {n}
          </div>
        ))}
      {enabled && (
        <div className="qr-actions">
          {busy ? (
            <>
              <LoaderCircle className="qr-spin" />
              正在独立复核…
              <button type="button" onClick={() => running.current?.abort()}>
                取消复核
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!q.stem.trim()}
                onClick={() => void run(false)}
              >
                <Sparkles />
                AI 复核
              </button>
              {src && (
                <button
                  type="button"
                  disabled={!q.stem.trim()}
                  onClick={() => void run(true)}
                >
                  <ScanEye />
                  连同题图复核
                </button>
              )}
            </>
          )}
        </div>
      )}
      {error && (
        <div ref={resultRef} role="alert" className="qr-note">
          {error}
        </div>
      )}
      {report && (
        <div ref={resultRef} className="qr-report" aria-live="polite">
          <div className="qr-line">
            <b>
              {report.image ? "图文复核" : "文字复核"} ·{" "}
              {
                {
                  issues: "发现疑点",
                  uncertain: "无法确定",
                  clear: "未发现明显问题",
                }[report.status]
              }
            </b>
            <button
              type="button"
              aria-label="关闭复核报告"
              onClick={() => set(undefined)}
            >
              <X />
            </button>
          </div>
          {report.findings.map((s, i) => (
            <div key={i}>
              <MathText text={s} />
            </div>
          ))}
          {report.answer && report.solution && (
            <>
              <div>
                <b>建议答案　</b>
                <MathText text={report.answer} />
              </div>
              <div>
                <b>建议解析　</b>
                <MathText text={report.solution} />
              </div>
              {apply && (
                <button
                  type="button"
                  onClick={() => {
                    apply({
                      answer: report.answer!,
                      solution: report.solution!,
                    });
                    set(undefined);
                  }}
                >
                  填入答案和解析
                </button>
              )}
            </>
          )}
          <small>仅供参考，仍需教师核对。修改题目后报告失效。</small>
        </div>
      )}
    </section>
  );
}
