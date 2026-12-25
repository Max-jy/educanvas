import { uid, type Question } from "./board";
import { imageBlob } from "./figures";
import { api } from "./api";

export type SourcePage = { name: string; image?: string; text: string };
export const newQuestion = (): Question => ({
  id: uid(),
  stem: "",
  answer: "",
  solution: "",
  subject: "数学",
  format: "解答题",
  tag: "手动录入",
});
export function splitQuestions(raw: string, subject: string, origin: string) {
  const s = raw
    .replace(/\r/g, "")
    .replace(/[０-９Ａ-Ｄ]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 65248),
    )
    .replace(/^[ \t]*(\d{1,3})[ \t]*[．、，。,.·](?!\d)[ \t]*/gm, "$1. ")
    .replace(/^[ \t]*(\d{1,3})[ \t]+[．、，。,.·][ \t]*/gm, "$1. ")
    .replace(/(^|\s)([A-D])[ \t]*[．、][ \t]*/gm, "$1$2. ")
    .replace(/^\s*第\s*(\d+)\s*题\s*[：:]?/gm, "$1. ")
    .replace(/【(答案|参考答案|解析|解答)】/g, "$1：")
    .trim();
  const lines = s.split("\n");
  const chunks: string[][] = [];
  const start = /^\s*(?:\d{1,3}\s*[、.。](?!\d)|[（(]\d{1,3}[）)]\s*(?=[^\d]))/;
  const numbered = lines.some((t) => /^\s*\d{1,3}\s*[、.。](?!\d)/.test(t));
  for (const line of lines) {
    if (
      !line.trim() ||
      /^[一二三四五六七八九十]+[、.．]\s*[^。]{0,6}题[（(]/.test(line)
    )
      continue;
    if (start.test(line) && (!numbered || /^\s*\d/.test(line)))
      chunks.push([line.replace(start, "").trim()]);
    else if (chunks.length) chunks.at(-1)!.push(line);
    else if (!numbered) chunks.push([line]);
  }
  return chunks
    .map((chunk) => {
      let body = chunk.join("\n").trim();
      const solution = body.match(/(?:解析|解答|答案解析)\s*[：:]\s*([\s\S]*)/);
      if (solution) body = body.slice(0, solution.index);
      const answer = body.match(/(?:参考答案|答案)\s*[：:]\s*([\s\S]*)/);
      if (answer) body = body.slice(0, answer.index);
      const parts = body.split(
        /(?:^|\s+|(?<=[。？）)]))([A-D])\s*[.．、:：]\s*/,
      );
      const choices =
        parts.length === 9 &&
        [1, 3, 5, 7].map((i) => parts[i]).join("") === "ABCD"
          ? [2, 4, 6, 8].map((i) => parts[i].trim())
          : undefined;
      const stem = (choices ? parts[0] : body).trim();
      const ans = (answer?.[1].trim() || "").replace(
        /^([A-D]{1,4})[。.]$/i,
        "$1",
      );
      return {
        ...newQuestion(),
        stem,
        subject,
        tag: "导入 · " + origin,
        format: choices
          ? /^[A-D]{2,4}$/.test(ans)
            ? "多选题"
            : "单选题"
          : /_{2,}/.test(stem)
            ? "填空题"
            : "解答题",
        choices,
        answer: ans,
        solution: solution?.[1].trim() || "",
      };
    })
    .filter((q) => q.stem);
}

