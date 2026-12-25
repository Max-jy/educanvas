// Providers may split a JSON string, a UTF-8 character or an SSE line at any byte.
export async function readQuestions(body, preview) {
  let pending = "",
    text = "",
    start = -1,
    depth = 0,
    quoted = false,
    escaped = false;
  const questions = [];
  function accept(chunk) {
    if (typeof chunk !== "string") return;
    const offset = text.length;
    text += chunk;
    if (text.length > 1000000) throw Error("response too large");
    for (let i = offset; i < text.length; ++i) {
      const c = text[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') quoted = false;
      } else if (c === '"' && depth) quoted = true;
      else if (c === "{") {
        if (!depth++) start = i;
      } else if (c === "}" && depth && !--depth) {
        // Only publish complete objects. The full array is checked again before saving.
        if (
          questions.length >= 5 ||
          text.lastIndexOf("<think>", i) > text.lastIndexOf("</think>", i)
        )
          continue;
        let q;
        try {
          q = JSON.parse(text.slice(start, i + 1));
        } catch {
          continue;
        }
        if (q?.stem && q.answer && q.solution) {
          questions.push(q);
          preview(questions);
        }
      }
    }
  }
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    if (pending.length > 2000000) throw Error("event too large");
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return text;
      if (!data) continue;
      const payload = JSON.parse(data);
      if (payload.error) throw Error("stream failed");
      accept(payload.choices?.[0]?.delta?.content);
    }
  }
  if (pending.startsWith("data:") && pending.slice(5).trim() !== "[DONE]")
    accept(JSON.parse(pending.slice(5)).choices?.[0]?.delta?.content);
  return text;
}
