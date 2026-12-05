import { approvedProposals, morningMarkdown, moveMorning, startMorning, voteMorning, workFields } from "./morning-review.mjs";

export function createMorningRoom({ element, group, button, heading, mount, sample, preview, track, destination }) {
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
      placeholder: "example.com", required: true, maxLength: 1200, value: website, spellcheck: false });
    input.setAttribute("aria-describedby", "website-boundary");
    const label = element("label", "Public business website");
    label.htmlFor = input.id;
    const submit = element("button", error ? "Retry my morning brief" : "Prepare my morning brief", "button primary");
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
    const view = element("section", undefined, "landing morning-landing");
    const intro = group("landing-copy",
      element("p", "Your First Morning", "kicker"),
      heading(["You’ve got a business to build.", "Let us prepare the marketing."]),
      element("p", "Enter your website and get three prepared marketing moves for your brand. Just say yes or no.", "intro"),
      form,
      button("Explore an example brief", "sample", sample, "text-button"));
    const example = preview();
    const labelExample = element("p", "Sample proposal · Fictional brand", "kicker sample-preview-label");
    example.prepend(labelExample);
    view.append(group("landing-grid", intro, example));
    mount(view, focus);
    if (error) input.focus({ preventScroll: true });
  }

  async function prepare() {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(), 27_000);
    const page = element("section", undefined, "inner morning-loading");
    const status = element("p", "Reading your public website and preparing three proposals.", "intro");
    status.setAttribute("role", "status");
    page.append(element("p", "Your First Morning", "kicker"), heading("Preparing your morning brief."), status,
      button("Cancel", "cancel-morning", () => landing(true)),
      button("Explore an example brief", "sample", () => { pending = null; controller.abort(); sample(); }, "text-button"));
    mount(page);
    record("website_analysis_started");
    try {
      const response = await fetch("/api/morning", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: website }), signal: controller.signal,
      });
      const body = await response.json();
      if (pending !== controller) return;
      if (!response.ok) throw new Error(typeof body.message === "string" ? body.message : "");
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
    for (const [vote, label, style] of [["yes", "YES — Approve", "primary"], ["no", "NO — Decline", "secondary"]]) {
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
      if (run.votes[index]) control.setAttribute("aria-pressed", String(run.votes[index] === vote));
      choices.append(control);
    }
    const navigation = group("entry-actions");
    if (index > 0) navigation.append(button("Previous proposal", "morning-previous", () => { run = moveMorning(run, index - 1); proposal(); }, "text-button"));
    if (!run.votes.includes(null)) navigation.append(button("Back to my brief", "morning-back", result, "text-button"));
    const card = group("morning-proposal",
      group("morning-context",
        element("p", item.category, "kicker"), heading(item.title, "proposal-title"),
        element("h2", "Proposed action"), element("p", item.action),
        element("h2", "Why this direction"), element("p", item.reasoning),
        sources(item), element("p", item.limitations, "muted morning-limit")),
      group("morning-deliverable", element("h2", "Prepared draft"), work(item)));
    page.append(group("review-top", group("brief-brand", element("span", run.brief.brand),
      element("span", "Personalized prototype · Public website only")), badge), card,
      group("morning-approve", choices, element("p", "Approval adds this recommendation to your brief. Nothing is published.", "mono review-disclaimer"), navigation));
    mount(page);
  }

  function result() {
    const approved = approvedProposals(run);
    const page = element("section", undefined, "result-page morning-result");
    const summary = group("result-title",
      element("p", "Your First Morning · Review complete", "kicker"), heading("Your morning brief."),
      element("p", approved.length
        ? `${approved.length} approved · ${3 - approved.length} declined. Your drafts are ready to take away.`
        : "You declined all three proposals. Your brief is empty.", "intro"));
    const cards = element("div", undefined, "morning-result-grid");
    for (const item of approved) {
      const card = element("article", undefined, "results-card morning-approved");
      card.append(element("p", item.category, "kicker"), element("h2", item.title),
        element("p", item.action), work(item), sources(item), element("p", item.limitations, "muted morning-limit"));
      cards.append(card);
    }
    const status = element("p", "", "mono entry-note");
    status.setAttribute("role", "status");
    const actions = group("entry-actions");
    if (approved.length) {
      const content = morningMarkdown(run);
      actions.append(button("Copy approved brief", "copy-morning", async () => {
        try {
          await navigator.clipboard.writeText(content);
          status.textContent = "Approved brief copied.";
          record("brief_copied");
        } catch {
          if (page.querySelector("textarea")) return;
          const manual = element("textarea");
          Object.assign(manual, { value: content, readOnly: true, className: "morning-manual" });
          manual.setAttribute("aria-label", "Approved brief to copy");
          actions.after(manual);
          status.textContent = "Clipboard unavailable. Select and copy the brief below.";
          manual.focus();
          manual.select();
        }
      }, "primary"), button("Download Markdown", "download-morning", () => {
        const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
        const download = element("a");
        Object.assign(download, { href: url, download: "jammie-first-morning.md" });
        page.append(download);
        download.click();
        download.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        record("brief_downloaded");
        status.textContent = "Markdown download requested.";
      }));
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
    const link = element("a", "Meet your marketing teammate", "button primary");
    link.href = url;
    link.addEventListener("click", () => record("jammie_cta_clicked"));
    const jammie = group("jammie-card morning-jammie",
      element("p", "Meet Jammie", "kicker"), element("h2", "That was one morning. Imagine this every day."),
      element("p", "You didn’t have to start from scratch. The marketing preparation was already done. Jammie brings this approach to your business every morning."),
      element("p", "This free, one-time prototype uses limited public website information. Jammie prepares work on an ongoing basis, ready for your approval."),
      link);
    if (fallback) jammie.append(element("p", "Opens the Jammie.ai homepage.", "mono fallback-note"));
    page.append(summary, actions, status, cards, revise, jammie);
    mount(page);
  }

  return { landing };
}
