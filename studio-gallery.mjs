const studies = [
  { image: "campaign-night.jpg", position: "center", label: "Editorial direction", title: "The Night Shift",
    alt: "Chrome desk lamp shining onto proof sheets in a red studio",
    caption: "Hard light and warm paper turn a production desk into a campaign portrait." },
  { image: "campaign-field.jpg", position: "center", label: "Product campaign", title: "Built for the day",
    alt: "A red ripstop daypack suspended against blue steel",
    caption: "A clean product silhouette and directional light keep the construction in view." },
  { image: "campaign-citrus.jpg", position: "center", label: "Still life", title: "The cold pour",
    alt: "An unbranded aluminum can with a grapefruit wedge and red acrylic",
    caption: "Cold metal, grapefruit and coloured light introduce the sensory direction." },
];

export function creativeGallery(element, group) {
  const section = element("section", undefined, "editorial-gallery");
  const title = element("h2", "Campaign studies.");
  const track = group("gallery-track");
  track.tabIndex = 0;
  track.setAttribute("aria-label", "Scrollable campaign studies");
  const previous = element("button", "←", "gallery-step");
  const next = element("button", "→", "gallery-step");
  for (const [control, label] of [[previous, "Previous study"], [next, "Next study"]]) {
    control.type = "button";
    control.setAttribute("aria-label", label);
  }
  for (const study of studies) {
    const card = element("figure", undefined, "gallery-card");
    const image = element("img");
    Object.assign(image, { src: "./" + study.image, alt: study.alt, width: 960, height: 640, loading: "lazy", decoding: "async" });
    image.style.objectPosition = study.position;
    const caption = element("figcaption");
    caption.append(element("p", study.label, "mono"), element("h3", study.title), element("p", study.caption));
    card.append(image, caption);
    track.append(card);
  }
  const mark = () => {
    const limit = track.scrollWidth - track.clientWidth;
    previous.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= limit - 2;
  };
  const move = direction => {
    const [first, second] = track.children;
    track.scrollBy({
      left: direction * (second.offsetLeft - first.offsetLeft),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  track.addEventListener("scroll", mark, { passive: true });
  track.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  });

  let drag;
  track.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || event.button !== 0 || track.scrollWidth <= track.clientWidth) return;
    track.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, left: track.scrollLeft };
    track.classList.add("gallery-dragging");
  });
  track.addEventListener("pointermove", event => {
    if (drag) track.scrollLeft = drag.left + drag.x - event.clientX;
  });
  track.addEventListener("lostpointercapture", () => {
    drag = null;
    track.classList.remove("gallery-dragging");
  });
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => { if (track.isConnected) mark(); else observer.disconnect(); });
    observer.observe(track);
  }
  section.append(group("gallery-heading",
    group("gallery-title", title, element("p", "Illustrative campaign studies", "mono")),
    group("gallery-controls", previous, next)), track);
  requestAnimationFrame(mark);
  return section;
}
