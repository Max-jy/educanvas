import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
import { modelService } from "./models.mjs";
const { PORT = "4168", DATA_DIR = "data" } = process.env;
const port = Number(PORT),
  data = path.resolve(DATA_DIR),
  media = path.join(data, "images");
await fs.mkdir(media, { recursive: true });
const state = path.join(data, "workspace.json");
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
let current;
try {
  current = JSON.parse(await fs.readFile(state, "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
let writing = false;
async function body(req, limit) {
  const parts = [];
  for await (const buf of req) {
    limit -= buf.length;
    if (limit < 0) fail("内容过大，请缩小后重试", 413);
    parts.push(buf);
  }
  return Buffer.concat(parts);
}
async function json(req, limit = 32e6) {
  const raw = await body(req, limit);
  try {
    return JSON.parse(raw);
  } catch {
    fail("格式错误");
  }
}
const models = await modelService(data);
const mime = {
  ".txt": "text/plain; charset=utf-8",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".bcmap": "application/octet-stream",
  ".pfb": "application/octet-stream",
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".png": "image/png",
};
http
  .createServer(async (req, res) => {
    const send = (obj) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(obj));
    };
    try {
      const host = req.headers.host;
      if (!["127.0.0.1:" + port, "localhost:" + port].includes(host))
        fail("仅限本机", 403);
      if (
        req.method !== "GET" &&
        (req.headers.origin !== "http://" + host ||
          req.headers["x-educanvas"] !== "1")
      )
        fail("拒绝跨站写入", 403);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Cache-Control", "no-store");
      const url = new URL(req.url, "http://" + host).pathname;
      if (url === "/api/state" && req.method === "GET")
        return send({ current, ...models.info() });
      if (url === "/api/models" && req.method === "GET")
        return send(models.info());
      if (url === "/api/illustrate" && req.method === "POST") {
        const input = await json(req, 40000);
        const abort = new AbortController();
        res.on("close", () => {
          if (!res.writableEnded) abort.abort();
        });
        return send(await models.illustrate(input, abort.signal));
      }
      if (url === "/api/models" && req.method === "POST")
        return send(await models.settings(await json(req, 150000)));
      if (url === "/api/state" && req.method === "PUT") {
        const save = await json(req);
        if (
          !save?.doc?.pages?.length ||
          !Array.isArray(save.doc.bank) ||
          !Array.isArray(save.doc.history)
        )
          fail("白板数据无效");
        if (writing || save.rev !== (current?.rev || 0))
          fail("其他窗口已保存修改。请先导出备份再刷新", 409);
        writing = true;
        try {
          const next = { rev: save.rev + 1, doc: save.doc };
          await fs.writeFile(state + ".tmp", JSON.stringify(next));
          if (current) await fs.copyFile(state, state + ".bak");
          await fs.rename(state + ".tmp", state);
          current = next;
          return send({ rev: next.rev });
        } finally {
          writing = false;
        }
      }
      if (url === "/api/images" && req.method === "POST") {
        const buf = await body(req, 12e6);
        if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a")
          fail("图片无效");
        const id = randomUUID() + ".png";
        await fs.writeFile(path.join(media, id), buf);
        return send({ url: "/images/" + id });
      }
      if (url === "/api/classify" && req.method === "POST")
        return send(await models.classify(await json(req, 64000)));
      if (url === "/api/generate-stream" && req.method === "POST") {
        const options = await json(req, 10e6);
        const controller = new AbortController();
        res.on("close", () => {
          if (!res.writableEnded) controller.abort();
        });
        res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
        const emit = (event) => {
          if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
        };
        try {
          const questions = await models.generate(
            options,
            options.stream === false
              ? undefined
              : (preview) => emit({ preview }),
            controller.signal,
          );
          emit({ questions });
        } catch (e) {
          emit({ error: e.status ? e.message : "生成中断，请重试" });
        }
        return res.end();
      }
      if (
        (url === "/api/generate" || url === "/api/studio") &&
        req.method === "POST"
      ) {
        const options = await json(req, 16e6);
        const controller = new AbortController();
        res.on("close", () => {
          if (!res.writableEnded) controller.abort();
        });
        return send(
          url === "/api/studio"
            ? await models.studio(options, controller.signal)
            : await models.generate(options, undefined, controller.signal),
        );
      }
      if (req.method !== "GET") fail("无此操作", 404);
      const file = /^\/images\/[a-f0-9-]+\.png$/.test(url)
        ? path.join(media, path.basename(url))
        : path.join("dist", url === "/" ? "index.html" : url);
      if (url.includes("..") || !mime[path.extname(file)]) fail("不存在", 404);
      const buf = await fs.readFile(file);
      res.setHeader("Content-Type", mime[path.extname(file)]);
      res.end(buf);
    } catch (e) {
      res.statusCode = e.status || (e.code === "ENOENT" ? 404 : 500);
      send({
        error: e.status ? e.message : "本地读写失败，请检查文件与磁盘空间",
      });
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("EduCanvas http://127.0.0.1:" + port),
  );
