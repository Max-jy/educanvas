// All paths and labels come from the bundled teaching diagrams, never from model output.
export const plates = {
  terrain: "等高线地形图",
  climate: "气温与降水",
  water: "水循环",
  cell: "植物细胞",
  web: "食物网",
};
export type Plate = keyof typeof plates;
const text = (x: number, y: number, s: string | number, size = 13) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" font-size="' +
  size +
  '" paint-order="stroke" stroke="white" stroke-width="3" fill="#16283d" text-anchor="middle">' +
  s +
  "</text>";
function path(d: string, arrow = false) {
  return (
    '<path d="' +
    d +
    '" fill="none" ' +
    (arrow ? 'marker-end="url(#end)"' : "") +
    "/>"
  );
}
function terrain() {
  const rings = Array.from({ length: 5 }, (_, i) => {
    const x = 158 - i * 11,
      a = 129 - i * 18,
      b = 75 - i * 13;
    return (
      '<ellipse cx="' +
      x +
      '" cy="92" rx="' +
      a +
      '" ry="' +
      b +
      '" stroke="#466b59" fill="hsl(144,24%,' +
      (96 - 6 * i) +
      '%)"/>' +
      text(x + a, 96, 100 + i * 100, 12)
    );
  }).join("");
  return (
    rings +
    text(109, 96, "▲", 11) +
    text(52, 62, "甲") +
    text(241, 62, "乙") +
    path("M323 69V29", true) +
    text(323, 20, "北") +
    path("M286 145v6h56v-6") +
    text(313, 168, "1 km", 12) +
    text(53, 176, "海拔 / m", 12)
  );
}
function climate() {
  const rain = [8, 12, 28, 54, 80, 130, 180, 150, 80, 42, 18, 10],
    t = [-4, 0, 7, 15, 21, 25, 28, 26, 21, 14, 6, -1];
  let o = text(30, 15, "℃") + text(326, 15, "mm") + path("M44 26V146H316V26");
  for (let i = 0; i <= 4; i++)
    o +=
      text(28, 150 - i * 30, i * 10 - 10, 11) +
      text(333, 150 - i * 30, i * 50, 11) +
      '<path stroke="#c5d1dd" stroke-dasharray="3 4" d="M44 ' +
      (146 - i * 30) +
      'h272"/>';
  rain.forEach((n, i) => {
    o +=
      '<rect x="' +
      (48 + i * 22.5) +
      '" y="' +
      (146 - 0.6 * n) +
      '" width="15" height="' +
      0.6 * n +
      '" fill="#afcfe7" stroke="#517e9e"/>' +
      text(55 + i * 22.5, 162, i + 1, 11);
  });
  return (
    o +
    '<polyline points="' +
    t.map((v, i) => [55 + i * 22.5, 116 - v * 3].join(",")).join(" ") +
    '" fill="none" stroke="#9a4635" stroke-width="2.2"/>' +
    t
      .map(
        (v, i) =>
          '<circle cx="' +
          (55 + i * 22.5) +
          '" cy="' +
          (116 - v * 3) +
          '" r="2.5" fill="#9a4635"/>',
      )
      .join("") +
    text(335, 162, "月", 11) +
    text(178, 180, "折线为月均温，柱形为月降水量", 12)
  );
}
function cell() {
  const chloroplast = (x: number, y: number, a: number) =>
    '<g transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    a +
    ')"><ellipse rx="15" ry="7" fill="#a6cdb3" stroke="#396650"/><path d="M-8 -3v6m3 -6v6m3 -6v6m5 -6v6m3 -6v6m3 -6v6" stroke="#396650"/></g>';
  return (
    '<rect x="74" y="12" width="211" height="158" rx="29" fill="#dfedde" stroke-width="4" stroke="#426453"/><rect x="80" y="18" width="199" height="146" rx="24" fill="#fff8e9"/><path d="M112 53Q111 39 141 39H233Q257 40 253 73L246 125Q242 143 208 140L174 135Q166 95 126 92Q108 82 112 53Z" fill="#ddeff8" stroke="#557d95"/><circle cx="123" cy="124" r="23" fill="#dbd7f0"/><circle cx="120" cy="120" r="8" fill="#867eaf"/>' +
    chloroplast(104, 37, -22) +
    chloroplast(201, 28, 0) +
    chloroplast(266, 80, 80) +
    chloroplast(92, 85, 74) +
    chloroplast(224, 151, 0) +
    path("M74 50H41M103 119H41M201 28h0M267 81H313M211 103L289 129H313") +
    text(30, 55, "①", 17) +
    text(30, 124, "②", 17) +
    text(325, 86, "③", 17) +
    text(325, 134, "④", 17)
  );
}
function web() {
  const node = (x: number, y: number, label: string) =>
    '<rect x="' +
    (x - 29) +
    '" y="' +
    (y - 14) +
    '" width="58" height="28" rx="8" fill="#edf3f5" stroke="#607487"/>' +
    text(x, y + 5, label, 14);
  return (
    path("M58 79L101 46", true) +
    path("M58 108L101 138", true) +
    path("M158 32H201", true) +
    path("M253 46L298 79", true) +
    path("M159 144L291 102", true) +
    node(39, 94, "草") +
    node(131, 32, "蝗虫") +
    node(131, 152, "鼠") +
    node(231, 32, "鸟") +
    node(322, 94, "鹰")
  );
}
function water() {
  return (
    '<path d="M0 130H154V182H0" fill="#d6e9f7" stroke="#3674a2"/><path d="M115 182L149 128L182 114L270 72L340 135L360 140V182" fill="#e5ebd5"/><path d="M261 80Q225 100 218 116T183 131L128 143" stroke="#548cba" stroke-width="6" fill="none"/>' +
    [57, 239]
      .map(
        (x) =>
          '<path transform="translate(' +
          x +
          ' 23)" d="M-13 29Q-27 13 -8 10Q4 -9 22 7Q44 6 39 24L34 29Z" fill="#eef3f7"/>',
      )
      .join("") +
    path("M68 121V59", true) +
    path("M107 38H211", true) +
    path("M251 57V78", true) +
    path("M225 118L160 142", true) +
    text(51, 96, "①", 16) +
    text(160, 29, "②", 16) +
    text(232, 72, "③", 16) +
    text(199, 151, "④", 16) +
    text(66, 163, "海洋") +
    text(285, 162, "陆地")
  );
}
export function plateSrc(key: Plate) {
  const draw = { cell, climate, terrain, web, water };
  if (!Object.hasOwn(draw, key)) return "";
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="184" viewBox="0 0 360 184"><defs><marker id="end" orient="auto" markerWidth="7" markerHeight="7" refX="6" refY="3.5"><path d="M0 0L7 3.5L0 7Z" fill="#20334b"/></marker></defs><rect width="360" height="184" fill="white"/><g stroke="#20334b" stroke-width="1.5" font-family="Arial, Microsoft YaHei, sans-serif">' +
        draw[key]() +
        "</g></svg>",
    )
  );
}
