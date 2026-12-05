import test from "node:test";
import assert from "node:assert/strict";
import { briefById, briefs, briefVersion, dailyBrief } from "../briefs.mjs";
import { activeDecision, beginSecondReview, reviewSummary, startReview, submitDecision } from "../review-state.mjs";
import { getJammieDestination } from "../decision-config.mjs";

function finish(round, choices) {
  return choices.reduce((state, choice, index) =>
    submitDecision(state, activeDecision(state).id, choice, state.round, state.last + 100 + index), round);
}

test("three fictional briefs have three distinct complete proposals each", () => {
  assert.equal(briefs.length, 3);
  const ids = new Set();
  for (const brief of briefs) {
    assert.ok(brief.brand && brief.industry && brief.product && briefVersion);
    assert.equal(brief.decisions.length, 3);
    for (const proposal of brief.decisions) {
      assert.match(proposal.id, new RegExp("^" + brief.id + "-[A-C]$"));
      assert.ok(proposal.category && proposal.title && proposal.context && proposal.reasoning && proposal.visual.title);
      assert.ok(["yes", "no"].includes(proposal.reference.choice));
      assert.ok(proposal.reference.reason);
      ids.add(proposal.id);
    }
  }
  assert.equal(ids.size, 9);
  assert.equal(briefById("__proto__"), null);
});

test("every solo brief records each yes/no combination and actual duration", () => {
  for (const brief of briefs) for (let mask = 0; mask < 8; mask++) {
    const start = startReview(brief.id, "solo", 1000);
    const choices = Array.from({ length: 3 }, (_, index) => mask & (1 << index) ? "yes" : "no");
    const state = finish(start, choices);
    const summary = reviewSummary(state);
    assert.deepEqual(summary.rows.map(row => row.first), choices);
    assert.equal(summary.approved + summary.declined, 3);
    assert.equal(summary.duration, 303);
    assert.equal(summary.agreements, null);
    assert.equal(start.reviews[0].length, 0);
    assert.equal(activeDecision(startReview(brief.id, "solo", 2500)).id, brief.decisions[0].id);
  }
});

test("comparison preserves brief and order and guards reveal until both finish", () => {
  const first = startReview(briefs[1].id, "peer", 0);
  const handoff = finish(first, ["yes", "no", "no"]);
  assert.equal(handoff.phase, "handoff");
  assert.equal(reviewSummary(handoff), null);
  assert.equal(activeDecision(handoff), null);
  assert.equal(submitDecision(handoff, undefined, "yes", 0, 750), handoff);
  const second = beginSecondReview(handoff, 800);
  assert.equal(second.version, first.version);
  assert.equal(second.briefId, first.briefId);
  assert.equal(activeDecision(second).id, activeDecision(first).id);
  assert.equal(reviewSummary(second), null);
  const result = reviewSummary(finish(second, ["yes", "yes", "no"]));
  assert.equal(result.agreements, 2);
  assert.deepEqual(result.rows.map(row => [row.first, row.second]), [["yes","yes"],["no","yes"],["no","no"]]);
});

test("invalid inputs, premature handoff, and repeated submissions leave state unchanged", () => {
  assert.equal(startReview("missing", "solo", 0), null);
  assert.equal(startReview(briefs[0].id, "online", 0), null);
  assert.equal(startReview(briefs[0].id, "solo", NaN), null);
  const start = startReview(briefs[0].id, "solo", 20);
  const id = activeDecision(start).id;
  assert.equal(beginSecondReview(start, 30), start);
  assert.equal(submitDecision(start, id, "maybe", 0, 30), start);
  assert.equal(submitDecision(start, id, "yes", 1, 30), start);
  assert.equal(submitDecision(start, id, "yes", 0, 10), start);
  const next = submitDecision(start, id, "yes", 0, 30);
  assert.equal(submitDecision(next, id, "no", 0, 31), next);
});

test("daily rotation follows UTC days and HTTPS CTA configuration is validated", () => {
  const nearMidnight = new Date("2026-12-01T23:59:59Z");
  assert.equal(dailyBrief(nearMidnight), dailyBrief(new Date("2026-12-01T00:00:00Z")));
  assert.notEqual(dailyBrief(nearMidnight), dailyBrief(new Date("2026-12-02T00:00:00Z")));
  const url = "https://example.test/jammie?source=approved";
  assert.deepEqual(getJammieDestination(url), {url, fallback: false});
  for (const bad of ["", "javascript:alert(1)", "http://example.test/", "https://user:pass@example.test/"]) {
    assert.deepEqual(getJammieDestination(bad), {url:"https://jammie.ai/",fallback:true});
  }
});
