export function buildEditorialLanding({ element, group, heading, button, form, comparison, sample, compare }) {
  const view = element("section", undefined, "editorial-landing");
  const title = heading("Wake up to work worth reviewing.");
  title.replaceChildren("Wake up to work ", element("em", "worth reviewing."));
  const start = group("editorial-entry",
    element("p", "First Morning by Jammie", "hero-kicker"),
    title,
    element("p", "Share your website. See three drafts for your brand and decide what to keep.", "hero-description"),
    form,
    button("Try an example ↗", "sample", () => sample(), "text-button"));
  start.id = "experience";

  const visual = element("figure", undefined, "hero-visual");
  const image = element("img");
  Object.assign(image, { src: "./campaign-field.jpg", alt: "A red daypack set against blue steel", width: 960, height: 640,
    fetchPriority: "high", decoding: "async" });
  visual.append(
    group("hero-art-frame", image),
    group("hero-art-copy", element("p", "Example ad", "mono"), element("strong", "Take the long way home.")),
  );

  for (const name of ["pet", "cd", "star"]) {
    const toy = element("img", undefined, "studio-toy toy-" + name);
    Object.assign(toy, {src: "./studio-" + name + ".webp", alt: "", draggable: false});
    visual.append(toy);
  }
  visual.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = visual.getBoundingClientRect();
    visual.style.setProperty("--lean", ((event.clientX - box.left) / box.width * 6 - 3) + "deg");
  });
  visual.addEventListener("pointerleave", () => visual.style.removeProperty("--lean"));
  const how = element("section", undefined, "editorial-how");
  how.id = "how-it-works";
  const howTitle = element("h2", "How it works");
  howTitle.tabIndex = -1;
  const steps = element("ol", undefined, "editorial-steps");
  for (const [label, text] of [
    ["Share your site", "We read your public pages and look for what makes the offer distinct."],
    ["Review three drafts", "See an ad, a website update and a campaign, each with its source."],
    ["Keep what you’d use", "Say yes or no and take away the work you approve."],
  ]) {
    const row = element("li", undefined, "editorial-step");
    row.append(element("h3", label), element("p", text));
    steps.append(row);
  }
  how.append(howTitle, steps);

  const example = element("section", undefined, "editorial-example");
  example.id = "example";
  const exampleTitle = element("h2", "One pack. Three calls.");
  exampleTitle.tabIndex = -1;
  example.append(group("editorial-example-copy",
    element("p", "Fictional example", "kicker"), exampleTitle,
    element("p", "Offlayer makes a red daypack. Try a new homepage, walk through the ad shoot and pick what you’d ship."),
    button("Review the example brief ↗", "sample-preview", () => sample(), "primary"),
    button("Compare with someone", "compare-example", () => compare(), "text-button")), comparison());
  view.append(group("editorial-hero", start, visual), how, example);
  return view;
}

export function enhanceEditorial(view) {
  if (!view.matches(".editorial-landing") || !("IntersectionObserver" in window) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.animate([{ opacity: .6, transform: "translateY(9px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "ease-out" });
      reveal.unobserve(entry.target);
    }
  }, { threshold: .12 });
  view.querySelectorAll(".editorial-how, .editorial-example").forEach(section => reveal.observe(section));
}