export async function readPNG(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("图片解码失败"));
    reader.readAsDataURL(blob);
  });
}
async function word(bytes: Uint8Array, name: string): Promise<SourcePage[]> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        !/^word\/(document\.xml|media\/[^/]+\.(png|jpe?g|webp))$/i.test(f.name)
      )
        return false;
      if ((total += f.originalSize) > 60e6)
        throw Error("Word 内嵌内容超过 60 MB，请分割文档。");
      return true;
    },
  });
  if (!files["word/document.xml"])
    throw Error("无法读取 Word 文档，请另存为 DOCX。");
  const xml = new DOMParser().parseFromString(
    strFromU8(files["word/document.xml"]),
    "application/xml",
  );
  if (xml.querySelector("parsererror")) throw Error("Word 文档内容无法解析");
  function content(node: Element): string {
    const inner = Array.from(node.children).map(content);
    if (node.localName === "t") return node.textContent || "";
    if (node.localName === "tab") return " ";
    if (node.localName === "br") return "\n";
    if (node.localName === "f")
      return "(" + inner.at(-2) + ")/(" + inner.at(-1) + ")";
    if (node.localName === "rad") return "√(" + inner.at(-1) + ")";
    if (node.localName === "sSup")
      return inner.at(-2) + "^(" + inner.at(-1) + ")";
    return inner.join("");
  }
  const text = Array.from(xml.getElementsByTagName("w:p"))
    .map(content)
    .join("\n");
  const pages: SourcePage[] = [{ text, name }];
  for (const [k, v] of Object.entries(files)) {
    if (!k.startsWith("word/media/")) continue;
    const type = /png$/i.test(k)
      ? "image/png"
      : /webp$/i.test(k)
        ? "image/webp"
        : "image/jpeg";
    pages.push({
      name: k.slice(11),
      image: await readPNG(
        await imageBlob(new File([new Uint8Array(v)], k, { type })),
      ),
      text: "",
    });
  }
  return pages;
}
export async function readFile(
  file: File,
  range: string,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<SourcePage[]> {
  const name = file.name;
  if (file.size > 48e6) throw Error("单个文件请控制在 48 MB 内。");
  if (file.type.startsWith("image/"))
    return [{ name, image: await readPNG(await imageBlob(file)), text: "" }];
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.docx$/i.test(name)) return word(bytes, name);
  if (/\.(txt|md)$/i.test(name)) {
    let text = new TextDecoder().decode(bytes);
    if (text.includes("\uFFFD"))
      text = new TextDecoder("gb18030").decode(bytes);
    return [{ name, text }];
  }
  if (!/\.pdf$/i.test(name))
    throw Error(
      "支持图片、PDF、DOCX、TXT 和 Markdown。旧版 DOC 请先另存为 DOCX。",
    );
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const job = pdf.getDocument({
    data: bytes,
    cMapUrl: "/pdf/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdf/standard_fonts/",
    wasmUrl: "/pdf/wasm/",
  });
  const cancel = () => void job.destroy();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const doc = await job.promise;
    const pages: SourcePage[] = [];
    const m = range.trim().match(/^(\d+)(?:\s*[-~至]\s*(\d+))?$/);
    const from = m ? +m[1] : 1,
      to = m ? Number(m[2] || m[1]) : doc.numPages;
    if (
      (range.trim() && !m) ||
      from < 1 ||
      from > to ||
      to > doc.numPages ||
      to - from >= 20
    )
      throw Error(
        "PDF 共 " +
          doc.numPages +
          " 页。请填写有效的页码范围，每次最多 20 页。",
      );
    for (let num = from; num <= to; num++) {
      signal.throwIfAborted();
      progress("读取 " + name + " · 第 " + num + " 页");
      const p = await doc.getPage(num);
      const v = p.getViewport({ scale: 1 }),
        viewport = p.getViewport({ scale: 2100 / Math.max(v.width, v.height) });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await p.render({ canvas, viewport }).promise;
      const lines: string[] = [];
      let lastY = NaN,
        prevX = 0;
      for (const part of (await p.getTextContent()).items) {
        if (!("str" in part)) continue;
        const y = part.transform[5],
          x = part.transform[4];
        if (
          !Number.isFinite(lastY) ||
          Math.abs(y - lastY) > Math.max(5, part.height * 0.62)
        )
          lines.push("");
        else if (x - prevX > 1) lines[lines.length - 1] += " ";
        lines[lines.length - 1] += part.str;
        prevX = x + part.width;
        lastY = part.hasEOL ? NaN : y;
      }
      pages.push({
        name: name + " · p" + num,
        image: canvas.toDataURL("image/png"),
        text: lines.join("\n").trim(),
      });
      canvas.width = 0;
      p.cleanup();
    }
    return pages;
  } finally {
    signal.removeEventListener("abort", cancel);
    await job.destroy();
  }
}
export async function cropFigure(image: HTMLImageElement, box: number[]) {
  const [x, y, w, h] = box;
  const canvas = document.createElement("canvas");
  canvas.width = w * image.naturalWidth;
  canvas.height = h * image.naturalHeight;
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      x * image.naturalWidth,
      y * image.naturalHeight,
      canvas.width,
      canvas.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  const png = await new Promise<Blob>((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(Error("截取失败")))),
  );
  return (await api("images", "POST", png)).url as string;
}
