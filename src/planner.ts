import { uid, type Question } from "./board";
import { autoFigure } from "./figures";
import { api } from "./api";
import { offlineTopics } from "./offlineTopics";
import type { ModelInfo } from "./ModelSettings";
export const types = [
  "单选题",
  "填空题",
  "判断题",
  "计算题",
  "简答题",
  "解答题",
];
export type Section = { format: string; count: number; points: number };
export type Plan = {
  title: string;
  grade: string;
  subject: string;
  edition: string;
  minutes: number;
  scope: string;
  level: string;
  sections: Section[];
};
export type Conversation = {
  log: { role: "teacher" | "assistant"; text: string }[];
  plan?: Plan;
  paperId?: string;
};
const basic = [
  { format: "单选题", count: 8, points: 5 },
  { format: "填空题", count: 4, points: 5 },
  { format: "解答题", count: 6, points: 15 },
];
export function total(p: Plan) {
  return p.sections.reduce((sum, s) => sum + s.count * s.points, 0);
}
export function quantity(p: Plan) {
  return p.sections.reduce((sum, s) => sum + s.count, 0);
}
export function validatePlan(p: Plan) {
  const good = (v: number, max: number) =>
    Number.isInteger(v) && v >= 1 && v <= max;
  if (
    !p ||
    ![p.title, p.subject, p.grade, p.scope].every(
      (v) => typeof v === "string" && v.trim(),
    ) ||
    !good(p.minutes, 600)
  )
    throw Error("请检查试卷标题、年级、学科、范围和时长。");
  if (
    !Array.isArray(p.sections) ||
    !p.sections.length ||
    p.sections.some(
      (s) =>
        !types.includes(s?.format) ||
        !good(s.count, 40) ||
        !good(s.points, 100),
    ) ||
    quantity(p) > 40 ||
    new Set(p.sections.map((s) => s.format)).size !== p.sections.length
  )
    throw Error(
      "每题型保留一组，题数和分值请填正整数，每卷最多 40 题，每题最多 100 分。",
    );
  return p;
}
function distribute(sections: Section[], target: number) {
  const sum = sections.reduce((v, s) => v + s.points * s.count, 0);
  if (sum === target) return sections;
  let states = new Map<number, { cost: number; items: Section[] }>([
    [0, { cost: 0, items: [] }],
  ]);
  for (const s of sections) {
    const next = new Map<number, { cost: number; items: Section[] }>();
    for (const [value, prev] of states)
      for (
        let i = 1;
        i <= Math.min(100, Math.floor((target - value) / s.count));
        i++
      ) {
        const k = value + i * s.count,
          cost =
            prev.cost + Math.pow(i - (s.points * target) / sum, 2) * s.count;
        if (!next.has(k) || next.get(k)!.cost > cost)
          next.set(k, { cost, items: [...prev.items, { ...s, points: i }] });
      }
    states = next;
  }
  const fit = states.get(target);
  if (!fit)
    throw Error(
      "当前题数无法按整数分值分配至 " + target + " 分，请同时指定题型和题数。",
    );
  return fit.items;
}
export function localPlan(message: string, old?: Plan): Plan {
  const s = message.replace(/\s/g, "");
  const subject =
    s.match(/地理|生物|数学|英语|语文|化学|物理|历史|政治/)?.[0] ||
    old?.subject ||
    "数学";
  if (old && old.subject !== subject) old = undefined;
  const grade =
    s.match(/(?:高|初)[一二三]|[一二三四五六七八九]年级|高中|初中/)?.[0] ||
    old?.grade ||
    (subject === "数学" ? "高二" : "初二");
  const edition =
    s.match(/人教(?:A|B)?版|北师大版|苏教版|沪教版/)?.[0] ??
    old?.edition ??
    "通用";
  const minutes = +(s.match(/(\d+)分钟/)?.[1] || old?.minutes || 120);
  const level =
    s.match(/基础|提高|适中|中等|较难|简单/)?.[0] || old?.level || "适中";
  const focus =
    subject === "地理"
      ? "等高线地形图、气候类型"
      : subject === "生物"
        ? "细胞的基本结构、食物链与食物网"
        : "数列、解析几何、空间向量、导数、概率";
  const topics = s.match(
    /(?:重点|围绕|范围|只考|侧重)(?:考查|考察|是|为|放在|改为)?[：:]?([^。；]+)/,
  )?.[1];
  const scope = topics || old?.scope || focus;
  const exam = s.match(/期末|期中|月考|单元|专项/)?.[0];
  const title =
    old &&
    !exam &&
    old.grade === grade &&
    old.subject === subject &&
    edition === old.edition
      ? old.title
      : (edition === "通用" ? "" : edition) +
        grade +
        subject +
        (exam || "综合") +
        "测试卷";
  let sections = (
    old?.sections ||
    (subject === "数学"
      ? basic
      : [
          { format: "单选题", count: 4, points: 5 },
          { format: "简答题", count: 2, points: 10 },
        ])
  ).map((v) => ({ ...v }));
  const match = [
    ...s.matchAll(
      /(?:(\d+)(?:道|个|题)(单选|选择|填空|判断|解答|简答|计算)题?|(单选|选择|填空|判断|解答|简答|计算)题?(?:改为|改成|调整为|共|设|为|保留)?(\d+)(?:道|个|题))(?:[，,]?每题(\d+)分)?/g,
    ),
  ];
  if (match.length >= 2 || s.includes("只要")) sections = [];
  for (const m of match) {
    const format = (m[2] || m[3]).replace("选择", "单选") + "题";
    const item = sections.find((v) => v.format === format) ?? {
      format,
      count: 0,
      points: /单选|判断|填空/.test(format) ? 5 : 10,
    };
    item.count = +(m[1] || m[4]);
    if (m[5]) item.points = +m[5];
    if (!sections.includes(item)) sections.push(item);
  }
  sections = sections.filter(
    (v) =>
      v.count &&
      !["去掉", "不要", "取消"].some((x) =>
        s.includes(x + v.format.slice(0, 2)),
      ),
  );
  const n = match.length ? 0 : Number(s.match(/(\d+)(?:道|题)/)?.[1] || 0);
  if (n) {
    const counts =
      n <= 2
        ? [n]
        : [
            Math.ceil(n * 0.5),
            Math.max(1, Math.floor(n * 0.25)),
            n - Math.ceil(n * 0.5) - Math.max(1, Math.floor(n * 0.25)),
          ];
    sections = basic
      .map((t, i) => ({ ...t, count: counts[i] }))
      .filter((t) => t.count);
  }
  const points = Number(
    s.match(/(?:总分|满分)(?:为|改为|改成|调整为)?(\d+)/)?.[1] ||
      s.replace(/每题\d+分/g, "").match(/(\d+)分(?!钟)/)?.[1],
  );
  if (points && points <= 4000 && sections.length)
    sections = distribute(sections, points);
  return validatePlan({
    title,
    grade,
    edition,
    subject,
    minutes,
    scope,
    level,
    sections,
  });
}
export async function remotePlan(
  message: string,
  previous: Plan | undefined,
  models: ModelInfo,
  signal: AbortSignal,
) {
  const data = await api(
    "studio",
    "POST",
    { action: "plan", message, previous, revision: models.ai.revision },
    signal,
  );
  const str = (v: unknown, max = 60) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";
  return validatePlan({
    title: str(data.title),
    subject: str(data.subject),
    grade: str(data.grade),
    level: str(data.level) || "适中",
    edition: str(data.edition) || "通用",
    minutes: Number(data.minutes),
    scope: str(data.scope, 700),
    sections: Array.isArray(data.sections)
      ? data.sections.map((v: Section) => ({
          format: v.format,
          count: Number(v.count),
          points: Number(v.points),
        }))
      : [],
  });
}
type Item = [string, string, number, string, string?];
function sample(i: number, scope: string, seed: number): Item {
  const a = seed + (i % 6) + 2,
    d = 2 + (i % 4),
    k = 3 + (i % 5) + Math.floor(i / 10),
    b = a + 2;
  const qs: Item[] = [
    [
      "数列",
      "等差数列首项为 " + a + "，公差为 " + d + "，求第 " + k + " 项。",
      a + (k - 1) * d,
      "将首项和公差代入通项公式 aₙ = a₁ + (n−1)d。",
    ],
    [
      "解析几何",
      "椭圆 x²/" + b * b + " + y²/" + (b * b - a * a) + " = 1 的焦距是多少？",
      2 * a,
      "半焦距的平方为长、短半轴平方之差，焦距为半焦距的 2 倍。",
    ],
    [
      "导数",
      "已知 f(x) = x³ − " + d + "x，求 f′(" + k + ")。",
      3 * k * k - d,
      "求导得 f′(x) = 3x² − " + d + "，代入自变量的值。",
    ],
    [
      "空间向量",
      "已知向量 u = (" +
        a +
        ", 1, −2)，v = (2, " +
        d +
        ", 1)，求 u 与 v 的数量积。",
      2 * a + d - 2,
      "对应分量相乘后求和，得到 2×" + a + " + " + d + " − 2。",
    ],
    [
      "概率",
      "箱中有 " +
        a +
        " 个红球和 " +
        d +
        " 个白球。每次随机取出一球，记录颜色后放回。独立重复 " +
        (a + d) * k +
        " 次，求取到红球次数的数学期望。",
      a * k,
      "每次取到红球的概率为 " +
        a +
        "/(" +
        a +
        " + " +
        d +
        ")，期望等于试验次数乘该概率。",
    ],
    [
      "数列",
      "等比数列首项为 " + a + "，公比为 2，求前 " + k + " 项的和。",
      a * (2 ** k - 1),
      "用等比数列求和公式，前 n 项和为 " + a + "(2ⁿ − 1)。",
    ],
    [
      "解析几何",
      "圆 x² + y² − " +
        2 * a +
        "x + " +
        2 * d +
        "y " +
        (a * a + d * d === k * k
          ? ""
          : (a * a + d * d > k * k ? "+ " : "− ") +
            Math.abs(a * a + d * d - k * k)) +
        " = 0 的半径是多少？",
      k,
      "配方为 (x − " +
        a +
        ")² + (y + " +
        d +
        ")² = " +
        k * k +
        "，半径取正值。",
    ],
    [
      "导数",
      "曲线 y = x² + " + d + "x 在横坐标为 " + a + " 的点处的切线斜率是多少？",
      2 * a + d,
      "切线斜率是该点的导数，求导得 y′ = 2x + " + d + "。",
    ],
    [
      "空间向量",
      "若向量 (" + d + ", x, 1) 与 (1, −1, " + a + ") 垂直，则 x 的值为多少？",
      a + d,
      "向量垂直时数量积为 0，故 " + d + " − x + " + a + " = 0。",
    ],
    [
      "概率",
      "有 " +
        b +
        " 名学生，随机选两人参加活动。若不考虑顺序，共有多少种不同选法？",
      (b * (b - 1)) / 2,
      "先后选取有 " +
        b +
        "×" +
        (b - 1) +
        " 种次序，每一组被计算两次，再除以 2。",
    ],
    [
      "数列",
      "等差数列第 2 项为 " +
        (a + d) +
        "，第 5 项为 " +
        (a + 4 * d) +
        "，求前 10 项的和。",
      5 * (2 * a + 9 * d),
      "两项相减得 3d = " +
        3 * d +
        "，由此得公差 " +
        d +
        "，首项 " +
        a +
        "。再利用首末项之和乘 5。",
    ],
    [
      "解析几何",
      "抛物线 y² = " + 4 * a + "x 的焦点到准线的距离是多少？",
      2 * a,
      "焦点为 (" + a + ", 0)，准线为 x = −" + a + "，两者距离为横坐标之差。",
    ],
    [
      "导数",
      "某工厂生产 x 百件产品时，利润为 P(x) = −x² + " +
        2 * b +
        "x + " +
        d +
        "（万元），0 ≤ x ≤ " +
        b * 2 +
        "。求利润最大时的产量，并计算最大利润（万元）。",
      b * b + d,
      "P′(x) = −2x + " +
        2 * b +
        "。函数先增后减，在 x = " +
        b +
        " 时达到最大值。产量为 " +
        b +
        " 百件，最大利润为 " +
        (b * b + d) +
        " 万元。",
      b + " 百件，" + (b * b + d) + " 万元。",
    ],
    [
      "空间向量",
      "在空间直角坐标系中，A(1, 2, 3)，B(" +
        (a + 1) +
        ", " +
        (d + 2) +
        ", 4)。求向量 AB，并计算线段 AB 长度的平方。",
      a * a + d * d + 1,
      "由终点减起点得到 AB = (" +
        a +
        ", " +
        d +
        ", 1)。长度的平方为三个分量的平方和。",
      "AB = (" +
        a +
        ", " +
        d +
        ", 1)，长度平方为 " +
        (a * a + d * d + 1) +
        "。",
    ],
    [
      "概率",
      "随机变量 X 取 0、" +
        a +
        "、" +
        2 * a +
        " 的概率依次为 0.25、0.5、0.25。求 X 的数学期望与方差的 2 倍。",
      a * a,
      "期望为 " + a + "，方差为 0.25×" + a + "² + 0.25×" + a + "²，再乘以 2。",
      "期望为 " + a + "，方差的两倍为 " + a * a + "。",
    ],
    [
      "数列",
      "某剧院首排 " +
        b * 2 +
        " 个座位，每往后一排增加 " +
        d +
        " 个座位。求第 20 排座位数及前 20 排座位总数。",
      10 * (4 * b + 19 * d),
      "第 20 排为 " +
        (b * 2 + 19 * d) +
        " 个。将首末两排座位数相加，再乘以 10。",
      "第 20 排有 " +
        (b * 2 + 19 * d) +
        " 个座位，共 " +
        10 * (4 * b + 19 * d) +
        " 个。",
    ],
    [
      "解析几何",
      "直线 y = x + " +
        d +
        " 与圆 x² + y² = " +
        (k * k + d * d) +
        " 相交。求圆心到直线距离的平方，并计算截得的弦长的平方。",
      4 * k * k + 2 * d * d,
      "圆心到直线距离的平方为 " +
        d * d +
        "/2。由垂径定理及勾股定理，弦长的平方为 4×(" +
        (k * k + d * d) +
        " − " +
        d * d +
        "/2)。",
      "距离平方为 " +
        d * d +
        "/2，弦长平方为 " +
        (4 * k * k + 2 * d * d) +
        "。",
    ],
    [
      "导数",
      "已知 f(x) = x³ − " +
        3 * k * k +
        "x。求函数的单调递减区间，并计算极大值与极小值之差。",
      4 * k ** 3,
      "导数为 3(x² − " +
        k * k +
        ")，故在 (−" +
        k +
        ", " +
        k +
        ") 内递减。两端极值分别为 " +
        2 * k ** 3 +
        " 与 −" +
        2 * k ** 3 +
        "。",
    ],
  ];
  qs[17][4] =
    "递减区间为 (−" + k + ", " + k + ")，极值之差为 " + 4 * k ** 3 + "。";
  const pool = qs.filter(
    (q) =>
      scope.includes(q[0]) ||
      (q[0] === "解析几何" && /圆锥曲线|抛物线|椭圆/.test(scope)),
  );
  if (!pool.length)
    throw Error(
      "本地数学支持数列、导数、解析几何、概率与空间向量。自定义范围请使用 AI。",
    );
  return pool[i % pool.length];
}
export function templateQuestions(p: Plan) {
  let i = 0;
  const seed = Math.floor(Math.random() * 5);
  const list: Question[] = [];
  const plates =
    p.subject === "地理"
      ? ["等高线地形图", "气候类型", "水循环"]
      : ["细胞的基本结构", "食物链与食物网"];
  const selected = plates.filter((t) => p.scope.includes(t));
  const groups = selected.map((t) =>
    offlineTopics({
      subject: p.subject,
      topics: [t],
      stage: "初中",
      count: 3,
      combine: false,
      level: "适中",
      format: "单选题",
      note: "",
    }),
  );
  for (const part of p.sections)
    for (let n = 0; n < part.count; n++, i++) {
      const format = part.format;
      const q: Question = {
        id: uid(),
        format,
        subject: p.subject,
        stage: p.grade.startsWith("高") ? "高中" : "初中",
        stem: "",
        answer: "",
        solution: "",
        tag: "对话组卷 · 本地",
      };
      if (p.subject === "数学" && p.grade.startsWith("高")) {
        const [tag, stem, value, reason, full] = sample(
          i,
          p.scope,
          seed + Math.floor(i / 6) * 4,
        );
        q.stem = stem;
        q.answer = String(value);
        q.solution = reason + " 因此所求数值为 " + value + "。";
        q.topics = [tag];
        if (full && ["单选题", "判断题", "填空题"].includes(format))
          q.stem += "（仅填写最后一个数值）";
        if (format === "单选题") {
          q.choices = [value - 1, value + 1, value + 2].map(String);
          const k = (i + seed) % 4;
          q.choices.splice(k, 0, String(value));
          q.answer = "ABCD"[k];
        } else if (format === "判断题") {
          q.stem +=
            " 判断结论“结果为 " + (i % 2 ? value + 1 : value) + "”是否正确。";
          q.answer = i % 2 ? "错误" : "正确";
        } else if (format === "填空题") q.stem += " ______。";
        else q.answer = full || String(value);
      } else if (
        ["地理", "生物"].includes(p.subject) &&
        groups.length &&
        i < groups.length * 3
      ) {
        const source = groups[i % groups.length][Math.floor(i / groups.length)];
        Object.assign(q, source, { format, tag: "对话组卷 · 本地" });
        if (format === "判断题") throw Error("本地读图模板暂不支持判断题。");
        if (format !== "单选题") {
          q.answer = q.choices!["ABCD".indexOf(q.answer)];
          q.choices = undefined;
          if (format === "填空题") q.stem += " ______。";
        }
      } else
        throw Error(
          "本地支持高中数学及地理、生物读图练习。请调整考点或启用 AI 模型。",
        );
      if (list.some((v) => v.stem === q.stem))
        throw Error("所选范围的本地题型不足，请扩大范围或改用 AI。");
      list.push(q);
    }
  return list;
}
export async function generatePart(
  p: Plan,
  s: Section,
  n: number,
  previous: Question[],
  models: ModelInfo,
  signal: AbortSignal,
  illustrate = true,
  autoImages = false,
) {
  const text = JSON.stringify({
    试卷: p.title,
    年级: p.grade,
    教材: p.edition,
    难度: p.level,
    范围: p.scope,
    全卷结构: p.sections,
    本批题型: s.format,
    每题分数: s.points,
    起始题号: previous.length + 1,
    避免重复: previous.map((q) => q.stem.slice(0, 68)),
  });
  const result: Question[] = await api(
    "generate",
    "POST",
    {
      revision: models.ai.revision,
      exam: true,
      subject: p.subject,
      format: s.format,
      kind: "期末综合练习",
      level: p.level,
      text,
      count: n,
      illustrate,
      autoImages,
    },
    signal,
  );
  return result.map((q) => ({
    ...q,
    id: uid(),
    stage: p.grade.startsWith("高") ? "高中" : "初中",
    tag: "对话组卷 · AI",
    figure: illustrate ? autoFigure(q.stem, q.figure) : undefined,
  }));
}
