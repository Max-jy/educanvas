import type { Question } from "./board";
import type { TopicSpec } from "./Topics";

// A recipe owns the question, solution and exact answer together. Keep the
// distractors separate from the question to avoid leaking the answer on paper.
type Problem = {
  figure?: Question["figure"];
  stem: string;
  solution: string;
  values: string[];
};
type Recipe = (n: number, level: number) => Problem;
const recipes = new Map<string, Recipe>();
function register(subject: string, labels: string, fn: Recipe) {
  for (const t of labels.split(" ")) recipes.set(subject + "/" + t, fn);
}
const math = (labels: string, fn: Recipe) => register("数学", labels, fn);
const physics = (labels: string, fn: Recipe) => register("物理", labels, fn);
const chem = (labels: string, fn: Recipe) => register("化学", labels, fn);
function numberProblem(
  stem: string,
  value: number,
  solution: string,
  unit = "",
  step = 1,
): Problem {
  const fmt = (v: number) => String(+v.toFixed(6)) + unit;
  const values = [value, value - step, value + step, value + 2 * step].map(fmt);
  return { stem, values, solution: solution + "，结果为 " + values[0] + "。" };
}

math("加法 减法 四则混合运算 有理数的混合运算", (n, d) => {
  const a = 5 + n + d * 13,
    b = n + 1,
    c = 2 + d;
  return numberProblem(
    "图书角有 " +
      a +
      " 本书。新添 " +
      b +
      " 本后，" +
      c +
      " 名同学各借走 2 本。还剩多少本书？",
    a + b - 2 * c,
    "先求借走的总数，再从更新后的总数扣除。列式为 " +
      a +
      " + " +
      b +
      " − " +
      c +
      " × 2",
    " 本",
  );
});
math("乘法口诀 单价数量与总价", (n, d) => {
  const a = n,
    b = 2 + ((n + d) % 8);
  return numberProblem(
    "一盒彩笔 " + a + " 元，买 " + b + " 盒需要多少钱？",
    a * b,
    "总价等于单价乘数量，列式为 " + a + " × " + b,
    " 元",
  );
});
math("除法", (n, d) =>
  numberProblem(
    "把 " + n * (4 + d) + " 颗糖平均分给 " + (4 + d) + " 人，每人分到几颗？",
    n,
    "按人数平均分，列式为 " + n * (4 + d) + " ÷ " + (4 + d),
    " 颗",
  ),
);
math("百分数 折扣", (n, d) => {
  const p = 10 * n * (d + 1),
    r = 7 + (n % 3);
  return numberProblem(
    "一件商品原价 " + p + " 元，按原价的 " + r + "0% 出售，现价是多少？",
    (p * r) / 10,
    "现价等于原价乘折扣，即 " + p + " × " + r + "0%",
    " 元",
  );
});
math("平均数", (n, d) => {
  const m = 10 + n + 10 * d;
  return numberProblem(
    "三天的借书量依次为 " +
      (m - 4) +
      "、" +
      (m + 1) +
      "、" +
      (m + 3) +
      " 本。平均每天借出多少本？",
    m,
    "三天共借出 " + 3 * m + " 本，以总数除以天数 3",
    " 本",
  );
});
math("长方形周长与面积 三角形面积", (n, d) => {
  const a = 6 + n,
    b = 4 + d * 2;
  return numberProblem(
    "一张长方形纸长 " +
      a +
      " cm，宽 " +
      b +
      " cm。沿一条对角线剪开，每个三角形面积是多少？",
    (a * b) / 2,
    "对角线把长方形平分为两个全等的三角形，每个的面积为 " +
      a +
      " × " +
      b +
      " ÷ 2",
    " cm²",
  );
});
math("绝对值 数轴 有理数", (n, d) =>
  numberProblem(
    "数轴上 A、B 两点分别表示 −" +
      n +
      " 与 " +
      (5 + d) +
      "，线段 AB 的长度是多少？",
    n + 5 + d,
    "两点距离等于两数之差的绝对值，即 |−" + n + " − " + (5 + d) + "|",
  ),
);
math("简易方程 一元一次方程 等式的性质", (n, d) => {
  const a = 2 + d,
    b = 3 + n,
    x = 2 + n;
  return numberProblem(
    "若 " + a + "x + " + b + " = " + (a * x + b) + "，则 x 等于多少？",
    x,
    "等式两边同时减 " + b + " 得 " + a + "x = " + a * x + "，再除以 " + a,
  );
});
math("一次函数 一次函数与方程组 二元一次方程组 消元法", (n, d) => {
  const a = d + 2,
    b = n + 1,
    x = n + 2,
    c = (a + 1) * x + b;
  return numberProblem(
    "直线 y = " +
      a +
      "x + " +
      b +
      " 与 y = −x + " +
      c +
      " 相交，求交点横坐标。",
    x,
    "令两个函数值相等，整理得 " +
      (a + 1) +
      "x = " +
      (c - b) +
      "，两边同除以 " +
      (a + 1),
  );
});
math("正比例函数", (n, d) =>
  numberProblem(
    "正比例函数的图像过点 (2, " +
      (4 + 2 * d) +
      ")，当 x = " +
      n +
      " 时，y 等于多少？",
    n * (2 + d),
    "设 y = kx，代入已知点得 k = " + (2 + d) + "，再代入 x = " + n,
  ),
);
math("反比例函数 反比例函数的图像与性质", (n, d) => {
  const a = 3 + d,
    k = a * n;
  return numberProblem(
    "已知反比例函数的图像过点 (1, " +
      k +
      ")，图像上横坐标为 " +
      a +
      " 的点的纵坐标是多少？",
    n,
    "反比例函数图像上各点坐标之积恒为 " + k + "，因此 y = " + k + " ÷ " + a,
  );
});
math(
  "二次函数 二次函数的顶点与对称轴 配方法 二次函数的最值 对称轴 顶点 函数的值域",
  (n, d) => {
    const a = n + 1,
      k = d + 1,
      b = n + 3 * d + 1;
    const f =
      d === 0
        ? "(x − " + a + ")² + " + b
        : k + "x² − " + 2 * k * a + "x + " + (k * a * a + b);
    return numberProblem(
      "二次函数 y = " + f + " 的图像关于某条竖直直线对称。顶点的纵坐标是多少？",
      b,
      "写成顶点式 y = " +
        (k === 1 ? "" : k) +
        "(x − " +
        a +
        ")² + " +
        b +
        "。对称轴为 x = " +
        a +
        "，该处平方项为零，函数取得最小值",
    );
  },
);
math("抛物线的平移 平移 函数的图像变换", (n, d) => {
  const shift = 2 + d;
  return numberProblem(
    "把抛物线 y = (x − " +
      n +
      ")² 向右平移 " +
      shift +
      " 个单位，求新顶点的横坐标。",
    n + shift,
    "原顶点为 (" + n + ", 0)，向右平移后横坐标增加 " + shift,
  );
});
math("一元二次方程 二次函数与一元二次方程 因式分解 函数的零点", (n, d) => {
  const a = n,
    b = n + d + 2;
  return numberProblem(
    "抛物线 y = x² − " +
      (a + b) +
      "x + " +
      a * b +
      " 与 x 轴有两个交点，求靠右交点的横坐标。",
    b,
    "令 y = 0，因式分解得 (x − " + a + ")(x − " + b + ") = 0，从两根中选较大者",
  );
});
math("勾股定理 矩形", (n, d) => {
  const [x, y, z] = [
    [3, 4, 5],
    [5, 12, 13],
    [8, 15, 17],
  ][d];
  return numberProblem(
    "矩形花圃宽 " +
      x * n +
      " m，长 " +
      y * n +
      " m。沿对角线铺一条笔直小径，小径长多少米？",
    z * n,
    "对角线是直角三角形的斜边，由勾股定理得长度为 √(" +
      x * n +
      "² + " +
      y * n +
      "²)",
    " m",
    n,
  );
});
math("三角形内角和 等腰三角形", (n, d) => {
  const a = 30 + 2 * n + 10 * d;
  return numberProblem(
    "等腰三角形的顶角为 " + a + "°，求一个底角的度数。",
    (180 - a) / 2,
    "两底角相等，故每个底角为 (180° − " + a + "°) ÷ 2",
    "°",
  );
});
math("等差数列 数列通项公式 数列求和", (n, d) => {
  const a = n + 2,
    b = 2 + d;
  return numberProblem(
    "等差数列的首项是 " + a + "，公差是 " + b + "。前 6 项的和是多少？",
    6 * a + 15 * b,
    "第 6 项为 " +
      a +
      " + 5 × " +
      b +
      " = " +
      (a + 5 * b) +
      "，前 6 项的和为首尾两项之和的 3 倍",
    "",
    3,
  );
});
math("导数 导数运算 切线方程", (n, d) =>
  numberProblem(
    "曲线 y = x² + " +
      (d + 2) +
      "x 在横坐标为 " +
      n +
      " 的点处的切线斜率是多少？",
    2 * n + d + 2,
    "求导得 y′ = 2x + " + (d + 2) + "，代入 x = " + n,
  ),
);

