import { examplePhoto, studioExample } from "./studio-example.mjs";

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
      const content = { headline: draft.headline, copy: draft.supportingCopy, cta: draft.cta, placement: draft.placement };
      return {
        initial: "feature",
        currentLabel: item.observedHero ? "Current page" : "Source excerpt",
        proposedLabel: "New layout",
        current: item.observedHero ?? { tag: quote.label,
          ...(quote.label === "Visible heading" ? { headline: quote.text } : { copy: quote.text }),
          sourceUrl: quote.sourceUrl },
        options: [
          { ...content, value: "feature", layout: "feature", label: "Story-led", note: "Lead with the promise, then support it with the visual." },
          { ...content, value: "offer", layout: "offer", label: "Action-led", note: "Put the next step next to the message so it’s easy to find." },
        ],
        caption: "Compare the original line with two ways to place the new copy and button.",
      };
    }
    case "advertising":
      return {
        initial: "square",
        currentLabel: "Headline-led",
        proposedLabel: "Hook-led",
        current: { tag: "Headline-led", layout: "ad-cover", headline: draft.headline || draft.angle, copy: draft.copy, cta: draft.cta },
        options: [
          { value: "square", layout: "ad-split", label: "Square social", headline: draft.hook, copy: draft.copy, cta: draft.cta },
          { value: "vertical", layout: "ad-story", label: "Story / Reel", headline: draft.hook, copy: draft.storyboard[0], frames: draft.storyboard, cta: draft.cta },
          { value: "landscape", layout: "ad-split", label: "Landscape ad", headline: draft.hook, copy: draft.copy, cta: draft.cta },
        ],
        caption: "Switch to Story / Reel to walk through the shoot, frame by frame.",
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
        caption: "Choose a placement to see the copy and action for that channel.",
      };
  }
}

function variation(entry) {
  return { tag: entry.format, headline: entry.hook, copy: entry.draft, cta: entry.cta };
}

export function sourceImage(element, image, className) {
  const src = examplePhoto(image) ?? image?.src;
  if (!examplePhoto(image) && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(src ?? "")) return null;
  const artwork = element("img", undefined, className);
  Object.assign(artwork, { src, alt: image.alt || image.label, width: image.width, height: image.height, decoding: "async" });
  artwork.addEventListener("error", () => artwork.remove(), { once: true });
  return artwork;
}

export function createCreativeStudio(element, group, item, brand, { interactive = true, kind = "general", images = [], siteUrl } = {}) {
  const plan = previewPlan(item);
  const pictured = images.find(image => examplePhoto(image) || item.evidence.some(source =>
    source.sourceUrl && source.sourceUrl === image.sourceUrl && (source.sourceUrl !== siteUrl || image.role === "offer") ||
    image.offerName && source.text.toLowerCase().includes(image.offerName.toLowerCase())));
  const observed = images.find(image => examplePhoto(image) || image.role !== "offer" && image.sourceUrl === plan.current?.sourceUrl);
  const preview = item.id === "website" ? observed ?? pictured : pictured;
  return renderStudio(element, group, plan, studioCategory[item.id], brand, { interactive, kind, pictured: preview, observed });
}

export function createSampleStudio(element, group) {
  const { hero, brand, images } = studioExample;
  return createCreativeStudio(element, group, { ...studioExample.proposals[1], observedHero: hero }, brand, { kind: "example", images });
}

