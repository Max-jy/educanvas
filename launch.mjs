import { execFile } from "node:child_process";
try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const site = "http://127.0.0.1:" + (Number(process.env.PORT) || 4168);
async function running() {
  try {
    const r = await fetch(site + "/api/state", {
      signal: AbortSignal.timeout(1200),
    });
    return r.ok && "provider" in (await r.json());
  } catch {
    return false;
  }
}
if (!(await running())) {
  await import("./server.mjs");
  for (let i = 0; i < 30 && !(await running()); i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
}
console.log(
  "Open " +
    site +
    " in your browser. Keep the server window open while working.",
);
execFile("rundll32.exe", ["url.dll,FileProtocolHandler", site], () => {});
