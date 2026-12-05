export const studioCategory = {
  advertising: "Ad creative",
  website: "Website direction",
  campaign: "Campaign strategy",
};

export function previewPlan(item) {
  const draft = item.deliverable;
  switch (item.id) {
    case "website": {
      const observations = item.currentWording?.length ? item.currentWording : item.evidence;
      const quote = observations.find(part => part.label === "Visible heading") ??
        observations.find(part => part.label === "Visible copy") ?? observations[0];
      return {
        initial: "hero",
        currentLabel: item.observedHero ? "Observed website copy" : "Source wording",
        proposedLabel: "Proposed direction",
        current: item.observedHero ?? { tag: quote.label, headline: quote.text,
          copy: observations.find(part => ["Visible copy", "Public product description", "Page description"].includes(part.label) && part !== quote)?.text,
          cta: observations.find(part => part.label === "Visible call to action" && part !== quote)?.text },
        options: [{ value: "hero", label: "Website hero", headline: draft.headline, copy: draft.supportingCopy, cta: draft.cta }],
        caption: quote.sourceUrl ? "Source wording appears in a reconstructed layout. The proposed copy is a draft."
          : "Source wording comes from the founder. The proposed copy is a draft.",
      };
    }
    case "advertising":
      return {
        initial: "square",
        currentLabel: "Proposed treatment A",
        proposedLabel: "Proposed treatment B",
        current: { tag: "Copy-led", headline: draft.headline || draft.angle, copy: draft.copy, cta: draft.cta },
        options: [
          { value: "square", label: "Square social", headline: draft.hook, copy: draft.copy, cta: draft.cta },
          { value: "vertical", label: "Story / Reel", headline: draft.hook, copy: draft.storyboard[0], frames: draft.storyboard, cta: draft.cta },
          { value: "landscape", label: "Landscape ad", headline: draft.hook, copy: draft.copy, cta: draft.cta },
        ],
        caption: "Two ways to lead the same draft: a headline-first ad and a hook-first ad.",
      };
    case "campaign":
      return {
        initial: "variation-2",
        currentLabel: "Comparison variation",
        proposedLabel: "Selected variation",
        alternate: value => variation(draft.variations[value === "variation-1" ? 1 : 0]),
        options: draft.variations.map((entry, index) => ({
          ...variation(entry), value: `variation-${index + 1}`, label: `${index + 1} / ${entry.format}`,
        })),
        caption: "Draft creative layouts compare distinct variations from this campaign.",
      };
  }
}

function variation(entry) {
  return { tag: entry.format, headline: entry.hook, copy: entry.draft, cta: entry.cta };
}

export function createCreativeStudio(element, group, item, brand, { interactive = true, kind = "general" } = {}) {
  return renderStudio(element, group, previewPlan(item), studioCategory[item.id], brand, { interactive, kind });
}

export function createSampleStudio(element, group) {
  return renderStudio(element, group, {
    initial: "hero",
    currentLabel: "Fictional current direction",
    proposedLabel: "Proposed direction",
    current: { headline: "Daily wash", copy: "Ingredients and directions appear farther down the sample product page.", cta: "Shop daily wash" },
    options: [{ value: "hero", label: "Website hero", headline: "How it fits.", copy: "Wet. Wash. Rinse. Put three quick steps next to the purchase button.", cta: "Shop daily wash" }],
    caption: "Fictional Alder Hour example. Both layouts are illustrative.",
  }, "Example website direction", "Alder Hour", { interactive: true, kind: "product" });
}

function renderStudio(element, group, plan, category, brand, { interactive, kind }) {
  const figure = element("figure", undefined, "studio");
  figure.dataset.kind = kind;
  const stage = group("studio-stage");
  const draft = group("studio-surface studio-draft");
  const current = group("studio-surface studio-current");
  const formatLabel = element("label", "Treatment format", "mono");
  const select = element("select");
  let frameIndex = 0;
  let view = "both";
  const viewControls = group("studio-views");
  const frameTabs = group("studio-frame-controls");
  const storyboard = group("studio-frames", element("p", "Storyboard frames", "mono"), frameTabs);

  for (const option of plan.options) {
    const choice = element("option", option.label);
    choice.value = option.value;
    select.append(choice);
  }
  select.value = plan.initial;
  formatLabel.append(select);

  function compose(surface, copy, label) {
    const composition = group("studio-composition", element("strong", copy.headline, "studio-headline"));
    if (copy.copy) composition.append(element("p", copy.copy, "studio-copy"));
    if (copy.cta) composition.append(element("span", copy.cta, "studio-cta"));
    surface.replaceChildren(group("studio-mast", element("span", brand, "studio-brand"),
      element("span", copy.tag || label, "studio-stamp mono")), composition);
  }

  function update() {
    const choice = plan.options.find(option => option.value === select.value);
    stage.dataset.view = interactive ? view : "draft";
    stage.dataset.format = choice.value;
    const detail = choice.frames ? { ...choice, copy: choice.frames[frameIndex] } : choice;
    compose(draft, detail, plan.proposedLabel);
    draft.hidden = interactive && view === "current";
    current.hidden = !interactive || view === "draft";
    if (interactive) compose(current, plan.alternate?.(choice.value) ?? plan.current, plan.currentLabel);
    storyboard.hidden = !choice.frames || view === "current";
    Array.from(frameTabs.children).forEach((tab, index) => tab.setAttribute("aria-pressed", String(index === frameIndex)));
    for (const control of viewControls.children) control.setAttribute("aria-pressed", String(control.value === view));
  }

  const frameSet = plan.options.find(option => option.frames)?.frames;
  if (interactive) {
    viewControls.setAttribute("role", "group");
    viewControls.setAttribute("aria-label", "Visible treatments");
    const optionLabels = category === studioCategory.advertising ? ["Headline first", "Hook first"]
      : [plan.currentLabel, plan.proposedLabel];
    for (const [value, label] of [["both", "Both"], ["current", optionLabels[0]], ["draft", optionLabels[1]]]) {
      const control = element("button", label, "studio-view-button");
      Object.assign(control, { type: "button", value });
      control.addEventListener("click", () => { view = value; update(); });
      viewControls.append(control);
    }
    frameSet?.forEach((_, index) => {
      const control = element("button", `Frame ${index + 1}`, "studio-view-button");
      control.type = "button";
      control.addEventListener("click", () => { frameIndex = index; update(); });
      frameTabs.append(control);
    });
  }
  select.addEventListener("change", () => { frameIndex = 0; update(); });
  update();
  figure.append(group("studio-meta", element("span", category, "mono"), element("span", "Layout mockups", "mono")));
  if (interactive) {
    const controls = group("studio-controls", viewControls);
    if (plan.options.length > 1) controls.append(formatLabel);
    figure.append(controls);
  }
  stage.append(current, draft);
  figure.append(stage);
  if (interactive && frameSet) figure.append(storyboard);
  figure.append(element("figcaption", interactive ? plan.caption : "Layout mockup from the approved draft."));
  return figure;
}
