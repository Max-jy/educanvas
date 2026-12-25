import { imageRoute, planNotice } from "./imageRoute.mjs";
import { useState, useEffect, useRef } from "react";
import {
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  Trash2,
  TestTube2,
  PlugZap,
} from "lucide-react";
import { Select, ask } from "./Controls";
import { api } from "./api";
import type { ModelInfo } from "./ModelSettings";
import "./image-ai.css";

export type ImageProfile = {
  base: string;
  model: string;
  size: string;
  response: string;
  hasKey: boolean;
  automatic?: boolean;
  style?: number;
};
const defaults: ImageProfile = {
  base: "https://api.openai.com/v1",
  model: "gpt-image-1",
  size: "",
  response: "",
  hasKey: false,
};
export async function previewImage(data: object, signal: AbortSignal) {
  const { image } = await api("illustrate", "POST", data, signal);
  const img = new Image();
  img.src = image;
  try {
    await img.decode();
  } catch {
    throw Error("图片无法解码，请检查模型和返回格式。");
  }
  if (!img.naturalWidth || !img.naturalHeight) throw Error("没有可用的图片。");
  return img;
}

export function ImageSettings({
  info,
  update,
  done,
}: {
  info: ModelInfo;
  update: (v: ModelInfo) => void;
  done: (enabled: boolean) => void;
}) {
  const old = info.ai.image;
  const [config, set] = useState<ImageProfile>(old || defaults),
    [key, secret] = useState(""),
    [visible, reveal] = useState(false),
    [forget, clear] = useState(false);
  const [connection, report] = useState<{ state: string; message: string }>();
  const [error, warn] = useState(""),
    [sample, show] = useState(""),
    [busy, wait] = useState("");
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => () => cancel.current?.abort(), []);
  const keep = old?.hasKey && old.base === config.base && !forget && !key;
  const route = imageRoute(config.base, config.model, key);
  const problem =
    route.issue ||
    (route.native && !key.trim() && !keep
      ? "请填写与当前地址和地域匹配的 API Key。"
      : "");
  function change(patch: Partial<ImageProfile>) {
    warn("");
    show("");
    report(undefined);
    if (patch.base !== undefined) {
      secret("");
      reveal(false);
      clear(false);
    }
    set({ ...config, ...patch });
  }
  async function run(action: string) {
    if (busy) return;
    if (
      action === "imageRemove" &&
      !(await ask("删除生图配置及密钥？已保存的题图会保留。"))
    )
      return;
    if (action !== "imageRemove" && problem) return;
    const test = action === "test",
      probe = action === "probe";
    if (
      action !== "imageRemove" &&
      (!config.base.trim() || !config.model.trim())
    )
      return warn("请填写生图接口地址和模型 ID。");
    if (
      (test || probe) &&
      !(await ask(
        (route.plan ? planNotice + " " : "") +
          (probe
            ? "将向 " +
              route.modelsUrl +
              " 请求模型列表，验证连接。不会发送题目或生成图片。是否继续？"
            : "将向 " +
              route.url +
              " 的 " +
              config.model +
              " 发送一条固定的三棱镜绘图提示词，实际生成一张测试图，可能产生费用。是否继续？"),
      ))
    )
      return;
    const a = new AbortController();
    cancel.current = a;
    wait(action);
    warn("");
    try {
      const data = {
        base: config.base,
        model: config.model,
        size: config.size,
        response: route.native ? "" : config.response,
        automatic: config.automatic !== false,
        style: config.style ?? 0,
        key,
        keepKey: !!keep,
        revision: info.ai.revision,
      };
      if (probe || test) {
        show("");
        report(undefined);
      }
      if (probe) {
        const result = await api(
          "illustrate",
          "POST",
          { ...data, probe: true },
          a.signal,
        );
        if (!a.signal.aborted) report(result);
        return;
      }
      if (test) {
        const result = await previewImage({ ...data, test: true }, a.signal);
        if (!a.signal.aborted) show(result.src);
        return;
      }
      const reply = await api(
        "models",
        "POST",
        action === "imageRemove"
          ? { action, revision: info.ai.revision }
          : { ...data, action },
      );
      update(reply);
      secret("");
      done(action !== "imageRemove");
    } catch (e) {
      if (!a.signal.aborted) warn((e as Error).message);
    } finally {
      cancel.current = null;
      wait("");
    }
  }
  return (
    <div className="model-right image-config">
      <div className="im-head">
        <ImagePlus />
        <b>AI 生图</b>
        <small>独立配置</small>
      </div>
      <div className="help">
        支持万相 2.7 与兼容 Images API
        的同步服务。保存不会生成图片或切换出题模型。
      </div>
      <fieldset disabled={!!busy || info.ai.locked}>
        <div className="im-presets">
          <span>快速填写</span>
          <button
            type="button"
            onClick={() =>
              change({
                base: "https://dashscope.aliyuncs.com",
                model: "wan2.7-image",
                response: "",
                size: "1024x1024",
              })
            }
          >
            百炼万相 2.7 · 北京
          </button>
          <button
            type="button"
            onClick={() =>
              change({
                base: "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
                model: "wan2.7-image",
                size: "1024x1024",
                response: "",
              })
            }
          >
            Token Plan · 北京
          </button>
          <button type="button" onClick={() => change(defaults)}>
            OpenAI
          </button>
        </div>
        <label>
          生图服务地址
          <input
            aria-label="生图服务地址"
            spellCheck={false}
            placeholder="https://example.com/v1"
            value={config.base}
            onChange={(e) => change({ base: e.target.value })}
          />
        </label>
        <div className="help">
          {route.plan
            ? "保持当前服务域名，万相生图自动使用原生多模态接口。"
            : route.native
              ? "使用百炼同步接口。按量付费用户可填写同地域的业务空间专属域名。"
              : "填写基础地址或完整的 /images/generations 地址。"}
        </div>
        <div aria-live="polite">
          {route.plan && (
            <div className="im-policy" role="note">
              {planNotice}{" "}
              <a
                target="_blank"
                rel="noopener noreferrer"
                href="https://help.aliyun.com/zh/model-studio/token-plan-permissions-and-usage"
              >
                查看使用规范
              </a>
            </div>
          )}
          {route.issue && (
            <div className="model-alert" role="alert">
              {route.issue}
            </div>
          )}
        </div>
        <div className="between">
          <label htmlFor="image-key">生图 API Key</label>
          {old?.hasKey && config.base === old.base && (
            <button
              className="link"
              onClick={() => {
                clear(!forget);
                secret("");
                show("");
                report(undefined);
              }}
            >
              {forget ? "恢复已保存密钥" : "移除已保存密钥"}
            </button>
          )}
        </div>
        <div className="secret">
          <input
            id="image-key"
            type={visible ? "text" : "password"}
            spellCheck={false}
            autoComplete="new-password"
            value={key}
            onChange={(e) => {
              secret(e.target.value);
              warn("");
              show("");
              report(undefined);
            }}
            placeholder={
              keep
                ? "已加密保存，留空沿用"
                : forget
                  ? "保存后清除密钥"
                  : route.plan
                    ? "Token Plan API Key"
                    : route.native
                      ? "百炼按量付费 API Key"
                      : "服务无需密钥可留空"
            }
          />
          <button
            aria-label={visible ? "隐藏生图密钥" : "显示生图密钥"}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
        <label>
          生图模型 ID
          <input
            aria-label="生图模型 ID"
            spellCheck={false}
            value={config.model}
            onChange={(e) => change({ model: e.target.value })}
            placeholder="输入服务商提供的生图模型 ID"
          />
        </label>
        <div className="model-pair">
          <label>
            图片尺寸
            <Select
              aria-label="图片尺寸"
              value={config.size}
              onChange={(e) => change({ size: e.target.value })}
            >
              <option value="">模型默认</option>
              <option value="1024x1024">正方形 1024 × 1024</option>
              <option value="1536x1024">横版 1536 × 1024</option>
              <option value="1024x1536">竖版 1024 × 1536</option>
            </Select>
          </label>
          {route.native ? (
            <label>
              返回格式
              <input
                aria-label="返回格式"
                readOnly
                value="图片链接 · 自动下载"
              />
            </label>
          ) : (
            <label>
              返回格式
              <Select
                aria-label="返回格式"
                value={config.response}
                onChange={(e) => change({ response: e.target.value })}
              >
                <option value="">自动识别</option>
                <option value="b64_json">Base64</option>
                <option value="url">图片链接</option>
              </Select>
            </label>
          )}
        </div>
        <div className="im-defaults">
          <label className="im-auto">
            <input
              type="checkbox"
              checked={config.automatic !== false}
              onChange={(e) => change({ automatic: e.target.checked })}
            />
            AI 出题时按需自动生图
          </label>
          <label>
            默认配图风格
            <Select
              aria-label="默认配图风格"
              value={String(config.style ?? 0)}
              onChange={(e) => change({ style: Number(e.target.value) })}
            >
              <option value="0">黑白线稿</option>
              <option value="1">彩色示意图</option>
              <option value="2">写实插图</option>
            </Select>
          </label>
        </div>
        <div className="help">
          优先用原图或适配的本地图。复杂题按需调用生图服务，费用在出题前提示。
        </div>
        {problem && !route.issue && <div className="help">{problem}</div>}
      </fieldset>
      {connection && (
        <div
          role="status"
          className={
            "im-result " +
            (connection.state === "listed" ? "model-ok" : "im-policy")
          }
        >
          {connection.message}
        </div>
      )}
      {sample && (
        <div className="im-sample">
          <img src={sample} alt="生图测试预览" />
          <span>
            <Check />
            测试成功，图片未入库
          </span>
        </div>
      )}
      {error && (
        <div className="model-alert" role="alert">
          {error}
        </div>
      )}
      {info.ai.locked && (
        <div className="model-alert">
          当前账户无法解密设置，请使用原 Windows 账户打开。
        </div>
      )}
      <div className="model-footer">
        {old ? (
          <button
            className="danger"
            disabled={!!busy || info.ai.locked}
            onClick={() => run("imageRemove")}
          >
            <Trash2 />
            删除配置
          </button>
        ) : (
          <small>
            <LockKeyhole />
            本机加密
          </small>
        )}
        <div style={{ flex: 1 }} />
        {busy === "test" || busy === "probe" ? (
          <button onClick={() => cancel.current?.abort()}>
            <LoaderCircle className="spin" />
            停止测试
          </button>
        ) : (
          <>
            <button
              className="soft"
              disabled={!!busy || info.ai.locked || !!problem}
              onClick={() => run("probe")}
            >
              <PlugZap />
              测试连接
            </button>
            <button
              className="soft"
              disabled={!!busy || info.ai.locked || !!problem}
              onClick={() => run("test")}
            >
              <TestTube2 />
              测试生图
            </button>
          </>
        )}
        <button
          className="primary"
          disabled={!!busy || info.ai.locked || !!problem}
          onClick={() => run("imageSave")}
        >
          {busy === "imageSave" ? <LoaderCircle className="spin" /> : <Check />}
          保存并启用
        </button>
      </div>
    </div>
  );
}
