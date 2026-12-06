import { createMorningRoom } from "./morning-room.mjs";
import { briefById, briefs, briefVersion, dailyBrief } from "./briefs.mjs";
import { activeDecision, beginSecondReview, reviewSummary, startReview, submitDecision } from "./review-state.mjs";
import { creativePreview } from "./previews.mjs";
import { getJammieDestination } from "./decision-config.mjs";
import { track } from "./decision-analytics.mjs";

const screen = document.getElementById("screen");
const featured = briefs[0];
let review = null;
let visibleCta;

function element(tag, text, className) {
  const value = document.createElement(tag);
  if (text !== undefined) value.textContent = text;
  if (className) value.className = className;
  return value;
}

function group(className, ...children) {
  const value = element("div", undefined, className);
  value.append(...children);
  return value;
}

function button(label, action, handler, style = "secondary") {
  const value = element("button", label, `button ${style}`);
  value.type = "button";
  value.dataset.action = action;
  value.addEventListener("click", handler);
  return value;
}

function heading(parts, className = "") {
  const title = element("h1", Array.isArray(parts) ? parts[0] : parts, className);
  if (Array.isArray(parts)) title.append(" ", element("em", parts[1]));
  title.tabIndex = -1;
  return title;
}

function mount(view, focus = true) {
  visibleCta?.disconnect();
  visibleCta = null;
  screen.replaceChildren(view);
  if (focus) {
    window.scrollTo({ top: 0, behavior: "instant" });
    view.querySelector("h1")?.focus({ preventScroll: true });
  }
}

function exampleTile() {
  const first = featured.decisions[0];
  const tile = element("aside", undefined, "landing-preview");
  tile.setAttribute("aria-label", "Example prepared proposal");
  const meta = group("preview-meta",
    element("span", `${featured.id} / 01`, "mono"),
    element("span", first.category, "category")
  );
  const details = group("preview-details",
    element("p", featured.brand + "  /  fictional skincare brand", "mono caption-brand"),
    element("h2", first.title),
    element("p", first.reasoning, "muted")
  );
  tile.append(meta, creativePreview(featured, first, true), details);
  return tile;
}

function sampleLanding(focus = true) {
  review = null;
  const view = element("section", undefined, "landing");
  const eyebrow = element("p", "Sample mode · Fictional brand briefs", "kicker");
  const intro = group("landing-copy",
    eyebrow,
    heading(["The marketing is ready.", "Make the call."]),
    element("p", "Step inside a prepared marketing brief. Review the decisions, trust your judgment and discover what working with a marketing teammate could feel like.", "intro"),
    group("entry-actions",
      button("Enter the decision room", "enter", () => begin(featured), "primary"),
      button("Compare with another person", "peer", () => peerSetup())
    ),
    element("p", "All the marketing decisions. None of the preparation.", "mono entry-note")
  );
  const main = group("landing-grid", intro, exampleTile());
  const next = group("landing-more",
    button("Back to Your First Morning", "personalized", () => landing(true), "text-button"),
    button("Browse briefs", "library", () => library(), "text-button"),
    button("Open today’s brief", "daily", () => begin(dailyBrief(), "solo", "daily"), "text-button")
  );
  view.append(main, next);
  mount(view, focus);
}

function library(mode = "solo") {
  const page = element("section", undefined, "inner library");
  page.append(element("p", "Prepared briefs", "kicker"), heading("Choose a review."),
    element("p", "Each fictional brand has three ready-to-review directions.", "intro"));
  const catalog = group("catalog");
  for (const brief of briefs) {
    const item = element("article", undefined, "catalog-card");
    item.append(element("p", brief.id + " / " + brief.industry, "mono"),
      element("h2", brief.brand),
      element("p", brief.line, "muted"),
      button(`Review ${brief.brand}`, `open-${brief.id}`, () => mode === "peer" ? peerSetup(brief) : begin(brief)));
    catalog.append(item);
  }
  page.append(catalog, button("Back to the room", "home", () => landing(true), "text-button"));
  mount(page);
}

function peerSetup(brief = featured) {
  const page = element("section", undefined, "inner handoff");
  page.append(
    element("p", "Blind review · Same device", "kicker"),
    heading("Same brief. Separate calls."),
    element("p", "Two people review the same three proposals in order, taking turns on this device. You’ll both see the decisions after the second review is complete.", "intro"),
    group("handoff-card",
      element("p", `${brief.id} / Version ${briefVersion}`, "mono"),
      element("h2", brief.brand),
      element("p", "Hand the device to the first reviewer when you’re ready.", "muted")
    ),
    group("entry-actions", button("Start reviewer 1", "peer-start", () => begin(brief, "peer"), "primary"),
      button("Choose a brief", "peer-library", () => library("peer")),
      button("Continue solo", "continue-solo", () => begin(brief), "text-button")),
    element("p", "Online matching is unavailable.", "mono entry-note")
  );
  mount(page);
}