physics("速度 速度的计算 平均速度 机械运动 匀速直线运动", (n, d) => {
  const v = 4 + n,
    t = 5 * (d + 1);
  return numberProblem(
    "小车沿平直轨道匀速行驶，" +
      t +
      " s 内通过 " +
      t * v +
      " m。它的速度是多少？",
    v,
    "由 v = s/t，代入数据得 " + t * v + " ÷ " + t,
    " m/s",
  );
});
physics("回声 回声测距 声速 声音的产生与传播 声现象", (n, d) => {
  const t = n + d + 1;
  return numberProblem(
    "小宇站在峭壁前拍手，" +
      t +
      " s 后听到回声。声速为 340 m/s，求他与峭壁的距离。",
    170 * t,
    "声音往返一次，单程距离为 340 × " + t + " ÷ 2",
    " m",
    85,
  );
});
physics("长度与时间的测量 刻度尺读数 长度测量", (n, d) => {
  const start = d === 0 ? 0 : 5 + 2 * n,
    end = start + 24 + 3 * n + d * 5;
  const fmt = (v: number) => (v / 10).toFixed(2) + " cm";
  return {
    stem:
      "用毫米刻度尺测量一根细棒，左端读数为 " +
      fmt(start) +
      "，右端读数为 " +
      fmt(end) +
      "。细棒长多少厘米？",
    figure: { type: "ruler", start, end },
    values: [
      end - start,
      end - start + 1,
      end - start - 1,
      end - start + 10,
    ].map(fmt),
    solution:
      "刻度尺的分度值为 1 mm。右端读数减去左端读数，得到 " +
      fmt(end) +
      " − " +
      fmt(start) +
      " = " +
      fmt(end - start) +
      "。",
  };
});
physics("光的反射 光的反射定律 镜面反射 反射角", (n, d) => {
  const a = 14 + 4 * n;
  const given =
    d === 0
      ? "入射角为 " + a + "°"
      : d === 1
        ? "入射光线与镜面成 " + (90 - a) + "° 角"
        : "入射光线与反射光线的夹角为 " + 2 * a + "°";
  const first = [
    "已知入射角为 " + a + "°",
    "法线与镜面垂直，因此入射角为 90° − " + (90 - a) + "° = " + a + "°",
    "法线平分这两条光线的夹角，因此入射角为 " + a + "°",
  ][d];
  return numberProblem(
    "一束光照在平面镜上，" + given + "。反射角是多少？",
    a,
    first + "。根据光的反射定律，反射角等于入射角",
    "°",
    4,
  );
});
physics("平面镜 平面镜成像 相对运动 运动的相对性", (n, d) => {
  const v = d + 1,
    t = n + 1,
    start = 3 + v * t + n;
  return numberProblem(
    "玩具车在距竖直平面镜 " +
      start +
      " m 处，以 " +
      v +
      " m/s 的速度沿垂直镜面的方向匀速靠近。" +
      t +
      " s 后，车与像相距多少米？",
    2 * (3 + n),
    "车移动 " +
      v * t +
      " m，距镜面还有 " +
      (3 + n) +
      " m。平面镜成像时像距等于物距，车与像的距离是物距的 2 倍",
    " m",
    2,
  );
});
physics("密度 质量 密度的计算 测量固体密度", (n, d) => {
  const v = 5 * (d + 2),
    rho = n + 2;
  return numberProblem(
    "用天平测得不吸水的金属块质量为 " +
      rho * v +
      " g。将其完全浸没在量筒的水中，读数由 30 mL 升到 " +
      (30 + v) +
      " mL，求金属块密度。",
    rho,
    "排开水的体积等于金属块体积，为 " +
      v +
      " cm³。将质量除以体积，即 " +
      rho * v +
      " ÷ " +
      v,
    " g/cm³",
  );
});
physics("浮力 阿基米德原理 浮力的计算", (n, d) => {
  const v = n + d + 2;
  return numberProblem(
    "将物体完全浸在水中，排开水 " +
      v +
      " L。水的密度为 1 kg/L，取 g = 10 N/kg，求物体所受浮力。",
    10 * v,
    "排开水的质量为 " + v + " kg。根据阿基米德原理，浮力等于排开水受到的重力",
    " N",
    5,
  );
});
physics("压强 压力 重力", (n, d) => {
  const m = 3 + n,
    a = 1 + d;
  return numberProblem(
    "质量为 " +
      m * a +
      " kg 的箱子静止放在水平地面上，接触面积为 0." +
      a +
      " m²。取 g = 10 N/kg，求箱子对地面的压强。",
    m * 100,
    "压力等于重力，为 " +
      m * a * 10 +
      " N。由 p = F/S，代入 " +
      m * a * 10 +
      " ÷ 0." +
      a,
    " Pa",
    100,
  );
});
physics("功 功率 功和功率", (n, d) => {
  const t = d + 2,
    f = n + 5;
  return numberProblem(
    "沿水平方向用 " +
      f +
      " N 的恒力拉车，车在 " +
      t +
      " s 内沿拉力方向前进 " +
      t * 3 +
      " m。拉力的平均功率是多少？",
    f * 3,
    "拉力做功 W = Fs = " + f * t * 3 + " J，平均功率 P = W/t",
    " W",
    3,
  );
});
physics("欧姆定律 电阻 电功率 电流与电压的关系", (n, d) => {
  const r = n + 2,
    i = d + 2,
    u = r * i;
  return numberProblem(
    "电阻为 " +
      r +
      " Ω 的定值电阻两端接 " +
      u +
      " V 恒定电压。该电阻消耗的电功率是多少？",
    u * i,
    "由欧姆定律得 I = U/R = " + i + " A。电功率 P = UI = " + u + " × " + i,
    " W",
    i,
  );
});
physics("电功 电热的计算 焦耳定律", (n, d) => {
  const r = n + 1,
    i = 2 + d,
    t = 10;
  return numberProblem(
    "电阻为 " +
      r +
      " Ω 的纯电阻元件通过 " +
      i +
      " A 的恒定电流，通电 " +
      t +
      " s 产生的热量是多少？",
    i * i * r * t,
    "电功全部转化为内能。用焦耳定律 Q = I²Rt，代入 " +
      i +
      "² × " +
      r +
      " × " +
      t,
    " J",
    20,
  );
});
physics("牛顿第二定律 匀变速直线运动 速度与加速度", (n, d) => {
  const m = d + 2,
    a = n + 1;
  return numberProblem(
    "质量 " +
      m +
      " kg 的滑块由静止开始，受沿水平方向的恒定合力 " +
      m * a +
      " N。求 3 s 末滑块的速率。",
    a * 3,
    "由 F = ma 得 a = " + a + " m/s²。初速度为零，所以 v = at",
    " m/s",
    3,
  );
});
chem("溶质质量分数 溶质和溶剂 溶液的稀释", (n, d) => {
  const a = 2 + n,
    b = 5 * (2 + d);
  return numberProblem(
    "将 " +
      a +
      " g 食盐溶于 " +
      (50 - a) +
      " g 水中，再加水 " +
      b +
      " g，最后继续加水至溶液总质量为 100 g。求最终溶质质量分数。",
    a,
    "稀释过程中溶质质量不变。溶质质量分数为 " + a + " ÷ 100 × 100%",
    "%",
  );
});
chem(
  "质量守恒定律 化学方程式 化学方程式的计算 化合反应 氧化反应 水的组成",
  (n, d) => {
    const m = n + 1 + d;
    return numberProblem(
      "已知反应 2H₂ + O₂ → 2H₂O，H、O 的相对原子质量分别为 1 和 16。理论上 " +
        2 * m +
        " g 氢气与足量氧气完全反应可生成多少克水？",
      18 * m,
      "由化学方程式，4 g 氢气与 32 g 氧气恰好生成 36 g 水，生成水的质量为氢气质量的 9 倍",
      " g",
      m,
    );
  },
);
chem("化学式 相对分子质量", (n, d) => {
  const a = n + d + 1,
    b = 2 * a + 2;
  return numberProblem(
    "某化合物的分子中含有 " +
      a +
      " 个碳原子和 " +
      b +
      " 个氢原子，没有其他原子。已知 C、H 的相对原子质量分别为 12、1，求该化合物的相对分子质量。",
    12 * a + b,
    "按照化学式中各原子的个数求和，即 " + a + " × 12 + " + b + " × 1",
    "",
    2,
  );
});
chem("物质的量 摩尔质量 物质的量浓度", (n, d) => {
  const v = 1 + d,
    a = n + 1;
  return numberProblem(
    "已知氯化钠的摩尔质量为 58.5 g/mol，含 " +
      (58.5 * a * v) / 10 +
      " g 氯化钠的溶液体积为 " +
      v +
      " L。求氯化钠的物质的量浓度。",
    a / 10,
    "根据 n = m/M 得溶质的物质的量为 " +
      (a * v) / 10 +
      " mol，再由 c = n/V 求浓度",
    " mol/L",
    0.1,
  );
});

