import { imageRoute } from "./src/imageRoute.mjs";
import { lookup } from "node:dns/promises";
import https from "node:https";
import ipaddr from "ipaddr.js";

const fail = (message) => {
  throw Object.assign(new Error(message), { status: 502 });
};
const maximum = 16 * 1024 * 1024;

async function limited(body, limit) {
  if (!body) fail("图片服务未返回内容。");
  const parts = [];
  let length = 0;
  for await (const chunk of body) {
    length += chunk.length;
    if (length > limit) fail("返回图片过大，请改用较小尺寸。");
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

// Image CDN URLs are provider output. Never forward credentials or follow redirects.
// Resolve once, check the address and pin the TLS socket to that address.
async function download(value, base, signal) {
  const url = new URL(value, base + "/");
  if (url.username || url.password || url.href.length > 12288)
    fail("模型返回的图片地址不可用。");
  if (url.origin === new URL(base).origin) {
    const result = await fetch(url, { signal, redirect: "error" });
    if (!result.ok) fail("图片下载失败，请切换为 Base64 返回。");
    return limited(result.body, maximum);
  }
  if (url.protocol !== "https:" || url.port)
    fail("跨站图片仅支持公网 HTTPS，请改用 Base64 返回。");
  const { address } = await lookup(url.hostname, { family: 4 });
  if (ipaddr.parse(address).range() !== "unicast")
    fail("无法读取该图片地址，请使用 Base64 返回。");
  const response = await new Promise((resolve, reject) => {
    https
      .get(
        url,
        {
          signal,
          agent: false,
          family: 4,
          lookup: (_host, _opts, cb) => cb(null, address, 4),
        },
        resolve,
      )
      .on("error", reject);
  });
  if (response.statusCode !== 200) {
    response.destroy();
    fail("模型已返回链接，图片下载失败，请切换为 Base64 返回。");
  }
  return limited(response, maximum);
}
function format(bytes) {
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "png";
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "jpeg";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  fail("返回内容不是 PNG、JPEG 或 WebP 图片。");
}
function aliError(code, status) {
  const known = new Map([
    ["InvalidApiKey", "请检查百炼密钥、套餐及所属地域"],
    ["AccessDenied", "请确认业务空间和模型调用权限"],
    ["Arrearage", "请检查百炼账户余额和服务状态"],
    ["DataInspectionFailed", "绘图要求或生成图片未通过内容审核"],
    ["InvalidParameter", "请核对万相模型、图片尺寸和绘图要求"],
    ["ModelNotFound", "请检查模型 ID 和当前地域是否支持该模型"],
    ["Throttling", "请求频率过高，请稍后重试"],
  ]);
  const detail = known.get(code);
  if (detail) fail("百炼返回 " + status + "（" + code + "），" + detail + "。");
}
// A model listing is advisory. Never fall back to a billable generation.
export async function checkImageConnection(cfg, signal) {
  const route = imageRoute(cfg.base, cfg.model, cfg.key);
  if (route.issue) throw Object.assign(new Error(route.issue), { status: 400 });
  const timeout = AbortSignal.timeout(12000);
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout;
  try {
    const response = await fetch(route.modelsUrl, {
      method: "GET",
      redirect: "error",
      signal: stop,
      headers: {
        Accept: "application/json",
        ...(cfg.key ? { Authorization: "Bearer " + cfg.key } : {}),
      },
    });
    if (!response.ok) {
      await response.body?.cancel();
      const status = response.status;
      if (status === 401 || status === 403)
        fail(
          "模型列表访问被拒绝（HTTP " +
            status +
            "），请检查密钥、地域和访问权限。",
        );
      if ([404, 405, 501].includes(status))
        return {
          state: "unknown",
          message:
            "该地址没有提供模型列表（HTTP " +
            status +
            "）。无法确认鉴权或生图能力。",
        };
      fail(
        "模型列表请求失败（HTTP " + status + "），请检查服务地址或稍后再试。",
      );
    }
    const body = await limited(response.body, 2 * 1024 * 1024);
    let data;
    try {
      data = JSON.parse(body.toString("utf8"))?.data;
    } catch {}
    if (!Array.isArray(data))
      return {
        state: "unknown",
        message: "接口有响应，但没有返回可识别的模型列表。未验证生图能力。",
      };
    if (!data.some((model) => model?.id === cfg.model))
      return {
        state: "unlisted",
        message:
          "已连接，列表中没有找到该模型。部分服务不列出生图模型，尚未验证生图能力。",
      };
    return {
      state: "listed",
      message: "连接成功，模型列表包含此模型。未生成图片，也未验证生图权限。",
    };
  } catch (err) {
    if (err.status) throw err;
    fail(
      timeout.aborted
        ? "连接测试超时，请稍后再试。"
        : "无法连接模型列表，请检查网络和服务地址。",
    );
  }
}
export async function drawImage(cfg, prompt, signal) {
  const route = imageRoute(cfg.base, cfg.model, cfg.key);
  if (route.issue) throw Object.assign(new Error(route.issue), { status: 400 });
  if (route.native && !cfg.key) fail("请填写对应服务的生图 API Key。");
  const timeout = AbortSignal.timeout(240000);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const payload = route.native
    ? {
        model: cfg.model,
        input: { messages: [{ role: "user", content: [{ text: prompt }] }] },
        parameters: {
          n: 1,
          ...(cfg.size ? { size: cfg.size.replace("x", "*") } : {}),
        },
      }
    : {
        model: cfg.model,
        prompt,
        n: 1,
        ...(cfg.size ? { size: cfg.size } : {}),
        ...(cfg.response ? { response_format: cfg.response } : {}),
      };
  try {
    const result = await fetch(route.url, {
      method: "POST",
      redirect: "error",
      signal: stop,
      headers: {
        "Content-Type": "application/json",
        ...(cfg.key ? { Authorization: "Bearer " + cfg.key } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!result.ok) {
      if (route.native) {
        let code;
        try {
          code = JSON.parse(
            (await limited(result.body, 65536)).toString("utf8"),
          ).code;
        } catch {}
        aliError(code, result.status);
      } else await result.body?.cancel();
      const hint = {
        400: "请检查模型 ID、尺寸和返回格式，或调整绘图要求",
        401: "请检查生图密钥",
        403: "请检查生图模型权限",
        404: "请检查生图地址与模型 ID",
        422: "请调整请求参数或提示词",
        429: "额度不足或请求过于频繁",
      }[result.status];
      fail(
        "生图服务返回 " +
          result.status +
          "，" +
          (hint || "请稍后重试或检查接口兼容性") +
          "。",
      );
    }
    let bytes;
    if (result.headers.get("content-type")?.startsWith("image/")) {
      bytes = await limited(result.body, maximum);
    } else {
      const raw = await limited(result.body, Math.ceil(maximum * 1.4));
      let reply;
      try {
        reply = JSON.parse(raw.toString("utf8"));
      } catch {
        fail("接口未返回有效 JSON，请核对生图服务地址。");
      }
      const contents = reply?.output?.choices?.[0]?.message?.content;
      const data = route.native
        ? {
            url: Array.isArray(contents)
              ? contents.find((entry) => typeof entry?.image === "string")
                  ?.image
              : undefined,
          }
        : reply?.data?.[0];
      const image = data?.b64_json || data?.url;
      if (route.native && !image) {
        aliError(reply?.code, result.status);
        fail("万相未返回图片链接，请检查模型和同步接口，或调整绘图要求。");
      }
      if (typeof image !== "string" || !image)
        fail(
          "未收到图片，请使用同步 Images API，返回 data[0].b64_json 或 data[0].url。",
        );
      if (data.b64_json || image.startsWith("data:image/")) {
        bytes = Buffer.from(
          image.replace(/^data:image\/(?:png|jpeg|webp);base64,/, ""),
          "base64",
        );
      } else {
        try {
          bytes = await download(image, cfg.base, stop);
        } catch (err) {
          if (!route.native || stop.aborted) throw err;
          fail(
            "万相已返回图片链接，但本机下载失败。请检查网络和图片大小，重新生成可能再次计费。",
          );
        }
      }
    }
    if (bytes.length > maximum) fail("图片超过 16 MB，请选择较小的输出尺寸。");
    return {
      image:
        "data:image/" + format(bytes) + ";base64," + bytes.toString("base64"),
    };
  } catch (err) {
    if (err.status) throw err;
    fail(
      timeout.aborted
        ? "等待生图超时，已提交的任务可能仍计费。"
        : "未能获取生成的图片，请检查网络、接口地址和返回格式。",
    );
  }
}