function begin(brief, mode = "solo", source) {
  review = startReview(brief.id, mode, performance.now());
  track("decision_room_entered", { brief: brief.id, mode });
  if (mode === "peer") track("peer_review_started", { brief: brief.id, mode });
  if (source === "daily") track("daily_brief_started", { brief: brief.id, mode });
  track("brief_started", { brief: brief.id, mode });
  renderDecision();
}

function renderDecision() {
  const decision = activeDecision(review);
  const brief = briefById(review.briefId);
  const round = review.round;
  const position = review.position;
  const total = brief.decisions.length;
  const page = element("section", undefined, "review");
  const progress = group("progress");
  progress.setAttribute("aria-label", `Proposal ${position + 1} of ${total}`);
  brief.decisions.forEach((_, index) => {
    const segment = element("span");
    segment.dataset.state = index < position ? "done" : index === position ? "active" : "next";
    progress.append(segment);
  });
  const bar = group("review-top",
    group("brief-brand", element("span", brief.brand), element("span", `${brief.industry} · Fictional brand`)),
    group("review-status",
      element("span", review.mode === "peer" ? `Reviewer ${round + 1} · Proposal ${position + 1}/${total}` : `Proposal ${position + 1} of ${total}`, "mono"),
      progress)
  );
  const title = heading(decision.title, "proposal-title");
  const approve = button("YES — Approve direction", "yes", event => { if (event.detail <= 1) record(decision.id, "yes", round); }, "primary");
  const decline = button("NO — Decline direction", "no", event => { if (event.detail <= 1) record(decision.id, "no", round); });
  const copy = group("proposal-copy",
    group("proposal-meta", element("span", decision.id, "mono"), element("span", decision.category, "category")),
    title,
    group("context",
      group("context-item", element("h2", "Context"), element("p", decision.context)),
      group("context-item", element("h2", "Why this direction"), element("p", decision.reasoning))
    ),
    group("decision-actions", approve, decline),
    element("p", "Nothing is executed or published.", "mono review-disclaimer")
  );
  const preview = group("proposal-preview", creativePreview(brief, decision));
  page.append(bar, group("proposal-grid", preview, copy));
  if (review.mode === "peer") {
    page.append(button("Leave peer review", "cancel-peer", () => peerSetup(brief), "text-button leave-review"));
  }
  mount(page);
}

function record(id, choice, round) {
  const updated = submitDecision(review, id, choice, round, performance.now());
  if (updated === review) return;
  review = updated;
  track("decision_submitted", { brief: review.briefId, proposal: id, mode: review.mode });
  if (review.phase === "handoff") return handoff();
  if (review.phase === "complete") {
    track("brief_completed", { brief: review.briefId, mode: review.mode, durationMs: Math.round(review.duration) });
    if (review.mode === "peer") track("peer_comparison_completed", { brief: review.briefId, mode: review.mode });
    return result();
  }
  renderDecision();
}

function handoff() {
  const page = element("section", undefined, "inner handoff");
  page.append(element("p", "Blind review · Handoff", "kicker"),
    heading("Pass the device."),
    element("p", "Reviewer 1 is done. Their choices stay hidden here until reviewer 2 finishes the same brief.", "intro"),
    group("entry-actions", button("Start reviewer 2", "peer-next", () => {
      review = beginSecondReview(review, performance.now());
      renderDecision();
    }, "primary"), button("Continue solo", "continue-solo", () => begin(briefById(review.briefId)), "text-button")));
  mount(page);
}

function badge(choice, prefix = "") {
  return element("span", prefix + (choice === "yes" ? "YES" : "NO"), `decision-badge ${choice}`);
}

function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return seconds < 60 ? `${seconds} sec` : `${Math.floor(seconds / 60)} min ${seconds % 60} sec`;
}