function renderStudio(element, group, plan, category, brand, { interactive, kind, pictured, observed }) {
  const figure = element("figure", undefined, "studio");
  figure.dataset.kind = kind;
  const stage = group("studio-stage");
  const draft = group("studio-surface studio-draft");
  const current = group("studio-surface studio-current");
  const formatLabel = element("label", category === studioCategory.website ? "Website layout" :
    category === studioCategory.campaign ? "Campaign variation" : "Ad format", "mono");
  const select = element("select");
  select.setAttribute("aria-label", formatLabel.textContent);
  let frameIndex = 0;
  let view = category === studioCategory.website ? "both" : "draft";
  const viewControls = group("studio-views");
  const frameTabs = group("studio-frame-controls");
  const storyboard = group("studio-frames", element("p", "Storyboard frames", "mono"), frameTabs);
  const shot = element("p", "", "studio-shot");
  shot.setAttribute("aria-live", "polite");
  storyboard.append(shot);

  for (const option of plan.options) {
    const choice = element("option", option.label);
    choice.value = option.value;
    select.append(choice);
  }
  select.value = plan.initial;
  formatLabel.append(select);

  function compose(surface, copy, label, media) {
    const mast = group("studio-mast", element("span", brand, "studio-brand"),
      element("span", copy.tag || label, "studio-stamp mono"));
    const words = group("studio-composition");
    if (copy.headline) words.append(element("strong", copy.headline, "studio-headline"));
    if (copy.copy) words.append(element("p", copy.copy, "studio-copy"));
    const action = copy.cta && element("span", copy.cta, "studio-cta");
    const preview = sourceImage(element, media, "studio-photo");
    const layout = copy.layout ?? "source";
    surface.dataset.layout = layout;
    const body = group("studio-body", words);
    if (preview) {
      const photo = group("studio-photo-wrap", preview);
      if (interactive) {
        const zoom = element("button", "Open image ↗", "studio-zoom");
        zoom.type = "button";
        zoom.addEventListener("click", () => {
          const dialog = element("dialog", undefined, "studio-image-dialog");
          dialog.setAttribute("aria-label", media.label);
          const close = element("button", "Close image", "button secondary");
          close.type = "button";
          close.addEventListener("click", () => dialog.close());
          dialog.addEventListener("close", () => dialog.remove(), { once: true });
          dialog.append(close, sourceImage(element, media), element("p", media.label));
          figure.append(dialog);
          dialog.showModal();
        });
        photo.append(zoom);
      }
      if (layout === "ad-cover" || layout === "source") body.prepend(photo);
      else body.append(photo);
    }
    if (layout === "offer" && action) {
      body.append(group("studio-action", element("span", "Next step", "mono"), action));
    } else if (action) words.append(action);
    surface.replaceChildren(mast, body);
  }

  function update() {
    const choice = plan.options.find(option => option.value === select.value);
    stage.dataset.view = interactive ? view : "draft";
    stage.dataset.format = choice.value;
    const detail = choice.frames ? { ...choice, copy: "" } : choice;
    compose(draft, detail, plan.proposedLabel, pictured);
    draft.style.setProperty("--studio-focus", ["50% 22%", "58% 58%", "50% 78%"][frameIndex]);
    draft.hidden = interactive && view === "current";
    current.hidden = !interactive || view === "draft";
    if (interactive) compose(current, plan.alternate?.(choice.value) ?? plan.current, plan.currentLabel,
      category === studioCategory.website ? observed : pictured);
    note.textContent = choice.note ?? "";
    storyboard.hidden = !frameSet || view === "current";
    shot.textContent = frameSet?.[frameIndex] ?? "";
    Array.from(frameTabs.children).forEach((tab, index) => tab.setAttribute("aria-pressed", String(index === frameIndex)));
    for (const control of viewControls.children) control.setAttribute("aria-pressed", String(control.value === view));
  }

  const note = element("p", "", "studio-note");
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
  figure.append(group("studio-meta", element("span", category === studioCategory.website ? "On the page" : category === studioCategory.advertising ? "In the feed" : "By channel", "mono")));
  if (interactive) {
    const controls = group("studio-controls", viewControls);
    if (plan.options.length > 1) controls.append(formatLabel);
    figure.append(controls);
  }
  stage.append(current, draft);
  figure.append(stage);
  if (interactive && plan.options.some(option => option.note)) figure.append(note);
  if (interactive && frameSet) figure.append(storyboard);
  const caption = element("figcaption", interactive ? plan.caption : "Approved draft preview.");
  const media = [observed, pictured].filter((image, index, list) => image && list.indexOf(image) === index);
  for (const image of media) {
    if (image.sourceUrl) {
      const link = element("a", image.label + " ↗");
      Object.assign(link, { href: image.sourceUrl, target: "_blank", rel: "noopener noreferrer" });
      caption.append(link);
    }
  }
  figure.append(caption);
  return figure;
}
