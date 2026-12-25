import { memo, useLayoutEffect, useRef } from "react";
import katex from "katex";
import "./mathText.css";

// Store the original strings. Only the display layer interprets lesson notation.
const scripts: Record<string, string> = {};
for (const [i, c] of [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻"].entries())
  scripts[c] = "0123456789+-"[i];
for (const [i, c] of [..."₀₁₂₃₄₅₆₇₈₉₊₋"].entries())
  scripts[c] = "0123456789+-"[i];
const normalize = (s: string) =>
  s
    .replace(/−/g, "-")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/π/g, "\\pi ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/≠/g, "\\ne ")
    .replace(/°/g, "^{\\circ}")
    .replace(/([_^])([+-]?\d{2,})/g, "$1{$2}")
    .replace(
      /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+|[₀₁₂₃₄₅₆₇₈₉₊₋]+/g,
      (m) =>
        (/[₀-₉₊₋]/.test(m) ? "_" : "^") +
        "{" +
        [...m].map((x) => scripts[x]).join("") +
        "}",
    );
const number = "\\d+(?:\\.\\d+)?";
// Fractions bind before implicit multiplication, e.g. 4/3x² is (4/3)x².
const atom =
  "(?:\\((?:[^()\\n]{1,80})\\)|(?:" +
  number +
  ")?\\\\sqrt\\{[^{}]{1,80}\\}|" +
  number +
  "|[a-zA-Z](?:[²³]|\\^\\d+)?)";
const fraction = new RegExp("(" + atom + ")\\s*[/／⁄]\\s*(" + atom + ")", "g");
function ordinary(s: string): string {
  const val = s
    .replace(/[（]/g, "(")
    .replace(/[）]/g, ")")
    .replace(
      /√\s*(?:\(([^()]+)\)|(\d+(?:\.\d+)?|[a-zA-Zπ][²³]?))/g,
      (_, a, b) => "\\sqrt{" + (a || b) + "}",
    );
  const ungroup = (v: string) =>
    v.startsWith("(") && v.endsWith(")") ? ordinary(v.slice(1, -1)) : v;
  return normalize(
    val.replace(fraction, (_, a, b, index) => {
      if (/^(?:km|m|cm|kg|g|N|J)$/i.test(a) && /^[shg]$/i.test(b)) return _;
      if (/[\d/]/.test(val[index - 1] || "") || val[index + _.length] === "/")
        return _;
      return "\\frac{" + ungroup(a) + "}{" + ungroup(b) + "}";
    }),
  );
}
type Part = { raw: string; tex?: string; display?: boolean };
const author =
  /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$|\\(?:d?frac|tfrac|sqrt|binom|vec|overline|mathrm|text|sin|cos|tan|alpha|beta|theta|pi|leq?|geq?|times|cdot|div|pm|angle|sum|int|infty)\b(?:\[[^\]\n]*\])?(?:\s*\{(?:[^{}\n]|\{(?:[^{}\n]|\{[^{}\n]*\})*\})*\}){0,2}/g;
const run =
  /(?:[a-zA-Z0-9√π²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉⁺⁻₊₋=+\-−×÷/／⁄·()（）^_{}<>≤≥≠±∠°]|(?<=\d)\.(?=\d))+(?:[ \t]+(?:[a-zA-Z0-9√π²³⁰¹⁴⁵⁶⁷⁸⁹₀-₉⁺⁻₊₋=+\-−×÷/／⁄·()（）^_{}<>≤≥≠±∠°]|(?<=\d)\.(?=\d))+)*/g;
export function splitMath(input: string) {
  const parts: Part[] = [];
  const plain = (t: string) => {
    if (t) parts.push({ raw: t });
  };
  function legacy(text: string) {
    let i = 0;
    for (const m of text.matchAll(run)) {
      const token = m[0];
      // Avoid dates, file names, abbreviations and rates such as m/s.
      if (
        !/√|[⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉π]|[a-zA-Z0-9][_^][{0-9a-zA-Z]|[a-zA-Z]\s*[=<>≤≥]|[/／⁄]/.test(
          token,
        ) ||
        /[a-zA-Z]{4,}|_{2,}|\d+\/\d+\/\d+/.test(token)
      )
        continue;
      if (
        /^(?:km|m|cm|kg|N|g|J)\/[a-zA-Z]/.test(token.trim()) ||
        /^\d+\s+(?:km|m|cm|kg|N|g|J)\//.test(token.trim())
      )
        continue;
      let tex = ordinary(token);
      if (tex === token && token.includes("/")) continue;
      plain(text.slice(i, m.index));
      i = m.index + token.length;
      parts.push({ raw: token, tex });
    }
    plain(text.slice(i));
  }
  let cursor = 0;
  const text = input.replace(/\u000crac(?=\{)/g, "\\frac");
  for (const m of text.matchAll(author)) {
    legacy(text.slice(cursor, m.index));
    const body = m[1] || m[2] || m[3] || m[4] || m[0];
    if (m[4] && !/[\\^_=+*/0-9]/.test(body) && body.length > 16) plain(m[0]);
    else
      parts.push({
        raw: m[0],
        tex: body.includes("\\") ? normalize(body) : ordinary(body),
        display: !!(m[1] || m[2]),
      });
    cursor = m.index + m[0].length;
  }
  legacy(text.slice(cursor));
  return parts;
}
const cache = new Map<string, HTMLElement>();
export function mathNodes(input: string) {
  const nodes: Node[] = [];
  for (const { raw, tex, display } of splitMath(input)) {
    if (!tex || tex.length > 2200) {
      nodes.push(document.createTextNode(raw));
      continue;
    }
    const key = (display ? "d" : "i") + raw;
    let el = cache.get(key);
    if (!el) {
      el = document.createElement("span");
      el.className = "math-fragment" + (display ? " math-line" : "");
      el.setAttribute("aria-label", raw);
      try {
        katex.render((display ? "\\displaystyle " : "") + tex, el, {
          output: "html",
          throwOnError: true,
          strict: "ignore",
          trust: false,
          maxExpand: 180,
          maxSize: 16,
          displayMode: false,
        });
      } catch {
        nodes.push(document.createTextNode(raw));
        continue;
      }
      if (cache.size >= 400) cache.delete(cache.keys().next().value!);
      cache.set(key, el);
    }
    nodes.push(el.cloneNode(true));
  }
  return nodes;
}
export const MathText = memo(function MathText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    ref.current!.replaceChildren(...mathNodes(text));
  }, [text]);
  return <span ref={ref} className="math-text" />;
});
