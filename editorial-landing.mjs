export function buildEditorialLanding({ element, group, heading, button, form, comparison, sample }) {
  const view = element("section", undefined, "editorial-landing");
  const masthead = element("img", undefined, "hero-wordmark");
  Object.assign(masthead, { src: "./jammie-wordmark.svg", alt: "", width: 968, height: 218 });
  const title = heading("Tomorrow is already ready.");
  const star = element("span", "✳", "editorial-star");
  star.setAttribute("aria-hidden", "true");
  const pitch = group("hero-pitch", group("hero-intro", title,
    element("p", "While you were building your business, we prepared your marketing.")),
  group("hero-note", star, element("p", "No prompts.\nNo preparation.\nJust yes or no.", "mono")));

  const work = group("editorial-work", form);
  work.id = "experience";
  const cover = element("figure", undefined, "editorial-cover");
  const image = element("img");
  Object.assign(image, { src: "./campaign-night.jpg", alt: "A chrome desk lamp illuminating proofs in a red-lit studio", width: 1280, height: 853, decoding: "async", fetchPriority: "high" });
  cover.append(image, element("figcaption", "THE NIGHT SHIFT / JAMMIE STUDIO", "mono"));
  const entry = group("editorial-entry", cover, work);
  work.append(button("Explore an example brief ↗", "sample", () => sample(), "text-button"));

  const how = element("section", undefined, "editorial-how");
  how.id = "how-it-works";
  const howTitle = element("h2", "Ready for your call.");
  howTitle.tabIndex = -1;
  const steps = group("editorial-steps");
  for (const [number, label, text] of [
    ["01", "Discover", "We read the public copy on your website."],
    ["02", "Decide", "Review prepared ad, website and campaign drafts."],
    ["03", "Approve", "Take away the work you want to use."],
  ]) {
    steps.append(group("editorial-step", element("span", number, "mono"), element("h3", label), element("p", text)));
  }
  how.append(howTitle, steps);
  const example = element("section", undefined, "editorial-example");
  example.id = "example";
  const exampleTitle = element("h2", "Inside an example brief.");
  exampleTitle.tabIndex = -1;
  example.append(group("editorial-example-copy",
    element("p", "SAMPLE MODE / FICTIONAL BRAND", "kicker"), exampleTitle,
    element("p", "See what a prepared recommendation looks like before you enter a website."),
    button("Open the example brief ↗", "sample-preview", () => sample(), "primary")), comparison());
  view.append(masthead, pitch, entry, how, example);
  return view;
}

export function enhanceEditorial(view) {
  if (view.matches(".editorial-landing") && "IntersectionObserver" in window &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.animate([{ opacity: .72, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: "ease-out" });
        reveal.unobserve(entry.target);
      }
    }, { threshold: .12 });
    view.querySelectorAll(".editorial-how, .editorial-example").forEach(section => reveal.observe(section));
  }

  if (matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
    view.querySelectorAll(".editorial-entry .primary, .morning-jammie .primary").forEach(control => {
      const label = control.querySelector(".entry-cta-label") ?? document.createElement("span");
      if (!label.parentNode) {
        label.append(...control.childNodes);
        control.append(label);
      }
      control.addEventListener("pointermove", event => {
        const box = control.getBoundingClientRect();
        label.style.translate = `${(event.clientX - box.left - box.width / 2) * .035}px ${(event.clientY - box.top - box.height / 2) * .15}px`;
      });
      control.addEventListener("pointerleave", () => { label.style.translate = ""; });
    });
  }
}
