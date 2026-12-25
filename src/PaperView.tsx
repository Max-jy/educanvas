import { figureSrc, names } from "./figures";
import { useRef, useLayoutEffect } from "react";
import { typeOf, sum } from "./Exam";
import type { Paper } from "./Exam";
import { mathNodes } from "./MathText";
import { checks } from "./board";
export const formats = [
  { name: "A4 竖版 · 单栏", w: 210, h: 297, seal: false },
  { name: "A4 横版 · 双栏", w: 297, h: 210, seal: false },
  { name: "A3 横版 · 双栏", w: 420, h: 297, seal: true },
  { name: "B4 竖版 · 单栏", w: 257, h: 364, seal: false },
  { name: "B4 横版 · 双栏", w: 364, h: 257, seal: true },
  { name: "8 开横版 · 双栏", w: 368, h: 260, seal: true },
  { name: "16 开竖版 · 单栏", w: 184, h: 260, seal: false },
  { name: "B5 竖版 · 单栏", w: 182, h: 257, seal: false },
];
// Millimetres, shared by paper preview and Word. Keep dense diagrams at full size.
export function figureLayout(
  width: number,
  size: number,
  stem: string,
  big: boolean,
) {
  const maxWidth = Math.min(width - 3, big ? 112 : 80);
  const beside = Math.min(maxWidth, Math.floor(width * 0.42));
  const inline =
    beside >= maxWidth * 0.8 &&
    width - beside - 6 >= (size * 25.4 * 18) / 96 &&
    stem.length <= 200 &&
    stem.split("\n").length <= 6 &&
    !/\$\$|\\\[|[!-~]{24}/.test(stem);
  return { inline, width: inline ? beside : maxWidth, height: big ? 71 : 41 };
}
export function optionColumns(choices: string[], width: number, size: number) {
  const longest = Math.max(
    ...choices.map((c) => c.replace(/[^\x00-\xff]/g, "aa").length),
  );
  const narrow = width < 130 || size > 18;
  if (choices.some((v) => v.includes("\n"))) return 1;
  return longest <= (narrow ? 9 : 14)
    ? 4
    : longest <= (narrow ? 18 : 32)
      ? 2
      : 1;
}
function block(cls: string, text = "") {
  const el = document.createElement("div");
  el.className = "ep-" + cls;
  if (["stem", "option", "solution", "answer", "notes"].includes(cls))
    el.append(...mathNodes(text));
  else el.textContent = text;
  return el;
}
function paginate(
  root: HTMLElement,
  p: Paper,
  teacher: boolean,
  sheet: boolean,
) {
  root.replaceChildren();
  const layout = formats[p.layout],
    cols = layout.w > layout.h ? 2 : 1,
    seal = p.seal && !teacher,
    sealWidth = p.sealWidth || 22,
    width =
      (layout.w - 30 - (seal ? sealWidth - 5 : 0) - (cols - 1) * 13) / cols;
  const title = (p.title.trim() || "未命名试卷") + (sheet ? " · 答题卡" : "");
  let page: HTMLElement,
    area: HTMLElement,
    count = 0;
  const foot: HTMLElement[] = [];
  function advance() {
    if (count % cols === 0) {
      const wrap = block("frame");
      page = block("page");
      if (p.compact) page.classList.add("ep-compact");
      wrap.append(page);
      root.append(wrap);
      page.style.cssText =
        "width:" +
        layout.w +
        "mm;height:" +
        layout.h +
        "mm;font-size:" +
        p.size +
        "px;grid-template-columns:repeat(" +
        cols +
        ",minmax(0,1fr));padding-left:" +
        (seal ? sealWidth + 10 : 15) +
        "mm";
      if (seal) {
        const line = block("seal", "密　　　封　　　线");
        line.style.left = sealWidth + "mm";
        if (p.fields) {
          const ident = block("ident", p.fields);
          ident.style.right = sealWidth / 2 + 2 + "mm";
          line.append(ident);
        }
        page.append(line);
      }
    }
    const col = block("column");
    page.append(col);
    col.append(
      block("meta", teacher ? "教师版 · 含答案与解析" : p.subtitle || ""),
    );
    area = block("content");
    const f = block("foot");
    f.dataset.page = String(Math.floor(count / cols) + 1);
    foot.push(f);
    col.append(area, f);
    count++;
  }
  advance();
  const header = block("header");
  header.append(block("title", title));
  if (teacher && p.subtitle) header.append(block("sub", p.subtitle));
  header.append(
    block(
      "sub",
      [
        p.time ? "考试时间 " + p.time + " 分钟" : "",
        "满分 " + sum(p.entries) + " 分",
        "共 " + p.entries.length + " 题",
      ]
        .filter(Boolean)
        .join("　　　"),
    ),
  );
  if (p.fields && !teacher && !seal) header.append(block("fields", p.fields));
  if (p.notes) header.append(block("notes", p.notes));
  const sections = [...new Set(p.entries.map((e) => typeOf(e.q)))];
  const numerals = "一二三四五六七八九十";
  if (
    p.scoring !== false &&
    !teacher &&
    p.entries.length &&
    p.group &&
    sections.length <= 8
  ) {
    const table = block("totals");
    table.style.gridTemplateColumns =
      "repeat(" + (sections.length + 2) + ",1fr)";
    for (const t of [
      "题号",
      ...sections.map((_, n) => numerals[n]),
      "总分",
      "得分",
      ...sections.map(() => ""),
      "",
    ])
      table.append(block("cell", t));
    header.append(table);
  }
  area!.append(header);
  // On narrow sheets a long instruction block can exceed the entire first column.
  const overflow = () => area.scrollHeight > area.clientHeight + 1;
  function splitParagraph(part: HTMLElement, advancePart: () => HTMLElement) {
    // Keep each typeset expression atomic when breaking a long paragraph.
    let text: (string | ChildNode)[] = [...part.childNodes].flatMap<
      string | ChildNode
    >((n) =>
      n.nodeType === Node.TEXT_NODE ? Array.from(n.textContent || "") : [n],
    );
    let current = part;
    while (text.length && overflow()) {
      let lo = 0,
        hi = text.length;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        current.replaceChildren(...text.slice(0, mid));
        if (overflow()) hi = mid;
        else lo = mid;
      }
      if (!lo) lo = 1;
      current.replaceChildren(...text.slice(0, lo));
      text = text.slice(lo);
      if (text.length) {
        const dest = advancePart();
        current = part.cloneNode(false) as HTMLElement;
        current.replaceChildren(...text);
        dest.append(current);
      }
    }
  }
  if (overflow()) {
    const parts = [...header.children] as HTMLElement[];
    header.replaceChildren();
    let head = header;
    const nextHeader = () => {
      advance();
      head = block("header");
      area!.append(head);
      return head;
    };
    for (const part of parts) {
      head.append(part);
      if (!overflow()) continue;
      if (
        head.childElementCount > 1 &&
        part.offsetHeight <= area!.clientHeight
      ) {
        part.remove();
        nextHeader().append(part);
      }
      if (overflow() && part.classList.contains("ep-notes"))
        splitParagraph(part, nextHeader);
    }
  }
  if (!p.entries.length)
    area!.append(block("empty", "添加试题后，试卷将在此自动排版"));
  let section = 0;

  p.entries.forEach((e, n) => {
    if (n && e.breakBefore) {
      if (cols === 2 && count % 2) count++;
      advance();
    }
    const q = e.q,
      t = typeOf(q);
    const group = p.group && (!n || typeOf(p.entries[n - 1].q) !== t);
    const groupEntries = p.entries.filter((row) => typeOf(row.q) === t);
    const heading = group
      ? block(
          "section",
          ("一二三四五六七八九十"[section++] || section) +
            "、" +
            t +
            "（共 " +
            groupEntries.length +
            " 题，" +
            sum(groupEntries) +
            " 分）",
        )
      : null;
    if (heading) {
      const name = heading.textContent!;
      heading.replaceChildren();
      if (p.scoring !== false && !teacher) {
        const box = block("scorebox");
        for (const t of ["得分", "评卷人", "", ""])
          box.append(block("cell", t));
        heading.append(box);
      }
      heading.append(block("section-title", name));
    }
    const chunk = block("question");
    chunk.dataset.qid = q.id;
    const marker = q.tag.includes("示例") ? "【示例】" : "";
    const prefix =
      n + 1 + ". " + (e.points !== null ? "（" + e.points + " 分）" : "");
    if (sheet) {
      const line = block("response", prefix);
      if (q.choices)
        q.choices.forEach((_, i) =>
          line.append(block("bubble", "[ " + "ABCD"[i] + " ]")),
        );
      else if (!e.space) line.append(block("line"));
      chunk.append(line);
    } else {
      const stem = block("stem", prefix + marker + q.stem);
      chunk.append(stem);
      const src = figureSrc(q.figure);
      if (src && q.figure) {
        const picture = document.createElement("img");
        const big = !!(q.figure.type === "upload" && q.figure.generated);
        const box = figureLayout(width, p.size, q.stem, big);
        picture.className = "ep-figure" + (big ? " ai-picture" : "");
        picture.alt = names[q.figure.type] + "示意图";
        picture.src = src;
        if (box.inline) {
          const row = block("illustrated");
          row.style.gridTemplateColumns = "minmax(0,1fr) " + box.width + "mm";
          row.append(stem, picture);
          chunk.append(row);
        } else chunk.append(picture);
      }
      if (q.choices?.length) {
        const opts = block("options");
        const across = optionColumns(q.choices, width, p.size);
        opts.style.gridTemplateColumns = "repeat(" + across + ",minmax(0,1fr))";
        q.choices.forEach((v, i) =>
          opts.append(block("option", "ABCD"[i] + ". " + v)),
        );
        chunk.append(opts);
      }
    }
    if (teacher) {
      chunk.append(
        block("answer", "参考答案　" + q.answer),
        block("solution", "解析　" + q.solution),
      );
      for (const warning of checks(q)) chunk.append(block("warning", warning));
    } else if (!sheet || !q.choices)
      for (let i = 0; i < e.space; i++) {
        const line = block("blank");
        line.style.height = (p.lineHeight || 8) + "mm";
        line.style.borderBottomStyle =
          p.answerStyle === "blank" ? "none" : p.answerStyle || "dotted";
        chunk.append(line);
      }
    const used = area.childElementCount;
    if (heading) area.append(heading);
    area.append(chunk);
    const row = chunk.querySelector<HTMLElement>(".ep-illustrated");
    if (row) {
      const stem = row.firstElementChild!;
      if (
        stem.scrollWidth > stem.clientWidth + 1 ||
        row.offsetHeight > area.clientHeight
      )
        row.replaceWith(...row.children);
    }
    if (!overflow()) return;
    const totalHeight = chunk.offsetHeight + (heading?.offsetHeight || 0);
    const room = area.clientHeight - (area.scrollHeight - chunk.offsetHeight);
    // Keep ordinary questions whole. An oversized item should use the available space first.
    if (
      used &&
      (totalHeight <= area.clientHeight + 1 ||
        room < Math.max(96, p.size * 5, row?.offsetHeight || 0))
    ) {
      heading?.remove();
      chunk.remove();
      advance();
      if (heading) area.append(heading);
      area.append(chunk);
      if (!overflow()) return;
    }
    // Split exceptional oversized questions between blocks or at measured grapheme boundaries.
    const parts = [...chunk.children].flatMap((part) =>
      part.classList.contains("ep-options") ? [...part.children] : [part],
    ) as HTMLElement[];
    chunk.replaceChildren();
    let dest: HTMLElement = chunk;
    const next = () => {
      advance();
      dest = chunk.cloneNode(false) as HTMLElement;
      area.append(dest);
      dest.append(block("continued", "第 " + (n + 1) + " 题（续）"));
    };
    for (const part of parts) {
      dest.append(part);
      if (!overflow()) continue;
      part.remove();
      if (
        dest.childElementCount > 1 ||
        dest.firstElementChild?.className === "ep-stem"
      )
        next();
      dest.append(part);
      if (!overflow()) continue;
      splitParagraph(part, () => {
        next();
        return dest;
      });
    }
  });
  foot.forEach(
    (f) =>
      (f.textContent =
        title.slice(0, 32) +
        "　·　第 " +
        f.dataset.page +
        " 页 / 共 " +
        Math.ceil(count / cols) +
        " 页"),
  );
}
export function PaperView({
  paper,
  teacher,
  sheet,
  metrics,
  zoom,
  selected,
  pick,
  title,
  edit,
}: {
  paper: Paper;
  teacher: boolean;
  sheet: boolean;
  metrics: (v: { pages: number; percent: number }) => void;
  zoom: number;
  selected: string;
  pick: (s: string) => void;
  title: () => void;
  edit: (s: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    fmt = formats[paper.layout];
  const highlight = useRef(selected);
  highlight.current = selected;
  useLayoutEffect(() => {
    const root = ref.current!;
    let disposed = false;
    const mark = () =>
      root
        .querySelectorAll<HTMLElement>("[data-qid]")
        .forEach((el) =>
          el.classList.toggle("chosen", el.dataset.qid === highlight.current),
        );
    const size = () => {
      const width = (fmt.w * 96) / 25.4,
        s = zoom
          ? zoom / 100
          : Math.min(1.15, Math.max(0.1, (root.clientWidth - 40) / width));
      const frames = root.querySelectorAll<HTMLElement>(".ep-frame");
      metrics({ pages: frames.length, percent: Math.round(s * 100) });
      frames.forEach((f) => {
        f.style.width = width * s + "px";
        f.style.height = ((fmt.h * 96) / 25.4) * s + "px";
        (f.firstElementChild as HTMLElement).style.transform =
          "scale(" + s + ")";
      });
    };
    const render = () => {
      if (disposed) return;
      paginate(root, paper, teacher, sheet);
      size();
      mark();
    };
    render();
    if (document.fonts.status === "loading") document.fonts.ready.then(render);
    const obs = new ResizeObserver(size);
    obs.observe(root);
    return () => {
      disposed = true;
      obs.disconnect();
    };
  }, [paper, teacher, sheet, zoom, metrics]);
  useLayoutEffect(() => {
    ref.current
      ?.querySelectorAll<HTMLElement>("[data-qid]")
      .forEach((el) =>
        el.classList.toggle("chosen", el.dataset.qid === selected),
      );
  }, [selected]);
  return (
    <>
      <style>
        {"@media print{@page {size:" + fmt.w + "mm " + fmt.h + "mm;margin:0}}"}
      </style>
      <div
        className="exam-sheets print"
        ref={ref}
        onClick={(e) => {
          const el = e.target as HTMLElement;
          if (el.closest(".ep-header")) title();
          const id = el.closest<HTMLElement>("[data-qid]")?.dataset.qid;
          if (id) pick(id);
        }}
        onDoubleClick={(e) => {
          const id = (e.target as HTMLElement).closest<HTMLElement>(
            "[data-qid]",
          )?.dataset.qid;
          if (id) edit(id);
        }}
      />
    </>
  );
}
