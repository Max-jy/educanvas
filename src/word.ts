import { strToU8, zipSync } from "fflate";
import { sum, typeOf, type Paper } from "./Exam";
import { figureLayout, formats, optionColumns } from "./PaperView";
import { figureSrc } from "./figures";
import { rich, xml, run } from "./officeMath";

const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  pkg = "http://schemas.openxmlformats.org/package/2006";
const ns =
  ' xmlns:w="' +
  w +
  '" xmlns:r="' +
  r +
  '" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const rel = (id: string, type: string, target: string) =>
  '<Relationship Id="' +
  id +
  '" Type="' +
  r +
  "/" +
  type +
  '" Target="' +
  target +
  '"/>';
const rels = (list: string) =>
  '<Relationships xmlns="' +
  pkg +
  '/relationships">' +
  list +
  "</Relationships>";
const tw = (mm: number) => Math.round((mm * 1440) / 25.4);
const emu = (mm: number) => Math.round(mm * 36000);
const centered = '<w:jc w:val="center"/>';
const keep = "<w:keepNext/>";
const pageStart = "<w:pageBreakBefore/>";
const p = (content: string, props = "") =>
  "<w:p><w:pPr>" + props + "</w:pPr>" + content + "</w:p>";
const spacing = (before: number, after: number, line = 300) =>
  '<w:spacing w:before="' +
  before +
  '" w:after="' +
  after +
  '" w:line="' +
  line +
  '" w:lineRule="auto"/>';
function table(rows: string[][], width: number, font: number) {
  const col = Math.floor(width / rows[0].length);
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((t) => "<w:" + t + ' w:val="single" w:sz="5" w:color="454545"/>')
    .join("");
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="' +
    col * rows[0].length +
    '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' +
    border +
    '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
    rows[0].map(() => '<w:gridCol w:w="' + col + '"/>').join("") +
    "</w:tblGrid>" +
    rows
      .map(
        (row, i) =>
          '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="370" w:hRule="atLeast"/></w:trPr>' +
          row
            .map(
              (v) =>
                '<w:tc><w:tcPr><w:tcW w:w="' +
                col +
                '" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>' +
                p(run(v, i === 0, font), keep + spacing(0, 0, 240) + centered) +
                "</w:tc>",
            )
            .join("") +
          "</w:tr>",
      )
      .join("") +
    "</w:tbl>"
  );
}
// A borderless row keeps the figure with the question and clear of the answer area.
function illustrated(
  stem: string,
  picture: string,
  width: number,
  imageWidth: number,
) {
  const right = tw(imageWidth + 1);
  const left = tw(width) - right;
  const cell = (content: string, w: number) =>
    '<w:tc><w:tcPr><w:tcW w:w="' +
    w +
    '" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>' +
    content +
    "</w:tc>";
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="' +
    tw(width) +
    '" w:type="dxa"/>' +
    '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    '<w:tblGrid><w:gridCol w:w="' +
    left +
    '"/><w:gridCol w:w="' +
    right +
    '"/></w:tblGrid>' +
    "<w:tr><w:trPr><w:cantSplit/></w:trPr>" +
    cell(stem, left) +
    cell(picture, right) +
    "</w:tr></w:tbl>"
  );
}
function answers(lines: number, paper: Paper, width: number) {
  const style =
    paper.answerStyle === "blank"
      ? "nil"
      : paper.answerStyle === "solid"
        ? "single"
        : "dotted";
  const border = (tag: string) =>
    "<w:" + tag + ' w:val="' + style + '" w:sz="5" w:color="A6A6A6"/>';
  const row =
    '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' +
    tw(paper.lineHeight || 8) +
    '" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="' +
    tw(width) +
    '" w:type="dxa"/></w:tcPr>' +
    p("", spacing(0, 0, 240)) +
    "</w:tc></w:tr>";
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="' +
    tw(width) +
    '" w:type="dxa"/><w:tblBorders>' +
    border("bottom") +
    border("insideH") +
    '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="' +
    tw(width) +
    '"/></w:tblGrid>' +
    row.repeat(lines) +
    "</w:tbl>"
  );
}
function options(values: string[], width: number, font: number) {
  const across = optionColumns(values, width, font);
  const tabs = Array.from(
    { length: across - 1 },
    (_, i) =>
      '<w:tab w:val="left" w:pos="' +
      tw(4 + ((i + 1) * (width - 4)) / across) +
      '"/>',
  ).join("");
  let out = "";
  for (let n = 0; n < values.length; n += across) {
    const row = values
      .slice(n, n + across)
      .map((v, i) => run("ABCD"[n + i] + ". ") + rich(v))
      .join("<w:r><w:tab/></w:r>");
    out += p(
      row,
      (n + across < values.length && values.join("").length < 280 ? keep : "") +
        (tabs ? "<w:tabs>" + tabs + "</w:tabs>" : "") +
        spacing(0, 45) +
        '<w:ind w:left="240"/>',
    );
  }
  return out;
}
function drawing(id: number, width: number, height: number, left?: number) {
  const sz = ' cx="' + emu(width) + '" cy="' + emu(height) + '"';
  const picture =
    "<wp:extent" +
    sz +
    '/><wp:effectExtent l="0" t="0" r="0" b="0"/>' +
    (left === undefined ? "" : "<wp:wrapNone/>") +
    '<wp:docPr id="' +
    id +
    '" name="Picture ' +
    id +
    '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' +
    id +
    '" name="image' +
    id +
    '.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="pic' +
    id +
    '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext' +
    sz +
    '/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>';
  const item =
    left === undefined
      ? '<wp:inline distT="0" distB="0" distL="0" distR="0">' +
        picture +
        "</wp:inline>"
      : '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' +
        emu(left) +
        '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' +
        emu(12) +
        "</wp:posOffset></wp:positionV>" +
        picture +
        "</wp:anchor>";
  return "<w:r><w:drawing>" + item + "</w:drawing></w:r>";
}
async function raster(img: HTMLImageElement) {
  const scale = Math.min(
    img.src.startsWith("data:") ? 4 : 1,
    1800 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function bytes(c: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error("图片转换失败")))),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
