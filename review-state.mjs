import { briefById, briefVersion } from "./briefs.mjs";

const validTime = time => Number.isFinite(time) && time >= 0;

export function startReview(briefId, mode, time) {
  const brief = briefById(briefId);
  if (!brief || !["solo", "peer"].includes(mode) || !validTime(time)) return null;
  return {
    briefId, version: briefVersion, mode, phase: "review", round: 0,
    position: 0, reviews: [[]], started: time, last: time, duration: null,
  };
}

export function activeDecision(state) {
  if (state?.phase !== "review" || state.version !== briefVersion) return null;
  return briefById(state.briefId)?.decisions[state.position] ?? null;
}

export function submitDecision(state, proposalId, choice, round, time) {
  const active = activeDecision(state);
  if (!active || active.id !== proposalId || state.round !== round ||
      !["yes", "no"].includes(choice) || !validTime(time) || time < state.last) return state;
  const brief = briefById(state.briefId);
  const current = [...state.reviews[state.round], choice];
  const reviews = state.reviews.map((review, index) => index === state.round ? current : review);
  const position = state.position + 1;
  if (position < brief.decisions.length) return { ...state, position, reviews, last: time };
  if (state.mode === "peer" && state.round === 0) return { ...state, position, reviews, last: time, phase: "handoff" };
  return { ...state, position, reviews, last: time, duration: time - state.started, phase: "complete" };
}

export function beginSecondReview(state, time) {
  if (state?.phase !== "handoff" || !validTime(time) || time < state.last) return state;
  return { ...state, phase: "review", round: 1, position: 0, reviews: [...state.reviews, []], last: time };
}

export function reviewSummary(state) {
  if (state?.phase !== "complete" || state.version !== briefVersion) return null;
  const brief = briefById(state.briefId);
  if (!brief) return null;
  const rows = brief.decisions.map((decision, index) => ({
    decision, first: state.reviews[0][index], second: state.reviews[1]?.[index],
  }));
  return {
    brief, rows, duration: state.duration,
    approved: rows.filter(row => row.first === "yes").length,
    declined: rows.filter(row => row.first === "no").length,
    agreements: state.mode === "peer" ? rows.filter(row => row.first === row.second).length : null,
  };
}