function result() {
  const summary = reviewSummary(review);
  if (!summary) return;
  const { brief, rows } = summary;
  const peer = review.mode === "peer";
  const page = element("section", undefined, "result-page");
  const title = group("result-title",
    element("p", `Review complete · ${brief.id}`, "kicker"),
    heading(peer ? `You agreed on ${summary.agreements} of ${rows.length} directions.` : ["The work was ready.", "You made the decisions."]),
    element("p", peer
      ? "Different perspectives can lead to different creative choices. Neither response is necessarily wrong."
      : "The brief was already prepared. Your choices stayed yours.", "intro")
  );
  const decisions = element("section", undefined, "results-card");
  decisions.setAttribute("aria-label", "Decision summary");
  const totals = peer ? "Reviewer 1 / Reviewer 2" :
    `${summary.approved} approved  ·  ${summary.declined} declined  ·  ${formatTime(summary.duration)} elapsed`;
  decisions.append(group("results-meta", element("strong", brief.brand), element("span", totals, "mono")));
  for (const { decision, first, second } of rows) {
    const votes = group("votes", badge(first, peer ? "1 · " : ""));
    if (peer) votes.append(badge(second, "2 · "));
    decisions.append(group("result-row",
      group("result-name", element("span", decision.category, "mono"), element("strong", decision.title)),
      votes));
  }
  const next = group("result-actions",
    button("Explore another brief", "library", () => library()),
    button("Compare with another person", "peer", () => peerSetup(brief), "text-button")
  );

  if (!peer) {
    const reference = element("details", undefined, "reference");
    reference.append(element("summary", "Prepared editorial perspective"),
      element("p", "A curated reference for discussion. Your calls stand.", "muted"));
    for (const { decision } of rows) {
      reference.append(group("reference-row", badge(decision.reference.choice),
        group("", element("strong", decision.category), element("p", decision.reference.reason))));
    }
    let counted = false;
    reference.addEventListener("toggle", () => {
      if (!reference.open || counted) return;
      counted = true;
      track("reference_comparison_viewed", { brief: brief.id, mode: "solo" });
    });
    decisions.append(reference);
  }

  const product = jammieInvitation(brief.id, review.mode);
  page.append(title, group("result-grid", group("review-outcome", decisions, next), product));
  mount(page);
  observeCta(product.querySelector("a"), brief.id, review.mode);
}

function jammieInvitation(id, mode) {
  const { url, fallback } = getJammieDestination();
  const card = element("aside", undefined, "jammie-card");
  const link = element("a", "Meet your marketing teammate", "button primary");
  link.href = url;
  link.dataset.action = "jammie";
  link.addEventListener("click", () => track("jammie_cta_clicked", { brief: id, mode }));
  card.append(element("p", "Meet Jammie", "kicker"),
    element("h2", "What if every morning started like this?"),
    element("p", "No research. No blank documents. No marketing prompts. Jammie prepares recommendations for ads, creatives and your store. You make the final call."),
    element("p", "Nothing ships without your approval.", "control-note"), link);
  if (fallback) card.append(element("p", "Opens the Jammie.ai homepage.", "mono fallback-note"));
  return card;
}

function observeCta(link, brief, mode) {
  const viewed = () => track("jammie_cta_viewed", { brief, mode });
  if (!("IntersectionObserver" in window)) return;
  visibleCta = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    viewed();
    visibleCta?.disconnect();
  });
  visibleCta.observe(link);
}

const morning = createMorningRoom({
  element, group, button, heading, mount, compare: sampleLanding,
  track, destination: getJammieDestination,
});

function landing(focus = false) {
  review = null;
  morning.landing(focus);
}

document.querySelector(".wordmark").addEventListener("click", event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  landing(true);
});

const nav = document.querySelector("#main-nav");
const toggle = document.querySelector(".menu-toggle");
toggle.hidden = false;
function closeMenu() {
  toggle.setAttribute("aria-expanded", "false");
}
toggle.addEventListener("click", () => {
  toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
});
document.querySelector(".top").addEventListener("keydown", event => {
  if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
    closeMenu();
    toggle.focus();
  }
});
const jammieNav = nav.querySelector(".nav-jammie");
jammieNav.href = getJammieDestination().url;
jammieNav.addEventListener("click", () => track("jammie_cta_clicked"));
nav.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  closeMenu();
  const id = link.hash.slice(1);
  if (!document.getElementById(id)) landing();
  const target = document.getElementById(id);
  if (target) {
    event.preventDefault();
    const focus = target.querySelector("input, h2");
    focus?.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: "instant" });
  }
});
landing();
const initialSection = ["experience", "how-it-works", "example"].find(id => location.hash === "#" + id);
if (initialSection) document.getElementById(initialSection)?.scrollIntoView();
