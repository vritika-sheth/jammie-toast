const log = {
  landings: 1, starts: 0, completions: 0, soloDurationMs: 0,
  peerStarts: 0, peerCompletions: 0, ctaViews: 0, ctaClicks: 0,
};
const countKeys = {
  brief_started: "starts", brief_completed: "completions",
  peer_review_started: "peerStarts", peer_comparison_completed: "peerCompletions",
  jammie_cta_viewed: "ctaViews", jammie_cta_clicked: "ctaClicks",
};
const events = new Set([
  "decision_room_entered", "brief_started", "decision_submitted", "brief_completed",
  "peer_review_started", "peer_comparison_completed", "reference_comparison_viewed",
  "daily_brief_started", "jammie_cta_viewed", "jammie_cta_clicked",
]);
const ratio = (total, opportunities) => opportunities ? total / opportunities : null;

export function track(event, { brief, proposal, mode, durationMs } = {}) {
  if (!events.has(event)) return;
  if (countKeys[event]) log[countKeys[event]]++;
  if (event === "brief_completed" && mode === "solo") log.soloDurationMs += durationMs ?? 0;
  const detail = { event, brief, proposal, mode, durationMs };
  window.dispatchEvent(new CustomEvent("decision-room:event", { detail }));
}

export function sessionMetrics() {
  return {
    ...log,
    briefStartRate: Number(log.starts > 0),
    completionRate: ratio(log.completions, log.starts),
    peerCompletionRate: ratio(log.peerCompletions, log.peerStarts),
    ctaClickRate: ratio(log.ctaClicks, log.ctaViews),
  };
}
