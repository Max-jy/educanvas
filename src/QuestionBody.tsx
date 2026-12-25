import { DrawButton } from "./Illustrator";
import { plates, plateSrc, type Plate } from "./plates";
import { useState, useRef } from "react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { MathText } from "./MathText";
import type { Question } from "./board";
import {
  autoFigure,
  figureSrc,
  names,
  type Figure,
  imageBlob,
} from "./figures";
import { api } from "./api";

function Illustration({ figure: f }: { figure?: Figure }) {
  const src = figureSrc(f);
  return src && f ? (
    <img
      className={
        "q-figure" + (f.type === "upload" && f.generated ? " ai-picture" : "")
      }
      draggable={false}
      src={src}
      alt={names[f.type] + "示意图"}
    />
  ) : null;
}
export function QuestionBody({ q }: { q: Question }) {
  return (
    <div className="q-body">
      <MathText text={q.stem} />
      <Illustration figure={q.figure} />
      {q.choices?.map((v, i) => (
        <div className="choice" key={i}>
          <b>{"ABCD"[i]}.</b>
          <MathText text={v} />
        </div>
      ))}
    </div>
  );
}

export function FigureSwitch({
  hint = "支持数理、地理和生物示意图",
  value,
  set,
}: {
  value: boolean;
  hint?: string;
  set: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label="智能配图"
      data-hint={hint}
      aria-checked={value}
      className="diagram-switch"
      onClick={() => set(!value)}
    >
      <span>
        智能配图<small>{hint}</small>
      </span>
      <i />
    </button>
  );
}
export function FigureEditor({
  q,
  set,
  busy,
}: {
  q: Question;
  set?: (figure?: Figure) => void;
  busy?: (b: boolean) => void;
}) {
  const [gallery, toggle] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [error, warn] = useState(""),
    [loading, wait] = useState(false);
  const f = q.figure,
    auto = autoFigure(q.stem);
  async function upload(input: File) {
    wait(true);
    busy?.(true);
    warn("");
    try {
      const { url } = await api("images", "POST", await imageBlob(input));
      set?.({ type: "upload", url });
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
      busy?.(false);
    }
  }
  if (!set && !f) return null;
  return (
    <div className="figure-edit">
      <div>
        <b>
          {f?.type === "upload" && f.generated
            ? "AI 配图"
            : f?.type === "plate"
              ? plates[f.key]
              : f
                ? names[f.type]
                : "题目配图"}
        </b>
        {set && (
          <>
            <input
              hidden
              ref={file}
              type="file"
              aria-label="本地配图文件"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const img = e.target.files?.[0];
                if (img) void upload(img);
                e.target.value = "";
              }}
            />
            {auto && figureSrc(auto) !== figureSrc(f) && (
              <button disabled={loading} onClick={() => set(auto)}>
                <RefreshCw />
                按题干绘图
              </button>
            )}
            <DrawButton disabled={loading} question={q} apply={set} />
            <button disabled={loading} onClick={() => toggle(!gallery)}>
              学科图库
            </button>
            <button disabled={loading} onClick={() => file.current?.click()}>
              <ImagePlus />
              {loading ? "上传中…" : f ? "替换图片" : "上传图片"}
            </button>
            {f && (
              <button
                disabled={loading}
                aria-label="移除配图"
                data-hint="移除配图"
                onClick={() => set(undefined)}
              >
                <Trash2 />
              </button>
            )}
          </>
        )}
      </div>
      {f?.type === "upload" && f.draft && (
        <small>请核对图与题干。点击「AI 生图」可调整标注。</small>
      )}
      {set && gallery && (
        <div className="plate-gallery">
          {(Object.keys(plates) as Plate[]).map((k) => (
            <button
              key={k}
              onClick={() => {
                set({ type: "plate", key: k });
                toggle(false);
              }}
            >
              <img src={plateSrc(k)} alt="" />
              {plates[k]}
            </button>
          ))}
        </div>
      )}
      <Illustration figure={f} />
      {error && <small role="alert">{error}</small>}
      {f && f.type !== "upload" && (
        <small>请核对示意图与题干中的数据是否一致。</small>
      )}
    </div>
  );
}
