import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const fromCache = createRequire(path.resolve(".local-ai/package.json"));
const { getLlama, LlamaChatSession } = await import(
  pathToFileURL(fromCache.resolve("node-llama-cpp")).href
);
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
const { prompt, count, format, classify, autoImages } = JSON.parse(input);
const llama = await getLlama({
  gpu: false,
  build: "never",
  progressLogs: false,
});
const model = await llama.loadModel({
  modelPath: path.resolve(".local-ai/qwen15.gguf"),
});
const ctx = await model.createContext({ contextSize: 4096, threads: 6 });
try {
  const sequence = ctx.getSequence();
  if (format?.task === "image-plan") {
    const codes = format.codes;
    const session = new LlamaChatSession({
      contextSequence: sequence,
      systemPrompt: "编写教材插图描述和标注坐标，不解题，严格使用中文 JSON。",
    });
    const grammar = await llama.createGrammarForJsonSchema({
      type: "object",
      properties: {
        prompt: { type: "string", maxLength: 300 },
        labels: {
          type: "array",
          minItems: codes.length,
          maxItems: codes.length || 6,
          items: {
            type: "object",
            properties: {
              text: codes.length
                ? { enum: codes }
                : { type: "string", maxLength: 12 },
              target: { type: "string", maxLength: 24 },
              x: { type: "integer" },
              y: { type: "integer" },
            },
          },
        },
        note: { type: "string", maxLength: 60 },
      },
    });
    const answer = await session.prompt(prompt, {
      grammar,
      temperature: 0.15,
      maxTokens: 1050,
    });
    process.stdout.write(
      "\nRESULT " + JSON.stringify(JSON.parse(answer)) + "\n",
    );
  } else if (classify) {
    const classifySession = new LlamaChatSession({
      contextSequence: sequence,
      systemPrompt:
        "分析题目的学科考点。只写精确简短的教材知识点名词，不写答案。",
    });
    const grammar = await llama.createGrammarForJsonSchema({
      type: "array",
      minItems: count,
      maxItems: count,
      items: {
        type: "array",
        minItems: 1,
        maxItems: 3,
        items: { type: "string" },
      },
    });
    const answer = await classifySession.prompt(prompt, {
      grammar,
      temperature: 0.1,
      maxTokens: count * 75 + 50,
    });
    process.stdout.write(
      "\nRESULT " + JSON.stringify(JSON.parse(answer)) + "\n",
    );
  } else {
    let assignment = prompt;
    const marker = "\n参考材料：";
    const pos = prompt.indexOf(marker);
    const material = pos < 0 ? "" : prompt.slice(pos + marker.length);
    if (material.length >= 14 && /[?？]|求解|试求|计算|下列/.test(material)) {
      const classifier = new LlamaChatSession({
        contextSequence: sequence,
        systemPrompt:
          "你是教学研究员。只给出试题所属学科、考查的具体知识点和题型，最多三十字。不要出现原题的人名、物品或数值。",
      });
      const topic = await classifier.prompt(
        "这道题考什么？" + material.slice(0, 1400),
        { temperature: 0, maxTokens: 65 },
      );
      classifier.dispose({ disposeSequence: false });
      await sequence.clearHistory();
      if (topic.trim())
        assignment = prompt.slice(0, pos) + "\n知识点和题型：" + topic;
    }
    const session = new LlamaChatSession({
      contextSequence: sequence,
      systemPrompt: prompt.includes("指定知识点清单")
        ? "你是擅长命制中国中小学练习题的教师。必须使用指定学段、学科和考点。请仔细检查每道题有充足的条件和正确的解答。题干不含答案。"
        : '你为中国学校设计练习题。必须根据参考材料设计全新的问题，每道题的情境和数值应有变化。不得直接回答原题。stem 是题干，不包含答案。answer 仅写结论，solution 用中文分步讲解，三者绝对不能重复。示范：参考“小华有两只猫，又领养了三只，现在有几只？”时，应输出 [{"stem":"公园有4只白鸽和3只灰鸽，一共有多少只鸽子？","answer":"7只。","solution":"把两种鸽子的数量相加，4+3=7，所以一共有7只鸽子。"}]。围绕用户实际材料命题，不要复制示范。',
    });
    const grammar = await llama.createGrammarForJsonSchema({
      type: "array",
      minItems: count,
      maxItems: count,
      items: {
        type: "object",
        properties: {
          subject: { type: "string" },
          topics: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 5,
          },
          stem: { type: "string" },
          ...(autoImages
            ? {
                needsImage: { type: "boolean" },
                imageBrief: { type: "string" },
              }
            : {}),
          ...(format === "单选题"
            ? {
                choices: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 4,
                  maxItems: 4,
                },
              }
            : {}),
          answer:
            format === "单选题"
              ? { enum: ["A", "B", "C", "D"] }
              : { type: "string" },
          solution: { type: "string" },
        },
      },
    });
    const reply = await session.prompt(
      assignment +
        (autoImages
          ? "\n独立审题。读图题中 imageBrief 逐一写清每个代号实际所指，answer 给出与图一致的具体答案，禁止仅写看图、需要读图或略。非选择题只能直接设问，不能要求判断未提供的说法。解析必须给出辨认依据。"
          : "") +
        (format === "单选题"
          ? "选项必须填写在 choices 数组中，不能放在题干中。"
          : "") +
        "\n输出 " +
        count +
        " 道题组成的 JSON 数组，每道包含 stem（题干）、answer（答案）、solution（解析）。",
      {
        grammar,
        temperature: prompt.includes("指定知识点清单") ? 0.32 : 0.57,
        maxTokens: Math.min(2300, count * 440 + 120),
      },
    );
    process.stdout.write(
      "\nRESULT " + JSON.stringify(JSON.parse(reply)) + "\n",
    );
  }
} finally {
  await ctx.dispose();
  await model.dispose();
  await llama.dispose();
}
