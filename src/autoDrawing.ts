import type { Question } from "./board";
import type { ModelInfo } from "./ModelSettings";
import { imageRoute, planNotice } from "./imageRoute.mjs";
import { refersToDiagram } from "./figures";
import { styles, imageInstructions, storeDiagram } from "./drawingTools";
import { previewImage } from "./ImageSettings";
import { api } from "./api";

export type AutoDrawing = { revision: string; style: number; notice: string };
export function automaticDrawing(
  models: ModelInfo,
  enabled: boolean,
  count: number,
): AutoDrawing | undefined {
  const config = models.ai.image;
  if (
    !enabled ||
    !models.model ||
    !config ||
    config.automatic === false ||
    count < 1
  )
    return;
  const style = config.style ?? 0;
  const route = imageRoute(config.base, config.model);
  return {
    revision: models.ai.revision,
    style,
    notice:
      "\n按需配图 · " +
      styles[style] +
      "。本地图优先。复杂图会用 " +
      (models.provider || "本机") +
      " 的 " +
      models.model +
      " 分析题干与配图说明，并向 " +
      config.base +
      " 的 " +
      config.model +
      " 发送提取的题干条件、绘图描述和布局。每题最多额外分析 1 次、生图 1 张，本次最多 " +
      count +
      " 张，可能另行计费。" +
      (route.plan ? planNotice : ""),
  };
}
export function figureHint(models: ModelInfo) {
  const config = models.ai.image;
  if (!models.model) return "按题目条件绘制本地示意图";
  if (!config) return "仅本地图 · 可在设置中配置 AI 生图";
  return config.automatic === false
    ? "仅本地图 · 自动生图已关闭"
    : "本地图优先 · 按需 AI 生图 · " + styles[config.style ?? 0];
}
export function needsDrawing(q: Question) {
  return !q.figure && !!(q.needsImage || refersToDiagram(q.stem));
}
export type DrawingProgress = {
  index: number;
  step: string;
  current: number;
  total: number;
};
export async function drawNeeded(
  list: Question[],
  config: AutoDrawing,
  signal: AbortSignal,
  progress: (value: DrawingProgress) => void,
) {
  const indices = list
    .map((q, i) => (needsDrawing(q) ? i : -1))
    .filter((i) => i >= 0);
  const { revision, style } = config;
  // Never send provisional streamed fragments. Process only validated final questions once.
  for (const [offset, index] of indices.entries()) {
    signal.throwIfAborted();
    const q = list[index];
    if (q.imageIssue) list[index] = { ...q, imageIssue: undefined };
    const update = (step: string) =>
      progress({ index, step, current: offset + 1, total: indices.length });
    try {
      update("分析配图");
      const plan = await api(
        "illustrate",
        "POST",
        {
          revision,
          action: "plan",
          source: q.stem.slice(0, 2600),
          imageBrief: q.imageBrief,
          subject: q.subject,
          stage: q.stage,
          style: styles[style],
        },
        signal,
      );
      signal.throwIfAborted();
      update("生成配图");
      const img = await previewImage(
        {
          revision,
          prompt: imageInstructions(
            plan.prompt,
            style,
            plan.labels,
            true,
            plan.conditions,
          ),
        },
        signal,
      );
      signal.throwIfAborted();
      const figure = await storeDiagram(img, { ...plan, style }, signal);
      signal.throwIfAborted();
      list[index] = {
        ...q,
        figure,
        imageIssue: undefined,
        imageBrief: undefined,
      };
    } catch (e) {
      signal.throwIfAborted();
      list[index] = {
        ...q,
        needsImage: true,
        imageIssue: "自动配图失败。" + (e as Error).message,
      };
    }
  }
}
