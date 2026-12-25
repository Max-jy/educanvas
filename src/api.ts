export async function api(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
) {
  const r = await fetch("/api/" + path, {
    method,
    signal,
    headers: {
      "X-EduCanvas": "1",
      "Content-Type": data instanceof Blob ? "image/png" : "application/json",
    },
    body: data instanceof Blob ? data : JSON.stringify(data),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "请求失败");
  return j;
}
