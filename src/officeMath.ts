import katex from "katex";
import { splitMath } from "./MathText";

export function xml(text: string) {
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
export function run(text: string, bold = false, size = 0) {
  return (
    "<w:r>" +
    (bold || size
      ? "<w:rPr>" +
        (bold ? "<w:b/>" : "") +
        (size ? '<w:sz w:val="' + size + '"/>' : "") +
        "</w:rPr>"
      : "") +
    text
      .split(/\r?\n/)
      .map((t) => '<w:t xml:space="preserve">' + xml(t) + "</w:t>")
      .join("<w:br/>") +
    "</w:r>"
  );
}
function atom(t: string, normal = false) {
  return (
    "<m:r>" +
    (normal ? "<m:rPr><m:nor/></m:rPr>" : "") +
    '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">' +
    xml(t) +
    "</m:t></m:r>"
  );
}
function math(node: Element): string {
  const tag = node.localName,
    kids = Array.from(node.children);
  const child = (i: number) => (kids[i] ? math(kids[i]) : "");
  const all = () => kids.map(math).join("");
  const base = () => "<m:e>" + child(0) + "</m:e>";
  const sub = (i: number) => "<m:sub>" + child(i) + "</m:sub>";
  const sup = (i: number) => "<m:sup>" + child(i) + "</m:sup>";
  const wrap = (key: string, content: string) =>
    "<m:" + key + ">" + content + "</m:" + key + ">";
  switch (tag) {
    case "math":
    case "mrow":
    case "mstyle":
    case "mpadded":
    case "mtd":
      return all();
    case "semantics":
      return child(0);
    case "mi":
    case "mn":
    case "mo":
    case "mtext":
      return atom(
        (node.textContent || "").replace(/[\u2061\u2062]/g, ""),
        tag === "mtext" || node.getAttribute("mathvariant") === "normal",
      );
    case "mspace":
      return atom(" ", true);
    case "msup":
      return wrap("sSup", base() + sup(1));
    case "msub":
      return wrap("sSub", base() + sub(1));
    case "msubsup":
      return wrap("sSubSup", base() + sub(1) + sup(2));
    case "msqrt":
      return wrap(
        "rad",
        '<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>' + wrap("e", all()),
      );
    case "mroot":
      return wrap("rad", wrap("deg", child(1)) + base());
    case "mfrac":
      return wrap(
        "f",
        (/^0(?:\D|$)/.test(node.getAttribute("linethickness") || "")
          ? '<m:fPr><m:type m:val="noBar"/></m:fPr>'
          : "") +
          wrap("num", child(0)) +
          wrap("den", child(1)),
      );
    case "mover":
      if (
        node.getAttribute("accent") === "true" ||
        (kids[1]?.localName === "mo" &&
          /[→⃗¯‾^ˆ˙]/.test(kids[1].textContent || ""))
      ) {
        const accent = kids[1]?.textContent || "";
        if (/[¯‾]/.test(accent))
          return wrap(
            "bar",
            '<m:barPr><m:pos m:val="top"/></m:barPr>' + base(),
          );
        return wrap(
          "acc",
          '<m:accPr><m:chr m:val="' +
            xml(accent.replace("→", "⃗")) +
            '"/></m:accPr>' +
            base(),
        );
      }
      return wrap("limUpp", base() + wrap("lim", child(1)));
    case "munder":
      return wrap("limLow", base() + wrap("lim", child(1)));
    case "munderover":
      return wrap("sSubSup", base() + sub(1) + sup(2));
    case "mtable":
      return wrap("m", all());
    case "mtr":
      return wrap("mr", kids.map((n) => wrap("e", math(n))).join(""));
    default:
      throw Error("暂不支持公式节点 " + tag);
  }
}
export function rich(text: string) {
  return splitMath(text)
    .map(({ raw, tex, display }) => {
      if (!tex) return run(raw);
      try {
        if (tex.length > 2200) throw Error();
        const markup = katex.renderToString(tex, {
          displayMode: display,
          output: "mathml",
          throwOnError: true,
          strict: "ignore",
          trust: false,
          maxSize: 16,
          maxExpand: 180,
        });
        const root = new DOMParser()
          .parseFromString(markup, "text/html")
          .querySelector("math");
        if (!root) throw Error();
        return "<m:oMath>" + math(root) + "</m:oMath>";
      } catch {
        throw Error(
          "无法转换公式「" +
            raw.slice(0, 40) +
            "」，请修改公式或使用打印 / PDF。",
        );
      }
    })
    .join("");
}
