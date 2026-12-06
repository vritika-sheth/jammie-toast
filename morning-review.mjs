const fieldLabels = {
  angle: "Angle", hook: "Opening hook", copy: "Draft ad copy", visual: "Visual direction",
  storyboard: "Storyboard", cta: "Call to action", headline: "Proposed headline",
  supportingCopy: "Supporting copy", placement: "Suggested placement",
  concept: "Campaign concept", message: "Core message", variations: "Creative variations",
};

const fieldOrder = {
  advertising: ["angle", "hook", "headline", "copy", "visual", "storyboard", "cta"],
  website: ["headline", "supportingCopy", "placement", "cta"],
  campaign: ["concept", "message", "variations"],
};

export function workFields(proposal) {
  const work = fieldOrder[proposal.id].map(key => [fieldLabels[key], proposal.deliverable[key]]);
  const { copy, cta, variations } = proposal.deliverable;
  if (proposal.id === "advertising") work.push(["Social caption", `${copy}\n\n${cta}`]);
  if (proposal.id === "campaign") work.push(["Social captions", variations.map(({ format, hook, draft, cta }) =>
    `${format} — ${hook}\n${draft}\n${cta}`)]);
  return work;
}

export function copyDrafts({ id, deliverable: draft }) {
  if (id === "website") return [{ label: "Website copy", text: [draft.headline, draft.supportingCopy, draft.cta].join("\n\n") }];
  if (id === "advertising") return [{ label: "Ad copy", text: [draft.hook, draft.copy, draft.cta].join("\n\n") }];
  return draft.variations.map(({ format, hook, draft, cta }) => ({ label: format, text: [hook, draft, cta].join("\n\n") }));
}

export function startMorning(brief) {
  return { brief, votes: brief.proposals.map(() => null), position: 0 };
}

export function moveMorning(review, position) {
  return Number.isInteger(position) && position >= 0 && position < review.votes.length
    ? { ...review, position } : review;
}

export function voteMorning(review, id, choice) {
  if (review.brief.proposals[review.position].id !== id || !["yes", "no"].includes(choice)) return review;
  const votes = review.votes.map((vote, index) => index === review.position ? choice : vote);
  const next = votes.indexOf(null);
  return { ...review, votes, position: next === -1 ? review.position : next };
}

export function approvedProposals(review) {
  return review.brief.proposals.filter((_, index) => review.votes[index] === "yes");
}

export function tomorrowMove(review) {
  const approved = approvedProposals(review);
  const proposal = ["website", "advertising", "campaign"].map(id => approved.find(item => item.id === id)).find(Boolean);
  if (!proposal) return null;
  const work = proposal.deliverable;
  if (proposal.id === "website") {
    return { proposal, note: work.placement,
      draft: [work.headline, work.supportingCopy, work.cta].join("\n\n") };
  }
  if (proposal.id === "advertising") {
    return { proposal, note: work.visual,
      draft: [work.headline, work.hook, work.copy, work.cta].join("\n\n") };
  }
  const first = work.variations[0];
  return { proposal, note: first.format,
    draft: [first.hook, first.draft, first.cta].join("\n\n") };
}

const markdownText = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/[\\`*_[\]#!|]/g, "\\$&");

export function morningMarkdown(review) {
  const approved = approvedProposals(review);
  if (review.votes.includes(null) || !approved.length) return "";
  const lines = [
    "# Your First Morning", "", markdownText(review.brief.brand),
    "", review.brief.sourceMode === "example" ? "Source: Fictional Offlayer example brief." : review.brief.sourceUrl ? "Website: " + review.brief.sourceUrl : "Source: Public copy supplied by the founder (not independently verified).",
    "", "Approved marketing drafts.",
    review.brief.generationMode === "example" ? "Generation: Prepared sample drafts." : review.brief.generationMode === "rule_based" ? "Generation: Rule-based drafts." : "Generation: AI-generated drafts.", "",
  ];
  if (review.brief.hero) {
    lines.push("## Observed website hero", "", ...(review.brief.hero.headline ? [markdownText(review.brief.hero.headline)] : []),
      "", ...(review.brief.hero.copy ? [markdownText(review.brief.hero.copy), ""] : []),
      ...(review.brief.hero.cta ? ["Observed CTA — " + markdownText(review.brief.hero.cta), ""] : []),
      review.brief.hero.sourceUrl ?? "", "");
  }
  const move = tomorrowMove(review);
  if (move) lines.push("## Tomorrow’s First Move", "", markdownText(move.proposal.title), "", markdownText(move.note), "", markdownText(move.proposal.metric), "", markdownText(move.draft), "");
  for (const proposal of approved) lines.push(proposalMarkdown(proposal), "");
  return lines.join("\n");
}

export function proposalMarkdown(proposal) {
  const lines = [];
  lines.push(`## ${markdownText(proposal.category)}: ${markdownText(proposal.title)}`, "",
    markdownText(proposal.action), "", "**Reasoning:** " + markdownText(proposal.reasoning), "");
  if (proposal.metric) lines.push("**Measure:** " + markdownText(proposal.metric), "");
  if (proposal.currentWording?.length) {
    lines.push("**Current website wording:**", "", ...proposal.currentWording.map(item => `- ${markdownText(item.text)} (${item.sourceUrl || "founder-supplied public copy"})`), "");
  }
  for (const [label, value] of workFields(proposal)) {
    lines.push(`### ${label}`, "");
    if (!Array.isArray(value)) lines.push(markdownText(value));
    else value.forEach((item, index) => lines.push(typeof item === "string"
      ? `${index + 1}. ${markdownText(item)}`
      : `${index + 1}. ${markdownText(item.format)} — ${markdownText(item.hook)}\n   ${markdownText(item.draft)}\n   CTA: ${markdownText(item.cta)}`));
    lines.push("");
  }
  lines.push("**Observed evidence:**", "", ...proposal.evidence.map(item =>
    `- ${markdownText(item.text)} (${item.sourceUrl || (item.label.startsWith("Fictional") ? "fictional example brief" : "source brief")})${item.use ? "\n  " + markdownText(item.use) : ""}`),
    "", "**Limitations:** " + markdownText(proposal.limitations), "");
  return lines.join("\n");
}
