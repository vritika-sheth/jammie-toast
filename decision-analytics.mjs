const log = {
  landings: 1, starts: 0, completions: 0, soloDurationMs: 0,
  peerStarts: 0, peerCompletions: 0, ctaViews: 0, ctaClicks: 0,
  personalizedBriefs: 0, analysisDurationMs: 0, approvals: 0, downloads: 0, feedbackResponses: 0,
};
const countKeys = {
  brief_started: "starts", brief_completed: "completions",
  peer_review_started: "peerStarts", peer_comparison_completed: "peerCompletions",
  jammie_cta_viewed: "ctaViews", jammie_cta_clicked: "ctaClicks",
  website_analysis_completed: "personalizedBriefs", recommendation_approved: "approvals",
  brief_downloaded: "downloads", founder_feedback: "feedbackResponses",
};
const events = new Set([
  "decision_room_entered", "brief_started", "decision_submitted", "brief_completed",
  "peer_review_started", "peer_comparison_completed", "reference_comparison_viewed",
  "daily_brief_started", "jammie_cta_viewed", "jammie_cta_clicked",
  "website_analysis_started", "website_analysis_completed", "website_analysis_failed",
  "recommendation_approved", "recommendation_declined", "brief_copied", "brief_downloaded", "founder_feedback",
]);
const ratio = (total, opportunities) => opportunities ? total / opportunities : null;

export function track(event, { brief, proposal, mode, durationMs, generation, format, feedback } = {}) {
  if (!events.has(event)) return;
  if (countKeys[event]) log[countKeys[event]]++;
  if (event === "brief_completed" && mode === "solo") log.soloDurationMs += durationMs ?? 0;
  if (event === "website_analysis_completed") log.analysisDurationMs += durationMs ?? 0;
  const detail = { event, experience: mode === "personalized" ? "personalized" : "sample", brief, proposal, mode, durationMs, generation, format, feedback };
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
