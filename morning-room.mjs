import { adLayouts, adMockupPng, downloadFile } from "./morning-assets.mjs";
import { approvedProposals, morningMarkdown, moveMorning, startMorning, voteMorning, workFields, proposalMarkdown, tomorrowMove } from "./morning-review.mjs";

import { buildEditorialLanding, enhanceEditorial } from "./editorial-landing.mjs";
import { createCreativeStudio, createSampleStudio, sourceImage, studioCategory } from "./creative-studio.mjs";
import { morningStages, morningRequest, hasMorningProposals } from "./morning-progress.mjs";

export function createMorningRoom({ element, group, button, heading, mount, sample, track, destination }) {
  let website = "";
  let pasted = "";
  let businessName = "";
  let benefit = "";
  const websiteErrors = new Set(["website_access", "website_timeout", "website_unavailable", "website_response", "restricted_host", "insufficient_content"]);
  const siteProblem = code => websiteErrors.has(code) || code?.startsWith("robots_");
  let run;
  let pending;
  let completed = false;
  let feedback = null;

  const studioOptions = brief => ({ kind: brief.sourceUrl === "https://jammie.ai/" ? "jammie" : brief.businessKind,
    siteUrl: brief.sourceUrl, images: brief.images });
  const record = (event, details = {}) => track(event, { mode: "personalized", ...details });

  function landing(focus = false, problem = null, useCopy = false) {
    pending?.abort();
    pending = null;
    run = null;
    const form = element("form", undefined, "morning-form");
    const input = element(useCopy ? "textarea" : "input");
    Object.assign(input, useCopy ? { id: "business-website", required: true, minLength: 50, maxLength: 2500,
      rows: 5, value: pasted, placeholder: "Paste what you sell, who it’s for, and a detail customers should know." } : { id: "business-website", type: "text", inputMode: "url", autocomplete: "url",
      placeholder: "https://yourbrand.com", required: true, maxLength: 1200, value: website, spellcheck: false });
    input.setAttribute("aria-describedby", "website-boundary");
    const label = element("label", useCopy ? "Public product or service description" : "Your business website");
    label.htmlFor = input.id;
    const submit = element("button", undefined, "button primary");
    const arrow = element("span", "↗", "entry-arrow");
    arrow.setAttribute("aria-hidden", "true");
    submit.append(element("span", useCopy ? "Use this description" : "Prepare my drafts", "entry-cta-label"), arrow);
    submit.type = "submit";
    submit.dataset.action = "prepare-morning";
    const reassurance = element("p", useCopy
      ? "Use public information you have permission to share. The brief will rely on what you supply. Public copy may be sent to the AI provider."
      : "Uses publicly available pages. Nothing gets published.", "entry-note");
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
    const prevented = problem?.code === "website_access" || problem?.code === "robots_restricted";
    if (blockedSite) showProblem(prevented
      ? "This site limits automated reading. Paste its public description to keep going."
      : "We couldn’t read enough of this page. Use a public product link or paste a description.");
    else if (problem) showProblem(problem.message);

    if (blockedSite && !prevented) {
      form.append(button("Try a product-page URL", "use-product-page", () => {
        input.placeholder = "https://yourbrand.com/products/your-product";
        label.textContent = "Public product-page URL";
        input.focus();
        input.select();
      }, "text-button"));
    }
    const switchSource = button(useCopy ? "Back to website link" : "Paste a public description", "switch-source", () => {
      if (useCopy) {
        pasted = input.value;
        businessName = name.value;
        benefit = mainBenefit.value;
      } else {
        website = input.value;
        if (prevented && !businessName) {
          try { businessName = new URL(website.includes("://") ? website : "https://" + website).hostname.replace(/^www\./i, ""); }
          catch { /* Let the founder supply a brand name if the address is invalid. */ }
        }
      }
      landing(false, null, !useCopy);
    }, prevented ? "primary" : "text-button");
    form.append(switchSource);
    if (prevented) submit.classList.replace("primary", "secondary");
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
      if (prevented) switchSource.focus();
      else status.focus();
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
    let activeStage = -1;
    function updateStage(name) {
      if (name === "fallback") {
        status.textContent = "Preparing rule-based drafts from your evidence.";
        return;
      }
      const index = stages.findIndex(([stage]) => name === stage);
      if (index <= activeStage) return;
      activeStage = index;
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
    page.append(element("p", "First Morning", "kicker"), heading("Getting your drafts ready."),
      group("analysis-panel", group("analysis-notes", status, steps)), waitingActions);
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
    const evidence = brief.discovery ?? [];
    const page = element("section", undefined, "inner discovery");
    const review = button("Start the review ↗", "open-studio", proposal, "primary");
    const sourceCount = brief.sources?.length ?? 1;
    const sourceSummary = brief.sourceMode === "pasted" ? "From your description"
      : `${sourceCount} public ${sourceCount === 1 ? "page" : "pages"} read`;
    page.append(group("discovery-cover",
      group("discovery-intro", element("p", "Your First Morning", "kicker"), heading(brief.brand),
        element("p", `${sourceSummary} · ${generationLabel(brief)}`, "discovery-status")), review));

    const left = element("section", undefined, "discovery-facts");
    const facts = element("dl", undefined, "discovery-board");
    const featured = (brief.images ?? []).find(asset => asset.role === "offer");
    const named = evidence.find(item => item.label === "Public product name" && item.sourceUrl === featured?.sourceUrl) ??
      evidence.find(item => item.label === "Public product name") ??
      (featured?.offerName ? evidence.find(item => item.text.toLowerCase() === featured.offerName.toLowerCase()) : null);
    const find = pattern => evidence.find(item => pattern.test(item.label));
    const tiles = [
      ["What they offer", find(/^(Public business description|Page description|Founder-supplied public copy)$/)],
      ["Product we found", named],
      ["A detail to work with", evidence.find(item => item.sourceUrl === named?.sourceUrl && /^(Public product description|Public product detail|Visible feature)$/.test(item.label))
        ?? find(/^(Public product detail|Visible feature|Founder-supplied main benefit)$/)],
      ["Listed price", find(/^Public price$/)],
    ];
    for (const [label, item] of tiles) {
      if (!item) continue;
      const detail = element("dd");
      detail.append(element("p", item.text), sourceLink(item));
      facts.append(group("discovery-tile", element("dt", label), detail));
    }
    if (facts.childElementCount) left.append(element("h2", "What we found", "discovery-section-title"), facts);
    if (featured) left.append(referenceFigure(featured));
    const opening = brief.hero || brief.images?.some(asset => asset.sourceUrl === brief.sourceUrl)
      ? heroPreview(brief) : null;
    if (left.childElementCount || opening) {
      const overview = group("discovery-overview", left);
      if (opening) overview.append(opening);
      page.append(overview);
    }

    const opportunities = element("section", undefined, "discovery-opportunities");
    opportunities.append(element("h2", "What you could try", "discovery-section-title"));
    const directions = group("discovery-directions");
    for (const [index, item] of brief.proposals.entries()) {
      const open = button("Open draft ↗", `open-${item.id}`, () => {
        run = moveMorning(run, index);
        proposal();
      }, "text-button");
      const card = element("article", undefined, "discovery-direction");
      card.append(group("discovery-direction-title", element("p", studioCategory[item.id], "kicker"), element("h3", item.title)),
        element("p", item.action), open);
      directions.append(card);
    }
    opportunities.append(directions);
    const supporting = element("details", undefined, "reference discovery-sources");
    supporting.append(element("summary", "View the sources and excerpts"), evidenceList(evidence));
    page.append(opportunities, supporting);
    mount(page);
  }

  function referenceFigure(asset) {
    const image = sourceImage(element, asset);
    const figure = element("figure", undefined, "evidence-image");
    if (image) figure.append(image);
    const caption = element("figcaption");
    caption.append(element("span", asset.alt || asset.label), sourceLink(asset));
    figure.append(caption);
    return figure;
  }

  function heroPreview(brief) {
    const hero = brief.hero;
    const section = element("section", undefined, "discovery-hero");
    const figure = element("figure", undefined, "source-hero");
    const reconstruction = group("source-reconstruction");
    if (hero?.headline || hero?.copy) reconstruction.append(element("blockquote", hero.headline || hero.copy));
    if (hero?.headline && hero.copy) reconstruction.append(element("p", hero.copy));
    if (hero?.cta) reconstruction.append(element("span", hero.cta, "source-hero-action"));
    const asset = brief.images?.find(asset => asset.role !== "offer" && asset.sourceUrl === brief.sourceUrl);
    if (asset?.label === "Site preview image") figure.classList.add("source-social-preview");
    const description = element("p", hero ? "Wording from the website" : "Published preview image", "muted");
    if (hero?.sourceUrl === "https://jammie.ai/" && hero.headline === "what if doomscrolling made your brand money?") {
      const image = element("img");
      Object.assign(image, { src: "./jammie-original-hero.jpg", width: 1440, height: 780, decoding: "async",
        alt: `Jammie homepage. ${hero.headline} ${hero.copy ?? ""}` });
      image.addEventListener("error", () => { image.remove(); reconstruction.hidden = false; }, { once: true });
      reconstruction.hidden = true;
      description.textContent = "Jammie homepage capture · 6 December 2026";
      figure.append(image);
    } else if (asset) {
      const image = sourceImage(element, asset);
      if (image) figure.append(image);
      if (hero) description.textContent = asset.label + " and published wording";
    }
    if (reconstruction.childElementCount) figure.append(reconstruction);
    const caption = element("figcaption");
    caption.append(description, sourceLink(hero ?? brief));
    figure.append(caption);
    section.append(element("h2", "Website opening", "discovery-section-title"), figure);
    return section;
  }

  function sourceLink(item) {
    if (!item.sourceUrl) return element("span", "Founder-supplied copy", "mono muted");
    const url = new URL(item.sourceUrl);
    const citation = element("a", `${url.hostname}${url.pathname === "/" ? "" : url.pathname} ↗`, "source-link");
    citation.href = url.href;
    citation.target = "_blank";
    citation.rel = "noopener noreferrer";
    return citation;
  }

  function work(item) {
    const rows = element("dl", undefined, "morning-work");
    for (const [label, value] of workFields(item).filter(([label]) => !/^Social captions?$/.test(label))) {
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

  function evidenceList(evidence) {
    const list = group("evidence-list");
    for (const item of evidence) list.append(
      group("morning-source", element("span", item.label, "mono"), element("blockquote", item.text), sourceLink(item)));
    return list;
  }

  function decisionPanels(item) {
    const controls = group("review-segments");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Draft details");
    const panels = [
      ["Overview", group("decision-pane",
        element("h2", "What changes?"), element("p", item.action),
        element("h2", "Why try it?"), element("p", item.reasoning),
        element("h2", "What should you measure?"), element("p", item.metric))],
      ["Draft", group("decision-pane", work(item))],
      ["Sources", group("decision-pane", evidenceList(item.evidence), element("p", item.limitations, "morning-limit"))],
    ];
    panels.forEach(([label, content], index) => {
      const control = button(label, `review-panel-${index}`, () => {
        panels.forEach(([, panel], selected) => {
          panel.hidden = index !== selected;
          controls.children[selected].setAttribute("aria-pressed", String(index === selected));
        });
      });
      content.id = `draft-detail-${index}`;
      control.setAttribute("aria-controls", content.id);
      control.setAttribute("aria-pressed", String(index === 0));
      content.hidden = index !== 0;
      controls.append(control);
    });
    return group("review-detail", controls, ...panels.map(([, content]) => content));
  }

  function proposal() {
    const item = run.brief.proposals[run.position];
    const index = run.position;
    const page = element("section", undefined, "review morning-review");
    const badge = element("span", `Draft ${index + 1} of ${run.votes.length} · ${run.votes.filter(Boolean).length} reviewed`, "review-count");
    const choices = group("decision-actions");
    for (const [vote, label, style] of [["yes", "Keep it", "primary"], ["no", "Pass", "secondary"]]) {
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
    navigation.append(button("Back to findings", "morning-discovery", discovery, "text-button"));
    if (index > 0) navigation.append(button("Previous draft", "morning-previous", () => { run = moveMorning(run, index - 1); proposal(); }, "text-button"));
    if (!run.votes.includes(null)) navigation.append(button("Back to my brief", "morning-back", result, "text-button"));
    const intro = group("review-intro", element("p", studioCategory[item.id], "kicker"), heading(item.title, "proposal-title"));
    if (run.votes[index]) intro.append(element("span", run.votes[index] === "yes" ? "Kept" : "Passed", "decision-badge " + run.votes[index]));
    const details = group("morning-context",
      group("morning-approve", element("h2", "Would you use this?"), choices,
        element("p", "Yes saves it to your brief.", "review-disclaimer")), decisionPanels(item));
    const studio = createCreativeStudio(element, group, item, run.brief.brand, studioOptions(run.brief));
    page.append(group("review-top", group("brief-brand", element("span", run.brief.brand), element("span", generationLabel(run.brief))), badge),
      intro, group("morning-proposal", studio, details), navigation);
    mount(page);
  }

  function result() {
    const approved = approvedProposals(run);
    const move = tomorrowMove(run);
    const page = element("section", undefined, "result-page morning-result");
    const summary = group("result-title",
      element("p", run.brief.brand, "kicker"), heading("Your approved drafts"),
      element("p", approved.length
        ? `${approved.length} of ${run.votes.length} drafts kept.`
        : "You passed on all three drafts. You can revisit any decision below.", "intro"));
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
      const details = element("details", undefined, "portfolio-expanded");
      details.append(element("summary", "View draft and sources"), work(item), evidenceList(item.evidence),
        element("p", item.limitations, "muted morning-limit"));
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
            const colors = getComputedStyle(card.querySelector(".studio"));
            const palette = { background: colors.getPropertyValue("--studio-accent").trim(), ink: colors.getPropertyValue("--studio-on").trim() };
            downloadFile(await adMockupPng(item, run.brief.brand, layout, palette), `jammie-ad-${layout}.png`);
            status.textContent = "PNG download requested.";
            record("brief_downloaded", { proposal: item.id, format: "png" });
          } catch {
            status.textContent = "The PNG could not be prepared. You can download the ad copy as Markdown.";
          } finally { png.disabled = false; }
        }, "primary");
        tools.append(group("portfolio-png", label, format, png));
      }
      card.append(group("portfolio-intro", element("p", studioCategory[item.id], "kicker"),
        element("h2", item.title), createCreativeStudio(element, group, item, run.brief.brand, { interactive: false, ...studioOptions(run.brief), images: [] })),
      group("portfolio-detail", element("p", item.action),
        group("opportunity-metric", element("strong", "What to measure"), element("p", item.metric)), details, tools));
      cards.append(card);
    }
    if (approved.length) {
      const content = morningMarkdown(run);
      actions.append(button("Copy approved brief", "copy-morning", () => copyText(content, "Approved brief", actions), "primary"),
      button("Download Markdown", "download-morning", () => saveText(content, "jammie-first-morning.md")),
      button("Print brief", "print-morning", () => {
        const sections = Array.from(page.querySelectorAll(".portfolio-expanded:not([open])"));
        sections.forEach(section => { section.open = true; });
        window.addEventListener("afterprint", () => sections.forEach(section => { section.open = false; }), { once: true });
        window.print();
      }));
    }
    const revise = group("morning-revise", element("h2", "Change a decision"));
    const links = group("entry-actions");
    run.brief.proposals.forEach((item, index) => links.append(
      button(`${run.votes[index] === "yes" ? "Approved" : "Declined"} · ${item.category}`, `revise-${item.id}`, () => {
        run = moveMorning(run, index);
        proposal();
      })
    ));
    revise.append(links, button("Start a new session", "new-morning", () => { website = ""; pasted = ""; businessName = ""; benefit = ""; landing(true); }, "text-button"));

    const { url, fallback } = destination();
    const link = element("a", fallback ? "Visit Jammie.ai ↗" : "Join Jammie ↗", "button primary");
    link.href = url;
    link.addEventListener("click", () => record("jammie_cta_clicked"));
    const jammie = group("jammie-card morning-jammie",
      element("p", "Meet Jammie", "kicker"), element("h2", "Fresh work tomorrow."),
      element("p", "See how Jammie prepares new marketing ideas for your brand to review each morning."),
      link);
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
    page.append(jammie);
    if (approved.length) page.append(question);
    mount(page);
    enhanceEditorial(page);
  }

  return { landing };
}
