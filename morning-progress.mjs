export const morningStages = [
  ["reading", "Reading your website"],
  ["positioning", "Understanding your positioning"],
  ["preparing", "Preparing marketing directions"],
  ["organizing", "Organizing your brief"],
];

export async function readMorningResponse(response, onStage) {
  if (!response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
    const body = await response.json();
    if (!response.ok) throw new Error(typeof body.message === "string" ? body.message : "");
    return body;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  async function* records() {
    try {
      while (true) {
        const { value, done } = await reader.read();
        pending += decoder.decode(value, { stream: !done });
        const lines = pending.split("\n");
        pending = lines.pop();
        for (const line of lines) if (line.trim()) yield JSON.parse(line);
        if (done) {
          if (pending.trim()) yield JSON.parse(pending);
          return;
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }

  for await (const item of records()) {
    if (item.error) throw new Error(item.error.message);
    if (item.brief) return item.brief;
    if (item.stage) onStage(item.stage);
  }
  throw new Error("The service connection ended early. Retry or explore an example.");
}
