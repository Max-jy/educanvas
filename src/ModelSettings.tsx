import { ImageSettings, type ImageProfile } from "./ImageSettings";
import { ask, Select, Suggest } from "./Controls";
import { useState } from "react";
import {
  ImagePlus,
  Sparkles,
  Plus,
  HardDrive,
  LockKeyhole,
  Trash2,
  LoaderCircle,
  Check,
  PlugZap,
  Cloud,
  Cpu,
  Eye,
  EyeOff,
  ScanLine,
  RefreshCw,
} from "lucide-react";
import { api } from "./Assistant";
import "./models.css";

type Profile = {
  id: string;
  name: string;
  model: string;
  base: string;
  vision?: string;
  fixed?: boolean;
  hasKey?: boolean;
  textOnly?: boolean;
};
export type ModelInfo = {
  ai: {
    image?: ImageProfile | null;
    revision: string;
    locked: boolean;
    profiles: Profile[];
    active: string;
  };
  model: string | null;
  provider: string | null;
};
const presets = [
  ["自定义", ""],
  ["DeepSeek", "https://api.deepseek.com"],
  ["OpenAI", "https://api.openai.com/v1"],
  [
    "阿里云百炼",
    "https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
  ],
  ["Ollama", "http://127.0.0.1:11434/v1"],
  ["LM Studio", "http://127.0.0.1:1234/v1"],
];
const template: Profile = {
  id: "",
  name: "本地模板",
  model: "",
  base: "",
  fixed: true,
};
const empty = { id: "new", name: "", model: "", base: "" };
function sample() {
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 100;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "white";
  c.fillRect(0, 0, 240, 100);
  c.fillStyle = "#151c32";
  c.font = "bold 68px Arial";
  c.fillText(digits, 43, 74);
  return { digits, image: canvas.toDataURL() };
}
export function ModelSettings({
  info,
  update,
  done,
  storage,
}: {
  info: ModelInfo;
  update: (s: ModelInfo) => void;
  done: (s: string) => void;
  storage: () => void;
}) {
  const { profiles, active, revision, locked } = info.ai;
  const all = [template, ...profiles];
  const [form, set] = useState<Profile>(
    () => all.find((x) => x.id === active && active) || empty,
  );
  const [preset, selectPreset] = useState(
    presets.find((x) => x[1] === form.base)?.[0] || "自定义",
  );
  const [key, type] = useState(""),
    [show, reveal] = useState(false),
    [clear, forget] = useState(false);
  const [list, options] = useState<string[]>([]),
    [busy, wait] = useState(""),
    [status, notify] = useState(""),
    [error, warn] = useState("");
  const original = all.find((x) => x.id === form.id);
  const keepKey =
    !!original?.hasKey && original.base === form.base && !key && !clear;
  const [paint, editPaint] = useState(false);
  const local = form.id === "cpu";
  function reset() {
    warn("");
    notify("");
  }
  function choose(p: Profile) {
    editPaint(false);
    set(p);
    selectPreset(presets.find((x) => x[1] === p.base)?.[0] || "自定义");
    reset();
    options([]);
    forget(false);
    type("");
    reveal(false);
  }
  function change(v: Partial<Profile>) {
    if (v.base !== undefined) {
      type("");
      options([]);
      forget(false);
      reveal(false);
    }
    reset();
    set({ ...form, ...v });
  }
  async function run(action: string) {
    if (busy) return;
    if (
      action === "delete" &&
      !(await ask("删除此配置和保存的密钥？如果正在使用，将切回本地模板。"))
    )
      return;
    reset();
    wait(action);
    try {
      if (
        !form.fixed &&
        action !== "delete" &&
        (!form.base.trim() || form.base.includes("{"))
      )
        throw Error(
          "请填写完整的接口地址，百炼用户请将 {WorkspaceId} 替换为工作空间 ID。",
        );
      const test = action === "vision" ? sample() : null;
      const reply = await api("models", "POST", {
        action,
        revision,
        id: form.id === "new" ? "" : form.id,
        name: form.name,
        model: form.model,
        vision: form.vision,
        base: form.base,
        key,
        keepKey,
        image: test?.image,
      });
      if (action === "list") {
        options(reply.models);
        notify(
          "已获取 " + reply.models.length + " 个模型，可在下方选择或输入 ID。",
        );
        return;
      }
      if (action === "test") {
        notify(
          local
            ? "本机模型已生成测试题，可用于文字出题。"
            : "文字连接成功。圈选出题请另测识图。",
        );
        return;
      }
      if (test) {
        if (reply.digits !== test.digits)
          throw Error("未正确识别测试图片，请确认模型支持图片输入。");
        notify("识图成功，模型正确读出了测试数字。");
        return;
      }
      update(reply);
      done(
        action === "delete"
          ? "配置已删除"
          : reply.ai.active
            ? "已启用 " + reply.model
            : "已切换至本地模板",
      );
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait("");
    }
  }
  const icon = (p: Profile) =>
    p.id === "cpu" ? <Cpu /> : p.id ? <Cloud /> : <HardDrive />;
  return (
    <div className="model-layout">
      <div className="model-nav">
        <button
          className={"im-nav " + (paint ? "selected" : "")}
          disabled={!!busy}
          onClick={() => editPaint(!paint)}
        >
          <ImagePlus />
          <span>AI 生图</span>
          {info.ai.image && <small>已配置</small>}
        </button>
        <div className="model-list">
          {all.map((p) => (
            <button
              key={p.id}
              disabled={!!busy}
              className={!paint && form.id === p.id ? "selected" : ""}
              onClick={() => choose(p)}
            >
              {icon(p)}
              <span>{p.name}</span>
              {active === p.id && <small>当前</small>}
            </button>
          ))}
          <button
            disabled={!!busy}
            className={!paint && form.id === "new" ? "selected" : ""}
            onClick={() => choose(empty)}
          >
            <Plus />
            添加配置
          </button>
        </div>
        <button className="storage-link" onClick={storage}>
          <HardDrive />
          本地存储与备份
        </button>
      </div>
      {paint ? (
        <ImageSettings
          info={info}
          update={update}
          done={(on) => done(on ? "已启用 AI 生图" : "生图配置已删除")}
        />
      ) : (
        <div className="model-right">
          <fieldset disabled={!!busy}>
            {form.fixed ? (
              <div className="fixed-info">
                <div className="model-badge">{icon(form)}</div>
                <h3>{form.name}</h3>
                <strong>{form.model || "离线练习"}</strong>
                <p>
                  {local
                    ? "轻量文字模型，使用本机 CPU 推理，无需密钥。适合简单的短题，首次可先试 1 道。它不能识别手写或截图，生成的题目和答案需要核对。"
                    : form.id
                      ? "读取自服务端环境变量。如需自定义，请添加一条新配置。"
                      : "无需联网。在知识点目录可筛选数学、物理和化学的本地练习。圈选和手动输入模式支持二次函数。"}
                </p>
                {form.base && <code>{form.base}</code>}
                {form.id && (
                  <button className="soft" onClick={() => run("test")}>
                    <PlugZap />
                    测试连接
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="model-pair">
                  <label>
                    服务商
                    <Select
                      aria-label="服务商"
                      value={preset}
                      onChange={(e) => {
                        const [name, base] = presets.find(
                          (x) => x[0] === e.target.value,
                        )!;
                        selectPreset(name);
                        change({
                          name: base ? name : "",
                          base,
                          model: "",
                          vision: "",
                        });
                      }}
                    >
                      {presets.map(([name]) => (
                        <option key={name}>{name}</option>
                      ))}
                    </Select>
                  </label>
                  <label>
                    配置名称
                    <input
                      maxLength={48}
                      value={form.name}
                      onChange={(e) => change({ name: e.target.value })}
                      placeholder="可选，便于区分"
                    />
                  </label>
                </div>
                <label>
                  服务地址 <small>Base URL</small>
                  <input
                    autoComplete="off"
                    value={form.base}
                    onChange={(e) => change({ base: e.target.value })}
                    placeholder="https://example.com/v1"
                    spellCheck={false}
                  />
                </label>
                <div className="help">
                  兼容 OpenAI Chat Completions，支持填写完整接口地址。
                </div>
                <div className="between">
                  <label htmlFor="apiKey">API Key</label>
                  {original?.hasKey && original.base === form.base && (
                    <button
                      className="link"
                      onClick={() => {
                        forget(!clear);
                        type("");
                        reset();
                      }}
                    >
                      {clear ? "保留原密钥" : "移除原密钥"}
                    </button>
                  )}
                </div>
                <div className="secret">
                  <input
                    id="apiKey"
                    autoComplete="off"
                    spellCheck={false}
                    type={show ? "text" : "password"}
                    value={key}
                    onChange={(e) => {
                      type(e.target.value);
                      reset();
                    }}
                    placeholder={
                      keepKey
                        ? "已加密保存，留空沿用"
                        : clear
                          ? "已标记移除，保存后生效"
                          : "输入密钥，无需鉴权可留空"
                    }
                  />
                  <button
                    aria-label={show ? "隐藏密钥" : "显示密钥"}
                    data-hint={show ? "隐藏密钥" : "显示密钥"}
                    onClick={() => reveal(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                <div className="between">
                  <label htmlFor="modelId">
                    出题模型 <small>Model ID</small>
                  </label>
                  <button className="link" onClick={() => run("list")}>
                    <RefreshCw />
                    获取模型列表
                  </button>
                </div>
                <Suggest
                  id="modelId"
                  autoComplete="off"
                  items={list}
                  placeholder="输入模型 ID，或从列表选择"
                  value={form.model}
                  onChange={(e) => change({ model: e.target.value })}
                />

                <label>
                  识图模型 <small>选填</small>
                  <Suggest
                    items={list}
                    autoComplete="off"
                    value={form.vision || ""}
                    onChange={(e) => change({ vision: e.target.value })}
                    placeholder="留空使用出题模型"
                  />
                </label>
                <div className="help">
                  圈选出题会使用此模型，需支持图片输入。
                </div>
                <div className="test-actions">
                  <button className="soft" onClick={() => run("test")}>
                    <PlugZap />
                    测试连接
                  </button>
                  <button className="soft" onClick={() => run("vision")}>
                    <ScanLine />
                    测试识图
                  </button>
                </div>
                <div className="help">
                  测试仅发送短文本或数字图片，服务商可能计费。
                </div>
              </>
            )}
          </fieldset>
          {locked && (
            <div className="model-alert">
              当前 Windows 账户无法解密设置。请使用原账户打开白板。
            </div>
          )}
          {busy ? (
            <div className="model-ok" role="status">
              <LoaderCircle className="spin" />
              正在处理，请稍候…
            </div>
          ) : error || status ? (
            <div className={error ? "model-alert" : "model-ok"} role="status">
              {error || status}
            </div>
          ) : null}
          <div className="model-footer">
            {original && !form.fixed ? (
              <button
                className="danger"
                disabled={!!busy}
                onClick={() => run("delete")}
              >
                <Trash2 />
                删除
              </button>
            ) : (
              <small>
                <LockKeyhole />
                本机加密保存
              </small>
            )}
            <button
              className="primary"
              disabled={locked || !!busy || (form.fixed && active === form.id)}
              onClick={() => run(form.fixed ? "activate" : "save")}
            >
              {form.fixed && active === form.id ? <Check /> : <Sparkles />}
              {form.fixed
                ? active === form.id
                  ? "使用中"
                  : "切换使用"
                : "保存并启用"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
