import { approvedProposals, morningMarkdown, moveMorning, startMorning, voteMorning, workFields, proposalMarkdown } from "./morning-review.mjs";

import { buildEditorialLanding, enhanceEditorial } from "./editorial-landing.mjs";
import { createCreativeStudio, createSampleStudio, studioCategory } from "./creative-studio.mjs";
import { morningStages, readMorningResponse } from "./morning-progress.mjs";

export function createMorningRoom({ element, group, button, heading, mount, sample, track, destination }) {
  let website = "";
  let run;
  let pending;
  let completed = false;

  const record = (event, proposal) => track(event, { mode: "personalized", proposal });

  function landing(focus = false, error = "") {
    pending?.abort();
    pending = null;
    run = null;
    const form = element("form", undefined, "morning-form");
    const input = element("input");
    Object.assign(input, { id: "business-website", type: "text", inputMode: "url", autocomplete: "url",
      placeholder: "https://yourbrand.com", required: true, maxLength: 1200, value: website, spellcheck: false });
    input.setAttribute("aria-describedby", "website-boundary");
    const label = element("label", "Your business website / 01");
    label.htmlFor = input.id;
    const submit = element("button", undefined, "button primary");
    const arrow = element("span", "↗", "entry-arrow");
    arrow.setAttribute("aria-hidden", "true");
    submit.append(element("span", error ? "Retry my morning brief" : "Prepare my marketing", "entry-cta-label"), arrow);
    submit.type = "submit";
    submit.dataset.action = "prepare-morning";
    const reassurance = element("p", "Public website only. No signup. Nothing gets published.", "mono entry-note");
    reassurance.id = "website-boundary";
    form.append(label, input, submit, reassurance);
    if (error) {
      const status = element("p", error, "morning-error");
      status.setAttribute("role", "alert");
      form.append(status);
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      website = input.value.trim();
      if (website) void prepare();
    });
    const view = buildEditorialLanding({ element, group, heading, button, form, comparison: () => createSampleStudio(element, group), sample });
    mount(view, focus);
    enhanceEditorial(view);
    if (error) input.focus({ preventScroll: true });
  }

  async function prepare() {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(), 27_000);
    const page = element("section", undefined, "inner morning-loading");
    const status = element("p", "Requesting your brief", "mono processing-status");
    status.setAttribute("role", "status");
    const steps = element("ol", undefined, "processing-stages");
    const rows = morningStages.map(([, label], index) => {
      const row = element("li");
      row.append(element("span", `0${index + 1}`, "mono"), element("span", label));
      steps.append(row);
      return row;
    });
    let activeStage = -1;
    function updateStage(name) {
      const index = morningStages.findIndex(([stage]) => name === stage);
      if (index <= activeStage) return;
      activeStage = index;
      status.textContent = morningStages[index][1];
      rows.forEach((row, position) => {
        row.dataset.state = position < index ? "complete" : position === index ? "active" : "pending";
        if (position === index) row.setAttribute("aria-current", "step");
        else row.removeAttribute("aria-current");
      });
    }
    page.append(element("p", "Your First Morning / In progress", "kicker"), heading("Preparing tomorrow."), status, steps,
      group("entry-actions", button("Cancel", "cancel-morning", () => landing(true)),
        button("Explore an example brief", "sample", () => { pending = null; controller.abort(); sample(); }, "text-button")));
    mount(page);
    record("website_analysis_started");
    try {
      const response = await fetch("/api/morning", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify({ url: website }), signal: controller.signal,
      });
      const body = await readMorningResponse(response, updateStage);
      if (pending !== controller) return;
      if (!Array.isArray(body.proposals) || body.proposals.map(item => item.id).join(",") !== "advertising,website,campaign") {
        throw new Error("");
      }
      run = startMorning(body);
      completed = false;
      record("website_analysis_completed");
      record("brief_started");
      proposal();
    } catch (error) {
      if (pending !== controller) return;
      record("website_analysis_failed");
      landing(true, controller.signal.aborted ? "Preparing your brief timed out. Retry or explore an example."
        : error.message && error.name !== "SyntaxError" && error.name !== "TypeError"
          ? error.message : "The personalized service is unavailable. Retry or explore an example.");
    } finally {
      clearTimeout(timer);
      if (pending === controller) pending = null;
    }
  }

  function work(item) {
    const rows = element("dl", undefined, "morning-work");
    for (const [label, value] of workFields(item)) {
      const detail = element("dd");
      if (Array.isArray(value)) {
        const list = element("ol");
        for (const entry of value) {
          const line = element("li");
          if (typeof entry === "string") line.textContent = entry;
          else line.append(element("strong", entry.format), element("p", entry.hook),
            element("p", entry.draft), element("p", "CTA: " + entry.cta));
          list.append(line);
        }
        detail.append(list);
      } else detail.textContent = value;
      rows.append(group("morning-field", element("dt", label), detail));
    }
    return rows;
  }

  function sources(item) {
    const details = element("details", undefined, "reference morning-evidence");
    details.append(element("summary", "Supporting website evidence"));
    for (const evidence of item.evidence) {
      const citation = element("a", "Public source", "source-link");
      citation.href = evidence.sourceUrl;
      citation.target = "_blank";
      citation.rel = "noopener noreferrer";
      details.append(group("morning-source", element("span", evidence.label, "mono"),
        element("blockquote", evidence.text), citation));
    }
    return details;
  }

  function proposal() {
    const item = run.brief.proposals[run.position];
    const index = run.position;
    const page = element("section", undefined, "review morning-review");
    const badge = element("span", `Proposal ${index + 1} of 3 · ${run.votes.filter(Boolean).length} reviewed`, "mono");
    const choices = group("decision-actions");
    for (const [vote, label, style] of [["yes", "Approve direction", "primary"], ["no", "Decline direction", "secondary"]]) {
      const control = button(label, `morning-${vote}`, event => {
        if (event.detail > 1 || run.position !== index) return;
        run = voteMorning(run, item.id, vote);
        record(vote === "yes" ? "recommendation_approved" : "recommendation_declined", item.id);
        if (run.votes.includes(null)) proposal();
        else {
          if (!completed) record("brief_completed");
          completed = true;
          result();
        }
      }, style);
      control.replaceChildren(element("strong", vote.toUpperCase()), element("span", label));
      if (run.votes[index]) control.setAttribute("aria-pressed", String(run.votes[index] === vote));
      choices.append(control);
    }
    const navigation = group("entry-actions");
    if (index > 0) navigation.append(button("Previous proposal", "morning-previous", () => { run = moveMorning(run, index - 1); proposal(); }, "text-button"));
    if (!run.votes.includes(null)) navigation.append(button("Back to my brief", "morning-back", result, "text-button"));
    const deliverable = element("details", undefined, "prepared-work");
    deliverable.append(element("summary", "Read the complete prepared draft"), work(item));
    const details = group("morning-context",
      element("p", studioCategory[item.id], "kicker"), heading(item.title, "proposal-title"),
      element("h2", "Proposed action"), element("p", item.action),
      element("h2", "Why this direction"), element("p", item.reasoning),
      deliverable, sources(item), element("p", item.limitations, "muted morning-limit"),
      group("morning-approve", choices,
        element("p", "Approval adds this recommendation to your brief. Nothing is published.", "mono review-disclaimer"), navigation));
    if (run.votes[index]) {
      details.prepend(element("span", run.votes[index] === "yes" ? "Approved" : "Declined", "decision-badge " + run.votes[index]));
    }
    const card = group("morning-proposal", createCreativeStudio(element, group, item, run.brief.brand), details);
    page.append(group("review-top", group("brief-brand", element("span", run.brief.brand),
      element("span", "Personalized prototype · Public website only")), badge), card);
    mount(page);
  }

  function result() {
    const approved = approvedProposals(run);
    const page = element("section", undefined, "result-page morning-result");
    const summary = group("result-title",
      element("p", "Your First Morning · Review complete", "kicker"), heading("The work is ready."),
      element("p", approved.length
        ? `${approved.length} approved · ${3 - approved.length} declined. Your drafts are ready to take away.`
        : "You declined all three proposals. Your brief is empty.", "intro"));
    const cards = element("div", undefined, "morning-result-grid");
    const status = element("p", "", "mono entry-note");
    status.setAttribute("role", "status");
    const actions = group("entry-actions");
    async function copyText(content, label, container) {
      try {
        await navigator.clipboard.writeText(content);
        status.textContent = label + " copied.";
        record("brief_copied");
      } catch {
        let manual = container.querySelector(".morning-manual");
        if (!manual) {
          manual = element("textarea", undefined, "morning-manual");
          Object.assign(manual, { readOnly: true });
          manual.setAttribute("aria-label", label + " to copy");
          container.append(manual);
        }
        manual.value = content;
        status.textContent = "Clipboard unavailable. Select and copy the text below.";
        manual.focus();
        manual.select();
      }
    }
    for (const item of approved) {
      const card = element("article", undefined, "results-card morning-approved");
      const evidence = sources(item);
      evidence.open = true;
      const tools = group("portfolio-tools");
      tools.append(button("Copy deliverable", `copy-${item.id}`, () => copyText(proposalMarkdown(item), item.category, tools)));
      card.append(group("portfolio-intro", element("p", studioCategory[item.id], "kicker"),
        element("h2", item.title), createCreativeStudio(element, group, item, run.brief.brand, { interactive: false })),
      group("portfolio-detail", element("p", item.action), work(item), evidence,
        element("p", item.limitations, "muted morning-limit"), tools));
      cards.append(card);
    }
    if (approved.length) {
      const content = morningMarkdown(run);
      actions.append(button("Copy approved brief", "copy-morning", () => copyText(content, "Approved brief", actions), "primary"),
      button("Download Markdown", "download-morning", () => {
        const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
        const download = element("a");
        Object.assign(download, { href: url, download: "jammie-first-morning.md" });
        page.append(download);
        download.click();
        download.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        record("brief_downloaded");
        status.textContent = "Markdown download requested.";
      }), button("Print brief", "print-morning", () => window.print()));
    }
    const revise = group("morning-revise", element("h2", "Revisit your calls"));
    const links = group("entry-actions");
    run.brief.proposals.forEach((item, index) => links.append(
      button(`${run.votes[index] === "yes" ? "Approved" : "Declined"} · ${item.category}`, `revise-${item.id}`, () => {
        run = moveMorning(run, index);
        proposal();
      })
    ));
    revise.append(links, button("Start a new session", "new-morning", () => { website = ""; landing(true); }, "text-button"));

    const { url, fallback } = destination();
    const link = element("a", "Meet Jammie ↗", "button primary");
    link.href = url;
    link.addEventListener("click", () => record("jammie_cta_clicked"));
    const jammie = group("jammie-card morning-jammie",
      element("p", "Meet Jammie", "kicker"), element("h2", "That was one morning.\nImagine every day."),
      element("p", "No prompts. No blank documents. No marketing preparation. Just your decisions."),
      element("p", "This free, one-time prototype uses limited public website information. Jammie prepares work on an ongoing basis, ready for your approval."),
      link);
    if (fallback) jammie.append(element("p", "Opens the Jammie.ai homepage.", "mono fallback-note"));
    page.append(summary, actions, status, cards, revise, jammie);
    mount(page);
    enhanceEditorial(page);
  }

  return { landing };
}