chem("化学方程式配平", (n, d) => {
  const c = n + d;
  const digits = (k: number) =>
    String(k)
      .split("")
      .map((i) => "₀₁₂₃₄₅₆₇₈₉"[+i])
      .join("");
  const alkene = "C" + digits(c + 1) + "H" + digits(2 * (c + 1));
  const factor = (c + 1) % 2 === 0 ? 1 : 2;
  return numberProblem(
    "将 " +
      alkene +
      " + O₂ → CO₂ + H₂O 用最简正整数系数配平。O₂ 的系数是多少？",
    (3 * (c + 1) * factor) / 2,
    "以 1 个 " +
      alkene +
      " 分子计，由碳、氢守恒知二氧化碳和水的分子数均为 " +
      (c + 1) +
      "。右侧含 " +
      3 * (c + 1) +
      " 个氧原子，配平时氧气的系数为 " +
      3 * (c + 1) +
      " ÷ 2" +
      (factor === 2 ? "，再把各项系数都乘以 2 化为最简整数比" : ""),
  );
});
function diagram(
  subject: string,
  tags: string,
  key: import("./plates").Plate,
  questions: string[][],
) {
  register(subject, tags, (n) => {
    const [stem, solution, ...values] = questions[(n - 1) % questions.length];
    return {
      stem: "读图，" + stem,
      solution,
      values,
      figure: { type: "plate", key },
    };
  });
}
diagram("地理", "等高线地形图 地形与地势 地貌演化", "terrain", [
  [
    "图中等高距为多少米？",
    "相邻等高线的海拔依次增高 100 m。",
    "100 m",
    "200 m",
    "400 m",
    "500 m",
  ],
  [
    "甲、乙两地附近，哪一侧坡度较陡？",
    "等高距相同，甲侧等高线更密，坡度更陡。",
    "甲侧",
    "乙侧",
    "坡度相同",
    "无法判断",
  ],
  [
    "图中山顶的海拔最可能落在哪个范围内？",
    "最内圈海拔 500 m，等高距 100 m，未出现 600 m 等高线。",
    "500 至 600 m 之间",
    "300 至 400 m 之间",
    "400 至 500 m 之间",
    "600 至 700 m 之间",
  ],
]);
diagram("地理", "天气与气候 气候类型 中国气候", "climate", [
  [
    "图示地区月降水量最多的是几月？",
    "七月的降水柱最高，降水量约 180 mm。",
    "7 月",
    "1 月",
    "5 月",
    "10 月",
  ],
  [
    "根据月均温年内变化，图示地区位于哪个半球？",
    "7 月气温最高，1 月最低，符合北半球季节特征。",
    "北半球",
    "南半球",
    "无法判断",
    "南北半球均跨越",
  ],
  [
    "图中气温与降水量的年内变化表现为何种特点？",
    "夏季高温多雨，冬季寒冷干燥。",
    "雨热同期",
    "全年多雨",
    "冬雨夏干",
    "全年高温",
  ],
]);
diagram("地理", "水循环", "water", [
  [
    "图中环节②表示什么过程？",
    "水汽从海洋上空向陆地移动，属于水汽输送。",
    "水汽输送",
    "降水",
    "蒸发",
    "下渗",
  ],
  [
    "图中环节④表示哪种径流？",
    "沿地表从陆地流入海洋，属于地表径流。",
    "地表径流",
    "地下径流",
    "水汽输送",
    "海水蒸发",
  ],
  ["图中海水通过哪个环节直接进入大气？", "①为海水蒸发。", "①", "②", "③", "④"],
]);
diagram("生物", "细胞的基本结构 细胞器 绿色植物的光合作用 光合作用", "cell", [
  [
    "在图示植物细胞中，光合作用的场所对应哪个编号？",
    "③指向叶绿体，光合作用主要在叶绿体中进行。",
    "③",
    "①",
    "②",
    "④",
  ],
  [
    "图中结构②的名称是什么？",
    "②为细胞核，含有遗传物质。",
    "细胞核",
    "液泡",
    "叶绿体",
    "细胞壁",
  ],
  [
    "图中含有细胞液的大型结构对应哪个编号？",
    "④指向中央液泡，内含细胞液。",
    "④",
    "②",
    "①",
    "③",
  ],
]);
diagram("生物", "食物链与食物网 生态系统 生态系统的功能", "web", [
  [
    "图中从生产者到鹰共有几条食物链？",
    "分别为草→鼠→鹰和草→蝗虫→鸟→鹰，共两条。",
    "2 条",
    "3 条",
    "4 条",
    "1 条",
  ],
  [
    "图中最长的食物链含几个营养级？",
    "草→蝗虫→鸟→鹰，依次为第一至第四营养级。",
    "4 个",
    "3 个",
    "2 个",
    "5 个",
  ],
  [
    "图中哪个生物是生产者？",
    "草能通过光合作用合成有机物，属于生产者。",
    "草",
    "鼠",
    "鹰",
    "蝗虫",
  ],
]);
function joined(problems: Problem[]): Problem {
  if (problems.length === 1) return problems[0];
  const prefix = (j: number) => "（" + (j + 1) + "）";
  return {
    stem:
      "分项练习，请按小问顺序作答。\n" +
      problems.map((p, j) => prefix(j) + p.stem).join("\n"),
    solution: problems.map((p, j) => prefix(j) + p.solution).join("\n"),
    values: [0, 1, 2, 3].map((i) =>
      problems.map((p, j) => p.values[(i + j * i) % 4]).join("、"),
    ),
  };
}