function sealStrip(width: number, height: number, fields: string) {
  const c = document.createElement("canvas");
  c.width = Math.round(width * 12);
  c.height = Math.round(height * 12);
  const g = c.getContext("2d")!;
  g.translate(0, c.height);
  g.rotate(-Math.PI / 2);
  g.textAlign = "center";
  g.fillStyle = "#333";
  g.font = '42px SimSun,"Microsoft YaHei"';
  g.fillText(fields, c.height / 2, 48, c.height - 30);
  g.setLineDash([19, 12]);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, c.width - 49);
  g.lineTo(c.height, c.width - 49);
  g.stroke();
  g.font = '36px SimSun,"Microsoft YaHei"';
  g.fillText(
    "密　　　　封　　　　线　　　　内　　　　请　　　　勿　　　　答　　　　题",
    c.height / 2,
    c.width - 8,
    c.height - 40,
  );
  return c;
}
export async function wordFile(paper: Paper, variant: string) {
  const teacher = variant === "教师版",
    sheet = variant === "答题卡",
    f = formats[paper.layout],
    cols = f.w > f.h ? 2 : 1;
  const seal = !teacher && paper.seal,
    left = seal ? (paper.sealWidth || 22) + 10 : 15;
  const width = (f.w - left - 15 - (cols - 1) * 13) / cols;
  const size = Math.round(1.5 * paper.size),
    title = (paper.title.trim() || "未命名试卷") + (sheet ? " · 答题卡" : "");
  const files: Record<string, Uint8Array> = {};
  const put = (name: string, data: string) =>
    (files[name] = strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + data,
    ));
  const types = [
    ["document", "document.main"],
    ["styles", "styles"],
    ["header1", "header"],
    ["footer1", "footer"],
  ];
  put(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      types
        .map(
          ([name, type]) =>
            '<Override PartName="/word/' +
            name +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' +
            type +
            '+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  put("_rels/.rels", rels(rel("doc", "officeDocument", "word/document.xml")));
  let links =
    rel("style", "styles", "styles.xml") +
    rel("head", "header", "header1.xml") +
    rel("foot", "footer", "footer1.xml");
  const defaultFont =
    '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体"/><w:sz w:val="' +
    size +
    '"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/>';
  const headline = (style: string, name: string, font: number, props: string) =>
    '<w:style w:type="paragraph" w:styleId="' +
    style +
    '"><w:name w:val="' +
    name +
    '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr>' +
    keep +
    "<w:keepLines/>" +
    props +
    '</w:pPr><w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="' +
    font +
    '"/></w:rPr></w:style>';
  put(
    "word/styles.xml",
    '<w:styles xmlns:w="' +
      w +
      '"><w:docDefaults><w:rPrDefault><w:rPr>' +
      defaultFont +
      '</w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/>' +
      spacing(0, 60, paper.compact ? 265 : 316) +
      "</w:pPr><w:rPr>" +
      defaultFont +
      "</w:rPr></w:style>" +
      headline(
        "Title",
        "Title",
        Math.min(42, Math.round(size * 1.56)),
        spacing(0, 130) + centered,
      ) +
      headline(
        "Heading1",
        "heading 1",
        size + 2,
        spacing(185, 70) + '<w:outlineLvl w:val="0"/>',
      ) +
      "</w:styles>",
  );
  let strip = "";
  if (seal) {
    const sw = left - 15,
      sh = f.h - 24;
    files["word/media/seal.png"] = await bytes(sealStrip(sw, sh, paper.fields));
    put(
      "word/_rels/header1.xml.rels",
      rels(rel("pic1", "image", "media/seal.png")),
    );
    strip = drawing(1, sw, sh, 6);
  }
  put(
    "word/header1.xml",
    "<w:hdr" +
      ns +
      ">" +
      p(
        strip +
          run(
            teacher ? "教师版　含答案与解析" : paper.subtitle || "",
            false,
            17,
          ),
        spacing(0, 0, 240) + centered,
      ) +
      "</w:hdr>",
  );
  const field = (code: string) =>
    '<w:fldSimple w:instr=" ' +
    code +
    ' " w:dirty="true">' +
    run("1", false, 17) +
    "</w:fldSimple>";
  put(
    "word/footer1.xml",
    "<w:ftr" +
      ns +
      ">" +
      p(
        run(title.slice(0, 26) + "　　第 ", false, 17) +
          field("PAGE") +
          run(" 页 / 共 ", false, 17) +
          field("NUMPAGES") +
          run(" 页", false, 17),
        '<w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="999999"/></w:pBdr>' +
          spacing(0, 0, 240) +
          centered,
      ) +
      "</w:ftr>",
  );
  let body = p(run(title), '<w:pStyle w:val="Title"/>');
  if (teacher && paper.subtitle) body += p(run(paper.subtitle), centered);
  body += p(
    run(
      [
        paper.time ? "考试时间 " + paper.time + " 分钟" : "",
        "满分 " + sum(paper.entries) + " 分",
        "共 " + paper.entries.length + " 题",
      ]
        .filter(Boolean)
        .join("　　　"),
      false,
      Math.min(22, size),
    ),
    centered,
  );
  if (!teacher && !seal && paper.fields)
    body += p(
      run(paper.fields, false, Math.min(22, size)),
      spacing(90, 120) + centered,
    );
  if (paper.notes) body += p(rich(paper.notes), spacing(60, 100));
  const sections = [...new Set(paper.entries.map((e) => typeOf(e.q)))],
    numerals = "一二三四五六七八九十";
  const scoring = paper.scoring !== false && !teacher && paper.group;
  if (scoring && sections.length <= 8)
    body += table(
      [
        ["题号", ...sections.map((_, i) => numerals[i]), "总分"],
        ["得分", ...sections.map(() => ""), ""],
      ],
      tw(width * 0.92),
      18,
    );
  for (const [i, e] of paper.entries.entries()) {
    const q = e.q,
      t = typeOf(q),
      newSection = paper.group && (!i || typeOf(paper.entries[i - 1].q) !== t);
    const split = i && e.breakBefore ? pageStart : "";
    if (newSection) {
      const group = paper.entries.filter((row) => typeOf(row.q) === t);
      const label =
        (numerals[sections.indexOf(t)] || sections.indexOf(t) + 1) +
        "、" +
        t +
        "（共 " +
        group.length +
        " 题，" +
        sum(group) +
        " 分）";
      body += p(
        run(label) +
          (scoring ? run("　　得分 ______　评卷人 ______ ", false, 19) : ""),
        '<w:pStyle w:val="Heading1"/>' + split,
      );
    }
    const prefix =
      run(i + 1 + ". ", true) +
      run(e.points === null ? "" : "（" + e.points + " 分）");
    const lines = sheet && q.choices ? 0 : e.space;
    const props =
      (!newSection ? split : "") + spacing(paper.compact ? 55 : 110, 50);
    try {
      if (sheet) {
        body += p(
          prefix +
            run(
              q.choices
                ? q.choices.map((_, n) => "[ " + "ABCD"[n] + " ]").join("　　 ")
                : lines
                  ? ""
                  : "______________________",
            ),
          (lines ? keep : "") + props,
        );
      } else {
        const src = figureSrc(q.figure);
        if (q.figure && !src) throw Error("配图无效，请重新配图");
        const compact = q.stem.length < 330;
        const big = !!(q.figure?.type === "upload" && q.figure.generated);
        const box = src && figureLayout(width, paper.size, q.stem, big);
        const side = box && box.inline;
        const stem = p(
          prefix + rich((q.tag.includes("示例") ? "【示例】" : "") + q.stem),
          (compact && (src || q.choices?.length || lines || teacher)
            ? keep
            : "") +
            (compact ? "<w:keepLines/>" : "") +
            (side
              ? spacing(paper.compact ? 55 : 110, 50) + '<w:ind w:right="170"/>'
              : props),
        );
        if (src && box) {
          const img = new Image();
          img.src = src;
          try {
            await img.decode();
          } catch {
            throw Error("无法读取配图，请检查本机图片文件");
          }
          const id = i + 2,
            file = "media/question" + id + ".png";
          files["word/" + file] = await bytes(await raster(img));
          links += rel("pic" + id, "image", file);
          const scale = Math.min(
            box.width / img.naturalWidth,
            box.height / img.naturalHeight,
          );
          const picture = p(
            drawing(id, img.naturalWidth * scale, img.naturalHeight * scale),
            (q.choices?.length || lines ? keep : "") +
              spacing(40, 60, 240) +
              '<w:jc w:val="right"/>',
          );
          if (side) {
            if (split && !newSection)
              body += p(
                "",
                keep +
                  split +
                  '<w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/>',
              );
            body += illustrated(stem, picture, width, box.width);
          } else body += stem + picture;
        } else body += stem;
        if (q.choices?.length) body += options(q.choices, width, paper.size);
        if (teacher)
          body +=
            p(
              run("参考答案　", true) + rich(q.answer),
              keep + spacing(65, 30),
            ) + p(run("解析　", true) + rich(q.solution));
      }
    } catch (err) {
      throw Error("第 " + (i + 1) + " 题：" + (err as Error).message);
    }
    if (!teacher && lines) body += answers(lines, paper, width);
  }
  body +=
    '<w:sectPr><w:headerReference w:type="default" r:id="head"/><w:footerReference w:type="default" r:id="foot"/><w:pgSz w:w="' +
    tw(f.w) +
    '" w:h="' +
    tw(f.h) +
    '" w:orient="' +
    (cols === 2 ? "landscape" : "portrait") +
    '"/><w:pgMar w:top="' +
    tw(18) +
    '" w:right="' +
    tw(15) +
    '" w:bottom="' +
    tw(19) +
    '" w:left="' +
    tw(left) +
    '" w:header="' +
    tw(8) +
    '" w:footer="' +
    tw(8) +
    '" w:gutter="0"/><w:cols w:num="' +
    cols +
    '" w:space="' +
    tw(13) +
    '" w:equalWidth="1"/></w:sectPr>';
  put(
    "word/document.xml",
    "<w:document" + ns + "><w:body>" + body + "</w:body></w:document>",
  );
  put("word/_rels/document.xml.rels", rels(links));
  return new Blob([zipSync(files, { level: 5 }).slice().buffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
