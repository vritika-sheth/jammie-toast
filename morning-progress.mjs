export const morningStages = [
  ["reading", "Reading your website"],
  ["positioning", "Finding products and useful details"],
  ["preparing", "Preparing your three drafts"],
  ["organizing", "Checking the drafts"],
];

function morningError(item) {
  return Object.assign(new Error(typeof item?.message === "string" ? item.message : ""), { code: item?.code, retryAfter: item?.retryAfter, requestId: item?.requestId });
}

export async function readMorningResponse(response, onStage, onDraft = () => {}) {
  if (!response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
    const body = await response.json();
    if (!response.ok) throw morningError(body);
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
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }

  for await (const item of records()) {
    if (item.error) throw morningError(item.error);
    if (item.brief) return item.brief;
    if (item.stage) onStage(item.stage);
    if (item.draft) onDraft(item.draft);
  }
  throw new Error("The service connection ended early. Retry or explore an example.");
}


export function morningRequest(payload, { signal, onStage, onDraft = () => {}, fetchImpl = fetch, timeoutMs = 29_000 }) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const requestSignal = AbortSignal.any([signal, deadline]);
  let draft;
  let abort;
  const stop = new Promise((_, reject) => {
    abort = () => reject(requestSignal.reason);
    if (requestSignal.aborted) abort();
    else requestSignal.addEventListener("abort", abort, { once: true });
  });
  const receive = async () => {
    const response = await fetchImpl("/api/morning", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify(payload), signal: requestSignal,
    });
    return readMorningResponse(response, onStage, candidate => {
      if (candidate.generationMode !== "rule_based" || !hasMorningProposals(candidate)) return;
      draft = candidate;
      onDraft(candidate);
    });
  };
  return Promise.race([stop, receive()]).catch(error => {
    if (signal.aborted) throw error;
    if (draft) return { ...draft, fallbackReason: deadline.aborted ? "client_timeout" : "stream_interrupted" };
    if (deadline.aborted) {
      throw morningError({ code: "website_timeout", message: "The request took too long. Try a product page or paste public business information." });
    }
    throw error;
  }).finally(() => requestSignal.removeEventListener("abort", abort));
}

export function hasMorningProposals(brief) {
  return Array.isArray(brief?.proposals) &&
    brief.proposals.map(item => item?.id).join(",") === "advertising,website,campaign";
}