function integrate(
  spec: TopicSpec,
  selected: Recipe[],
  n: number,
  d: number,
): Problem {
  if (selected.length === 1) return selected[0](n, d);
  const has = (label: string) =>
    selected.includes(recipes.get(spec.subject + "/" + label)!);
  if (
    spec.subject === "物理" &&
    has("光的反射") &&
    selected.every((r) =>
      ["光的反射", "速度", "平面镜成像", "回声"].some(
        (k) => recipes.get("物理/" + k) === r,
      ),
    )
  ) {
    const t = 2 + d,
      v = 1 + n,
      a = 20 + n * 2;
    const initial = 170 * t;
    const parts = [
      numberProblem(
        "反射角是多少？",
        90 - a,
        "入射角是入射光与法线的夹角，反射角等于入射角，即 90° − " + a + "°",
        "°",
        5,
      ),
    ];
    const echo = has("回声"),
      walking = has("速度") || has("平面镜成像");
    if (echo)
      parts.push(
        numberProblem(
          "鸣笛处距墙多远？",
          initial,
          "声音往返一次，初始距离为 340 × " + t + " ÷ 2",
          " m",
          10,
        ),
      );
    if (walking) {
      const left = initial - v * t;
      if (has("平面镜成像"))
        parts.push(
          numberProblem(
            "小车停止时，它与镜中像相距多少米？",
            left * 2,
            "小车行驶 " +
              v * t +
              " m，距镜面还有 " +
              left +
              " m。由物距等于像距，车与像之间的距离应是 " +
              left +
              " m 的两倍",
            " m",
            10,
          ),
        );
      else
        parts.push(
          numberProblem(
            "小车停止时距墙多远？",
            left,
            "行驶路程为 " + v + " × " + t + " m，从初始距离中减去这段路程",
            " m",
            5,
          ),
        );
    }
    const result = joined(parts);
    result.stem =
      "一辆模型车停在装有大型竖直平面镜的墙前。车灯发出的光线与镜面成 " +
      a +
      "° 角。" +
      (echo
        ? "小车鸣笛后 " + t + " s 收到回声，声速为 340 m/s。"
        : "小车与墙相距 " + initial + " m。") +
      (walking
        ? "随后小车以 " +
          v +
          " m/s 的速度垂直驶向镜面，行驶 " +
          t +
          " s 后停止。"
        : "") +
      "忽略镜子厚度和车身长度。\n" +
      result.stem.slice(result.stem.indexOf("（1）"));
    return result;
  }
  if (
    spec.subject === "物理" &&
    selected.length === 2 &&
    has("速度") &&
    has("回声")
  ) {
    const t = d + 2,
      v = 5 + n;
    return numberProblem(
      "小车以 " +
        v +
        " m/s 的速度沿直线驶向山崖，鸣笛 " +
        t +
        " s 后收到回声。已知声速为 340 m/s，求鸣笛时小车与山崖的距离。",
      ((340 + v) * t) / 2,
      "回声返回时，车已向前移动 " +
        v * t +
        " m。声波往返的路程为 " +
        340 * t +
        " m，比初始距离的两倍少了车前进的路程，因此初始距离为 (" +
        340 * t +
        " + " +
        v * t +
        ") ÷ 2",
      " m",
      v,
    );
  }
  if (
    spec.subject === "物理" &&
    selected.length === 2 &&
    has("电功率") &&
    has("电功")
  ) {
    const i = 2 + d,
      r = 2 + n,
      u = r * i,
      t = 30;
    return numberProblem(
      "将 " +
        r +
        " Ω 的纯电阻接到 " +
        u +
        " V 的恒压电源上，连续通电 " +
        t +
        " s，消耗多少电能？",
      u * i * t,
      "由欧姆定律得电流 " +
        i +
        " A，电功率 P = UI = " +
        u * i +
        " W。电功 W = Pt",
      " J",
      30,
    );
  }
  if (
    spec.subject === "数学" &&
    selected.length === 2 &&
    has("二次函数") &&
    has("一次函数")
  ) {
    const a = n,
      b = n + d + 2;
    return numberProblem(
      "抛物线 y = x² 与直线 y = " +
        (a + b) +
        "x − " +
        a * b +
        " 有两个交点。横坐标较大者的纵坐标是多少？",
      b * b,
      "联立方程得 (x − " +
        a +
        ")(x − " +
        b +
        ") = 0。将较大根 " +
        b +
        " 代入 y = x²",
      "",
      b,
    );
  }
  const parts = selected.map((recipe) => recipe(n, d));
  if (parts.some((p) => p.figure?.type === "plate"))
    throw Error("本地读图题请按知识点分别出题，或使用 AI 融合。");
  return joined(parts);
}

