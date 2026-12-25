import type { Question } from "./board";
import { api } from "./api";
import { figureSrc } from "./figures";

export type Audit = {
  status: "clear" | "issues" | "uncertain";
  findings: string[];
  answer?: string;
  solution?: string;
  image: boolean;
  stamp: string;
};
export type ReviewOptions = {
  revision: string;
  enabled: boolean;
  images: boolean;
};
// A change detector for draft edits. Never use it for authentication.
function stamp(q: Question) {
  const text = JSON.stringify([
    q.stem,
    q.choices || [],
    q.answer,
    q.solution,
    q.figure?.type === "upload" ? q.figure.url : q.figure,
  ]);
  let n = 0;
  for (let i = 0; i < text.length; i++)
    n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0;
  return text.length + "-" + n;
}
export function currentAudit(q: Question) {
  return q.audit && q.audit.stamp === stamp(q) ? q.audit : undefined;
}
async function png(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  const scale = Math.min(
    src.startsWith("data:") ? 3 : 1,
    1500 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
export async function auditOne(
  q: Question,
  revision: string,
  images: boolean,
  signal: AbortSignal,
): Promise<Audit> {
  const src = images ? figureSrc(q.figure) : "";
  const data = {
    action: "review",
    revision,
    stem: q.stem,
    choices: q.choices || [],
    answer: q.answer,
    solution: q.solution,
    image: src ? await png(src) : undefined,
  };
  signal.throwIfAborted();
  const report = await api("studio", "POST", data, signal);
  return { ...report, image: !!src, stamp: stamp(q) };
}
export async function auditBatch(
  list: Question[],
  options: ReviewOptions,
  signal: AbortSignal,
  progress: (position: number) => void,
) {
  if (!options.enabled) return;
  for (let i = 0; i < list.length; i++) {
    signal.throwIfAborted();
    progress(i);
    const q = list[i];
    try {
      const audit = await auditOne(q, options.revision, options.images, signal);
      signal.throwIfAborted();
      list[i] = { ...q, audit };
    } catch (e) {
      signal.throwIfAborted();
      // Do not keep spending after an invalid response or a provider failure.
      for (let j = i; j < list.length; j++) {
        const entry = list[j];
        list[j] = {
          ...entry,
          audit: {
            stamp: stamp(entry),
            image: options.images && !!figureSrc(entry.figure),
            status: "uncertain",
            findings: [
              j === i
                ? "复核失败，请单独重试。" + (e as Error).message
                : "前一题复核失败，已停止后续调用。本题尚未复核。",
            ],
          },
        };
      }
      return;
    }
  }
}
