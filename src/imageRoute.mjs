const nativePath = "/api/v1/services/aigc/multimodal-generation/generation";
export const planNotice =
  "阿里云规定 Token Plan 仅供编程及智能体工具交互使用，不允许自建应用后端调用。请先确认使用授权。";
const planHost = /^token-plan\.[a-z0-9-]+\.maas\.aliyuncs\.com$/;
const aliHost =
  /^(?:dashscope(?:-intl)?\.aliyuncs\.com|[a-z0-9-]+\.[a-z0-9-]+\.maas\.aliyuncs\.com)$/;

// The UI and server resolve the same destination. Never move keys between origins.
export function imageRoute(base, model, key = "") {
  let url;
  try {
    url = new URL(base.trim());
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error();
  } catch {
    return {
      url: "",
      modelsUrl: "",
      native: false,
      plan: false,
      issue: "请填写完整的生图地址，不含账号、密码和查询参数。",
    };
  }
  const host = url.hostname.replace(/\.$/, "");
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(/\/(?:images\/generations|chat\/completions)$/, "");
  const aliyun = aliHost.test(host);
  const plan = planHost.test(host);
  const explicit = path.endsWith(nativePath);
  const native =
    explicit ||
    (aliyun && /^wan2\.7-image(?:-pro)?$/i.test(model.trim())) ||
    (plan && /^qwen-image/i.test(model.trim()));
  let issue = "";
  if (aliyun && !plan && key.trim().startsWith("sk-sp-"))
    issue =
      "Token Plan 密钥与当前百炼地址不匹配。请核对服务地址和密钥，不会自动切换计费渠道。";
  else if (
    aliyun &&
    native &&
    !explicit &&
    !["", "/api/v1", "/compatible-mode/v1"].includes(path)
  )
    issue = "请填写百炼服务域名、兼容模式基础地址或完整的同步生图地址。";
  else if (aliyun && host.startsWith("workspaceid."))
    issue = "请将 WorkspaceId 换成百炼控制台中的真实业务空间 ID。";
  const root = explicit
    ? path.slice(0, -nativePath.length)
    : native
      ? ""
      : path;
  const target = native ? root + nativePath : path + "/images/generations";
  const modelsPath = native
    ? root + "/compatible-mode/v1/models"
    : path + "/models";
  return {
    url: url.origin + target,
    modelsUrl: url.origin + modelsPath,
    native,
    plan,
    issue,
  };
}