export const hasRecipe = (subject: string, t: string) =>
  recipes.has(subject + "/" + t);
export function offlineTopics(spec: TopicSpec): Question[] {
  const { subject, level, stage, count, format, combine } = spec;
  const topics = [...new Set(spec.topics.map((t) => t.trim()).filter(Boolean))];
  if (!topics.length || !Number.isInteger(count) || count < 1 || count > 5)
    throw Error("请选择知识点，并将题量设为 1 至 5。");
  if (spec.note?.trim())
    throw Error("本地模板不处理补充要求，请清空要求或切换 AI 模型。");
  const missing = topics.filter((t) => !recipes.has(subject + "/" + t));
  if (missing.length)
    throw Error(
      "本地模板暂不支持「" +
        missing.join("、") +
        "」。请启用本机千问或其他 AI 模型后再试。",
    );
  if (!combine && topics.length > count)
    throw Error(
      "分别出题时，题量不能少于知识点数量。请增加题量或选择综合出题。",
    );
  const seed = Math.floor(Math.random() * 9);
  const d = level === "基础" ? 0 : level === "提高" ? 2 : 1;
  return Array.from({ length: count }, (_, i) => {
    const n = ((seed + i) % 9) + 1;
    const points = combine ? topics : [topics[i % topics.length]];
    const selected = [
      ...new Set(points.map((t) => recipes.get(subject + "/" + t)!)),
    ];
    const p = integrate(spec, selected, n, d);
    if (p.figure?.type === "plate" && spec.illustrate === false)
      throw Error("本地读图题需要开启智能配图。");
    if (p.figure?.type === "plate" && i >= 3 * topics.length)
      throw Error("该读图模板最多提供 3 道不同题目，请减少数量或切换 AI。");
    const mode =
      p.figure?.type === "plate" && format === "自动题型"
        ? "单选题"
        : format === "自动题型"
          ? ["计算题", "单选题", "填空题"][i % 3]
          : format;
    const question: Question = {
      id: crypto.randomUUID(),
      subject,
      stage,
      format: mode,
      topics: points,
      requestedTopics: points,
      tag: (combine ? "综合练习" : "知识点练习") + " · " + level + " · 本地",
      stem:
        spec.illustrate !== false && p.figure?.type === "ruler"
          ? "如图，用毫米刻度尺测量一根细棒。请读出细棒的长度，以厘米为单位。"
          : p.stem,
      figure: spec.illustrate !== false ? p.figure : undefined,
      answer: p.values[0],
      solution: p.solution,
    };
    if (mode === "单选题") {
      const idx = (seed + i) % 4;
      const choices = p.values.slice(1);
      choices.splice(idx, 0, p.values[0]);
      question.answer = "ABCD"[idx];
      question.choices = choices;
    } else if (mode === "填空题") {
      question.stem += "\n答案为 ______。";
    } else if (mode === "简答题") {
      question.stem += "请简述理由。";
    }
    return question;
  });
}
