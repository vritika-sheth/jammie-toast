export const studioCategory = {
  advertising: "01 / Ad creative",
  website: "02 / Website direction",
  campaign: "03 / Campaign strategy",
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
        currentLabel: "Current direction",
        proposedLabel: "Proposed direction",
        current: { tag: quote.label, headline: quote.text,
          copy: observations.find(part => ["Visible copy", "Public product description", "Page description"].includes(part.label) && part !== quote)?.text,
          cta: observations.find(part => part.label === "Visible call to action" && part !== quote)?.text },
        options: [{ value: "hero", label: "Website hero", headline: draft.headline, copy: draft.supportingCopy, cta: draft.cta }],
        caption: quote.sourceUrl ? "Current wording is quoted from the public page. Both layouts are illustrative."
          : "Current wording comes from founder-supplied copy. Both layouts are illustrative.",
      };
    }
    case "advertising":
      return {
        initial: "square",
        currentLabel: "Proposed treatment A",
        proposedLabel: "Proposed treatment B",
        current: { tag: "Copy-led", headline: draft.headline || draft.angle, copy: draft.copy, cta: draft.cta },
        options: [
          { value: "square", label: "Square social", headline: draft.hook, copy: draft.visual, cta: draft.cta },
          { value: "vertical", label: "Story / Reel", headline: draft.hook, copy: draft.storyboard[0], frames: draft.storyboard, cta: draft.cta },
          { value: "landscape", label: "Landscape ad", headline: draft.hook, copy: draft.copy, cta: draft.cta },
        ],
        caption: "Two draft treatments from this brief. No existing ad is depicted.",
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

export function createCreativeStudio(element, group, item, brand, { interactive = true } = {}) {
  return renderStudio(element, group, previewPlan(item), studioCategory[item.id], brand, interactive);
}

export function createSampleStudio(element, group) {
  return renderStudio(element, group, {
    initial: "hero",
    currentLabel: "Fictional current direction",
    proposedLabel: "Proposed direction",
    current: { headline: "Daily wash", copy: "Ingredients and directions appear farther down the sample product page.", cta: "Shop daily wash" },
    options: [{ value: "hero", label: "Website hero", headline: "How it fits.", copy: "Wet. Wash. Rinse. Put three quick steps next to the purchase button.", cta: "Shop daily wash" }],
    caption: "Fictional Alder Hour example. Both layouts are illustrative.",
  }, "Sample / Website direction", "Alder Hour", true);
}

function excerpt(value, limit) {
  if (value.length <= limit) return value;
  const clipped = value.slice(0, limit);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > limit / 2 ? clipped.slice(0, boundary) : clipped) + "…";
}

function renderStudio(element, group, plan, category, brand, interactive) {
  const frame = element("figure", undefined, "studio");
  const meta = group("studio-meta",
    element("span", category, "mono"), element("span", "Illustrative mockup", "mono"));
  const stage = group("studio-stage");
  const draft = group("studio-surface studio-draft");
  const current = group("studio-surface studio-current");
  const formatLabel = element("label", "Preview format", "mono");
  const select = element("select");
  let frameIndex = 0;
  let fullCopy = false;
  const storyboard = group("studio-frames");
  const frameTabs = group("studio-frame-controls");
  const frameCopy = element("p", undefined, "studio-frame-copy");
  frameCopy.setAttribute("aria-live", "polite");
  storyboard.append(element("p", "Storyboard frames", "mono"), frameTabs, frameCopy);
  for (const option of plan.options) {
    const choice = element("option", option.label);
    choice.value = option.value;
    select.append(choice);
  }
  select.value = plan.initial;
  formatLabel.append(select);

  function compose(surface, copy, state) {
    const copyBlock = group("studio-composition", element("span", copy.tag || brand, "studio-brand"),
      element("strong", fullCopy ? copy.headline : excerpt(copy.headline, 130), "studio-headline"));
    if (copy.copy) copyBlock.append(element("p", fullCopy ? copy.copy : excerpt(copy.copy, 185), "studio-copy"));
    if (copy.cta) copyBlock.append(element("span", fullCopy ? copy.cta : excerpt(copy.cta, 55), "studio-cta"));
    const art = group("studio-illustration", element("span"), element("span"));
    art.setAttribute("aria-hidden", "true");
    surface.replaceChildren(element("span", state, "studio-stamp mono"), art, copyBlock);
  }

  function update() {
    const choice = plan.options.find(option => option.value === select.value);
    stage.dataset.format = choice.value;
    const active = choice.frames ? { ...choice, copy: choice.frames[frameIndex] } : choice;
    compose(draft, active, interactive ? plan.proposedLabel : "Proposed direction");
    stage.dataset.frame = String(frameIndex + 1);
    storyboard.hidden = !choice.frames;
    if (choice.frames) {
      frameCopy.textContent = choice.frames[frameIndex];
      Array.from(frameTabs.children).forEach((tab, index) => tab.setAttribute("aria-pressed", String(index === frameIndex)));
    }
    if (interactive) compose(current, plan.alternate?.(choice.value) ?? plan.current, plan.currentLabel);
  }
  const frameSet = plan.options.find(option => option.frames)?.frames;
  if (interactive && frameSet) {
    frameSet.forEach((text, index) => {
      const control = element("button", `Frame ${index + 1}`, "studio-view-button");
      control.type = "button";
      control.addEventListener("click", () => { frameIndex = index; update(); });
      frameTabs.append(control);
    });
  }
  select.addEventListener("change", () => { frameIndex = 0; update(); });
  update();
  stage.append(draft);
  frame.append(meta);
  if (interactive && plan.options.length > 1) frame.append(formatLabel);

  if (interactive) {
    const divider = element("input", undefined, "studio-divider");
    Object.assign(divider, { type: "range", min: 0, max: 100, value: 50 });
    divider.setAttribute("aria-label", `Compare ${plan.currentLabel.toLowerCase()} with ${plan.proposedLabel.toLowerCase()}`);
    const handle = element("span", "↔", "studio-handle");
    handle.setAttribute("aria-hidden", "true");
    function reveal() {
      stage.style.setProperty("--split", divider.value + "%");
      divider.setAttribute("aria-valuetext", `${divider.value}% ${plan.currentLabel.toLowerCase()}`);
    }
    divider.addEventListener("input", reveal);
    divider.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      divider.focus({ preventScroll: true });
      divider.setPointerCapture(event.pointerId);
      drag(event);
    });
    divider.addEventListener("pointermove", event => {
      if (divider.hasPointerCapture(event.pointerId)) drag(event);
    });
    function drag(event) {
      const box = stage.getBoundingClientRect();
      divider.value = Math.round(100 * (event.clientX - box.left) / box.width);
      reveal();
    }
    reveal();
    stage.append(current, handle, divider);
    const mode = element("button", "Read both directions", "studio-view-button studio-mode");
    mode.type = "button";
    mode.setAttribute("aria-pressed", "false");
    mode.addEventListener("click", () => {
      fullCopy = !fullCopy;
      stage.classList.toggle("studio-pair", fullCopy);
      mode.setAttribute("aria-pressed", String(fullCopy));
      divider.hidden = fullCopy;
      handle.hidden = fullCopy;
      update();
    });
    const directions = group("studio-directions mono",
      element("span", "← " + plan.currentLabel), element("span", plan.proposedLabel + " →"));
    frame.append(stage, directions, mode);
    if (frameSet) frame.append(storyboard);
    frame.append(element("figcaption", plan.caption));
  } else {
    frame.append(stage, element("figcaption", "Layout mockup from the approved draft."));
  }
  return frame;
}
