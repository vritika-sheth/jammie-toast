import { adLayouts, adMockupPng, downloadFile } from "./morning-assets.mjs";
import { approvedProposals, morningMarkdown, moveMorning, startMorning, voteMorning, workFields, proposalMarkdown, tomorrowMove } from "./morning-review.mjs";

import { buildEditorialLanding, enhanceEditorial } from "./editorial-landing.mjs";
import { createCreativeStudio, createSampleStudio, studioCategory } from "./creative-studio.mjs";
import { morningStages, morningRequest, hasMorningProposals } from "./morning-progress.mjs";

export function createMorningRoom({ element, group, button, heading, mount, sample, track, destination }) {
  let website = "";
  let pasted = "";
  let businessName = "";
  let benefit = "";
  let providerState = "unknown";
  const websiteErrors = new Set(["website_access", "website_timeout", "website_unavailable", "website_response", "restricted_host", "insufficient_content"]);
  const siteProblem = code => websiteErrors.has(code) || code?.startsWith("robots_");
  const checkProvider = fetch("/api/morning", { signal: AbortSignal.timeout(3500) })
    .then(async response => response.ok ? (await response.json()).status : null)
    .catch(() => null);
  let run;
  let pending;
  let completed = false;
  let feedback = null;

  const record = (event, details = {}) => track(event, { mode: "personalized", ...details });

  function landing(focus = false, problem = null, useCopy = false) {
    pending?.abort();
    pending = null;
    run = null;
    const form = element("form", undefined, "morning-form");
    const input = element(useCopy ? "textarea" : "input");
    Object.assign(input, useCopy ? { id: "business-website", required: true, minLength: 50, maxLength: 2500,
      rows: 5, value: pasted, placeholder: "Describe what your business offers…" } : { id: "business-website", type: "text", inputMode: "url", autocomplete: "url",
      placeholder: "https://yourbrand.com", required: true, maxLength: 1200, value: website, spellcheck: false });
    input.setAttribute("aria-describedby", "website-boundary");
    const label = element("label", useCopy ? "Public product or service description / 01" : "Your business website / 01");
    label.htmlFor = input.id;
    const submit = element("button", undefined, "button primary");
    const arrow = element("span", "↗", "entry-arrow");
    arrow.setAttribute("aria-hidden", "true");
    submit.append(element("span", "Prepare my marketing", "entry-cta-label"), arrow);
    submit.type = "submit";
    submit.dataset.action = "prepare-morning";
    const reassurance = element("p", useCopy
      ? "Use public information you have permission to share. The brief will rely on what you supply. Public copy may be sent to the AI provider."
      : "Public website only. No signup. Nothing gets published.", "mono entry-note");
    reassurance.id = "website-boundary";
    const name = element("input");
    const mainBenefit = element("input");
    if (useCopy) {
      for (const [field, id, text, value, maxLength] of [
        [name, "business-name", "Business name (optional)", businessName, 100],
        [mainBenefit, "main-benefit", "Main benefit (optional)", benefit, 240],
      ]) {
        const fieldLabel = element("label", text);
        fieldLabel.htmlFor = id;
        Object.assign(field, { id, value, maxLength });
        form.append(fieldLabel, field);
      }
    }
    form.append(label, input, submit, reassurance);
    const status = element("p", undefined, "morning-error");
    status.hidden = true;
    status.setAttribute("role", problem ? "alert" : "status");
    form.append(status);
    function showProblem(message) {
      status.textContent = message;
      status.hidden = !message;
      input.setAttribute("aria-describedby", message ? "website-boundary morning-status" : "website-boundary");
    }
    status.id = "morning-status";
    const blockedSite = !useCopy && siteProblem(problem?.code);
    const offlineNote = "AI generation is unavailable right now. Jammie can still prepare rule-based drafts from your public information.";
    if (blockedSite) showProblem("We couldn't retrieve enough public information from this website. You can still prepare a marketing brief using a public product page or a short description of your business. " + problem.message);
    else if (problem) showProblem(problem.message);
    else if (providerState === "unavailable") showProblem(offlineNote);
    void checkProvider.then(state => {
      if (state === "unavailable" && !problem) {
        providerState = state;
        showProblem(offlineNote);
      }
    });
    if (blockedSite) {
      form.append(button("Try a public product-page URL", "use-product-page", () => {
        input.placeholder = "https://yourbrand.com/products/your-product";
        label.textContent = "Public product-page URL / 01";
        input.focus();
        input.select();
      }, "text-button"));
    }
    form.append(button(useCopy ? "Use a public website URL" : "Paste public product information", "switch-source", () => {
      if (useCopy) {
        pasted = input.value;
        businessName = name.value;
        benefit = mainBenefit.value;
      } else website = input.value;
      landing(false, null, !useCopy);
    }, "text-button"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (useCopy) {
        pasted = input.value.trim();
        businessName = name.value.trim();
        benefit = mainBenefit.value.trim();
        if (pasted.length >= 50) void prepare({ mode: "pasted", copy: pasted, name: businessName, benefit });
      } else {
        website = input.value.trim();
        if (website) void prepare({ url: website });
      }
    });
    const view = buildEditorialLanding({ element, group, heading, button, form, comparison: () => createSampleStudio(element, group), sample });
    mount(view, focus);
    enhanceEditorial(view);
    if (blockedSite) {
      status.tabIndex = -1;
      status.focus();
    } else if (problem || useCopy) input.focus();
  }

  async function prepare(payload) {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    const started = performance.now();
    const page = element("section", undefined, "inner morning-loading");
    const status = element("p", "Requesting your brief", "mono processing-status");
    status.setAttribute("role", "status");
    const steps = element("ol", undefined, "processing-stages");
    const stages = payload.mode === "pasted" ? morningStages.slice(1) : morningStages;
    const rows = stages.map(([, label], index) => {
      const row = element("li");
      row.append(element("span", `0${index + 1}`, "mono"), element("span", label));
      steps.append(row);
      return row;
    });
    const scan = group("analysis-scan", element("span"), element("span"));
    scan.setAttribute("aria-hidden", "true");
    let activeStage = -1;
    function updateStage(name) {
      if (name === "fallback") {
        status.textContent = "Preparing rule-based drafts from your evidence.";
        return;
      }
      const index = stages.findIndex(([stage]) => name === stage);
      if (index <= activeStage) return;
      activeStage = index;
      scan.style.setProperty("--stage-angle", (morningStages.findIndex(([stage]) => name === stage) * 80 + 36) + "deg");
      status.textContent = stages[index][1];
      rows.forEach((row, position) => {
        row.dataset.state = position < index ? "complete" : position === index ? "active" : "pending";
        if (position === index) row.setAttribute("aria-current", "step");
        else row.removeAttribute("aria-current");
      });
    }
    const ready = button("Use the prepared brief now", "use-ready-brief", () => {
      if (!draft || pending !== controller) return;
      acceptBrief({ ...draft, fallbackReason: "founder_choice" });
      controller.abort();
    }, "primary");
    const waitingActions = group("entry-actions", button("Cancel", "cancel-morning", () => landing(true, null, payload.mode === "pasted")),
      button("Explore an example brief", "sample", () => { pending = null; controller.abort(); sample(); }, "text-button"));
    let draft;
    function acceptBrief(brief) {
      if (!hasMorningProposals(brief)) throw new Error("");
      run = startMorning(brief);
      completed = false;
      feedback = null;
      record("website_analysis_completed", { durationMs: Math.round(performance.now() - started), generation: brief.generationMode });
      record("brief_started");
      discovery();
      pending = null;
    }
    page.append(element("p", "Your First Morning / In progress", "kicker"), heading("Preparing tomorrow."), group("analysis-panel", scan, group("analysis-notes", status, steps)),
      waitingActions);
    mount(page);
    record("website_analysis_started");
    try {
      const brief = await morningRequest(payload, {
        signal: controller.signal,
        onStage: updateStage,
        onDraft: candidate => {
          draft = candidate;
          waitingActions.prepend(ready);
          status.textContent = "A brief is ready. AI is refining the drafts.";
        },
      });
      if (pending === controller) acceptBrief(brief);
    } catch (error) {
      if (pending !== controller) return;
      record("website_analysis_failed");
      landing(true, {
        code: error.code,
        message: controller.signal.aborted ? "Preparing your brief timed out. Retry or explore an example."
          : error.message && error.name !== "SyntaxError" && error.name !== "TypeError"
            ? error.message : "The service connection failed. Try again or explore an example.",
      }, payload.mode === "pasted");

    } finally {
      if (pending === controller) pending = null;
    }
  }

  function generationLabel(brief) {
    return brief.generationMode === "rule_based" ? "Rule-based drafts" : "AI-generated drafts";
  }

  function discovery() {
    const { brief } = run;
    const fromCopy = brief.sourceMode === "pasted";
    const generation = generationLabel(brief);
    const evidence = brief.discovery ?? [];
    const page = element("section", undefined, "inner discovery");
    const cover = group("discovery-cover", element("p", "Brand discovery / " + generation, "kicker"), heading(brief.brand),
      element("p", fromCopy
        ? "Based on founder-supplied copy. Website verification was skipped."
        : "Based on information visible on the public page."));
    const review = button("Review my marketing directions ↗", "open-studio", proposal, "primary");
    cover.append(review);
    if (brief.generationMode === "rule_based") cover.append(element("p", "These drafts use templates grounded in the supplied evidence.", "mono"));
    const board = group("discovery-board");
    const confirmed = evidence.filter(item => /^Public (?:product (?:name|category)|business category|price)$/.test(item.label));
    const positioning = evidence.find(item => /^(Public product description|Page description)$/.test(item.label));
    const messaging = evidence.find(item => /^(Visible heading|Visible copy|Founder-supplied public copy)$/.test(item.label));
    const tiles = [
      ...confirmed.map(item => [item.label.replace("Public ", ""), item]),
      ["Positioning from the public copy", positioning],
      ["Existing messaging", messaging],
    ];
    if (!confirmed.some(item => item.label.endsWith("category"))) {
      board.append(group("discovery-tile discovery-category", element("h2", "Product category"),
        element("p", fromCopy ? "No structured category supplied." : "No explicit category in the retrieved copy.")));
    }
    for (const [label, item] of tiles) {
      if (!item) continue;
      board.append(group("discovery-tile", element("h2", label), element("blockquote", item.text),
        sourceLink(item)));
    }
    const opportunities = group("discovery-tile discovery-opportunities", element("h2", "Directions to explore"),
      element("p", "Draft opportunities based on the evidence below."));
    for (const item of brief.proposals) {
      const observed = item.evidence[0];
      opportunities.append(group("discovery-direction", element("h3", item.title),
        element("p", item.reasoning), element("blockquote", observed.text), sourceLink(observed),
        element("p", item.limitations, "discovery-limits")));
    }
    const supporting = element("details", undefined, "reference discovery-sources");
    supporting.append(element("summary", "Read collected evidence"));
    for (const item of evidence) supporting.append(group("morning-source", element("span", item.label, "mono"),
      element("blockquote", item.text), sourceLink(item)));
    page.append(cover, board, opportunities, supporting,
      element("p", fromCopy ? "Public copy supplied by the founder. Its provenance hasn’t been independently confirmed."
        : "The brief uses limited public copy. Advertising history, customer behavior and performance are outside its scope.", "muted discovery-limits"),
      button("Review my marketing directions ↗", "open-studio-bottom", proposal));
    mount(page);
  }

  function sourceLink(item) {
    if (!item.sourceUrl) return element("span", "Founder-supplied copy", "mono muted");
    const citation = element("a", "Public source ↗", "source-link");
    citation.href = item.sourceUrl;
    citation.target = "_blank";
    citation.rel = "noopener noreferrer";
    return citation;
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
    details.append(element("summary", "Supporting evidence"));
    for (const evidence of item.evidence) {
      details.append(group("morning-source", element("span", evidence.label, "mono"),
        element("blockquote", evidence.text), sourceLink(evidence)));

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
        const changed = run.votes[index] !== vote;
        run = voteMorning(run, item.id, vote);
        if (changed) record(vote === "yes" ? "recommendation_approved" : "recommendation_declined", { proposal: item.id });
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
    if (index === 0) navigation.append(button("Back to discovery", "morning-discovery", discovery, "text-button"));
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
      element("span", generationLabel(run.brief) + (run.brief.sourceMode === "pasted" ? " · Founder-supplied information" : " · Retrieved public website"))), badge), card);
    mount(page);
  }

  function result() {
    const approved = approvedProposals(run);
    const move = tomorrowMove(run);
    const page = element("section", undefined, "result-page morning-result");
    const summary = group("result-title",
      element("p", "Ready to Use portfolio · " + generationLabel(run.brief), "kicker"), heading("The work is ready."),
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
    function saveText(text, filename, proposal) {
      downloadFile(new Blob([text], { type: "text/markdown;charset=utf-8" }), filename);
      record("brief_downloaded", { proposal, format: "markdown" });
      status.textContent = "Markdown download requested.";
    }
    const firstMove = element("article", undefined, "morning-first-move");
    if (move) {
      const work = element("p", move.draft, "first-move-draft");
      firstMove.append(element("p", "Tomorrow’s First Move", "kicker"), element("h2", move.action),
        element("p", move.note), work, button("Copy this draft", "copy-first-move", () => copyText(move.draft, "First move", firstMove)));
    }
    for (const item of approved) {
      const card = element("article", undefined, "results-card morning-approved");
      const evidence = sources(item);
      evidence.open = true;
      const tools = group("portfolio-tools");
      const deliverable = generationLabel(run.brief) + "\n\n" + proposalMarkdown(item);
      tools.append(button("Copy deliverable", `copy-${item.id}`, () => copyText(deliverable, item.category, tools)),
        button("Download deliverable", `download-${item.id}`, () => saveText(deliverable, `jammie-${item.id}.md`, item.id)));
      if (item.id === "advertising") {
        const format = element("select");
        format.id = "ad-download-format";
        for (const [value, { label }] of adLayouts) {
          const option = element("option", label);
          option.value = value;
          format.append(option);
        }
        const label = element("label", "PNG layout");
        label.htmlFor = format.id;
        const png = button("Download PNG mockup", "download-ad-png", async () => {
          const layout = format.value;
          png.disabled = true;
          try {
            downloadFile(await adMockupPng(item, run.brief.brand, layout), `jammie-ad-${layout}.png`);
            status.textContent = "PNG download requested.";
            record("brief_downloaded", { proposal: item.id, format: "png" });
          } catch {
            status.textContent = "The PNG could not be prepared. You can download the ad copy as Markdown.";
          } finally { png.disabled = false; }
        }, "primary");
        tools.append(group("portfolio-png", label, format, png));
      }
      card.append(group("portfolio-intro", element("p", studioCategory[item.id], "kicker"),
        element("h2", item.title), createCreativeStudio(element, group, item, run.brief.brand, { interactive: false })),
      group("portfolio-detail", element("p", item.action), work(item), evidence,
        element("p", item.limitations, "muted morning-limit"), tools));
      cards.append(card);
    }
    if (approved.length) {
      const content = morningMarkdown(run);
      actions.append(button("Copy approved brief", "copy-morning", () => copyText(content, "Approved brief", actions), "primary"),
      button("Download Markdown", "download-morning", () => saveText(content, "jammie-first-morning.md")),
      button("Print brief", "print-morning", () => window.print()));
    }
    const revise = group("morning-revise", element("h2", "Revisit your calls"));
    const links = group("entry-actions");
    run.brief.proposals.forEach((item, index) => links.append(
      button(`${run.votes[index] === "yes" ? "Approved" : "Declined"} · ${item.category}`, `revise-${item.id}`, () => {
        run = moveMorning(run, index);
        proposal();
      })
    ));
    revise.append(links, button("Start a new session", "new-morning", () => { website = ""; pasted = ""; businessName = ""; benefit = ""; landing(true); }, "text-button"));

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
    const question = element("fieldset", undefined, "morning-feedback");
    if (approved.length) {
      question.append(element("legend", "Would you actually use this marketing work?"));
      const feedbackStatus = element("p", feedback ? "Thanks for the feedback." : "Optional · Recorded in this browser session.", "mono");
      feedbackStatus.setAttribute("role", "status");
      const choices = group("entry-actions");
      for (const [value, label] of [["as_prepared", "Yes, as prepared."], ["with_changes", "Yes, with some changes."], ["not_yet", "Not yet."]]) {
        const control = button(label, `feedback-${value}`, () => {
          if (feedback) return;
          feedback = value;
          record("founder_feedback", { feedback: value });
          for (const answer of choices.children) answer.setAttribute("aria-pressed", String(answer === control));
          feedbackStatus.textContent = "Thanks for the feedback.";
        });
        control.setAttribute("aria-pressed", String(value === feedback));
        choices.append(control);
      }
      question.append(choices, feedbackStatus);
    }
    page.append(summary, actions, status);
    if (move) page.append(firstMove);
    page.append(cards, revise);
    if (approved.length) page.append(question);
    page.append(jammie);
    mount(page);
    enhanceEditorial(page);
  }

  return { landing };
}
