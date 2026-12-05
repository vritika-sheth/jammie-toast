const products = {
  bottle: `<svg viewBox="0 0 160 235" aria-hidden="true">
    <defs><linearGradient id="amber-body" x2="1" y2=".15"><stop stop-color="#562911"/><stop offset=".28" stop-color="#a66d38"/><stop offset=".65" stop-color="#8b5026"/><stop offset="1" stop-color="#471f0a"/></linearGradient></defs>
    <path d="M60 54V37h52v14h-21v10" fill="#332a23" stroke="#30261f" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52 53h55v25H52z" fill="#322923" stroke="#241b16" stroke-width="3"/>
    <path d="M55 59h49m-49 6h49m-49 6h49" stroke="#625147" opacity=".7"/>
    <path d="M49 77h63q8 0 11 10l7 22v91q0 18-16 18H47q-16 0-16-18v-91l7-22q3-10 11-10z" fill="url(#amber-body)" stroke="#542c15" stroke-width="2.4"/>
    <path d="M39 103q1-14 9-20m-10 25v80" fill="none" stroke="#f3b774" stroke-opacity=".43" stroke-width="5" stroke-linecap="round"/>
    <path d="M31 117h99v73H31z" fill="#ead8b7"/>
    <path d="M38 122h85v63H38z" fill="none" stroke="#766249" stroke-width=".7"/>
    <text x="80" y="147" text-anchor="middle" fill="#3d2c24" font-size="13" font-family="Georgia">ALDER</text>
    <text x="80" y="162" text-anchor="middle" fill="#3d2c24" font-size="13" font-family="Georgia">HOUR</text>
    <path d="M61 171h38" stroke="#77634b"/><text x="80" y="180" text-anchor="middle" fill="#3d2c24" font-size="4.6" font-family="sans-serif">D A I L Y  W A S H</text>
  </svg>`,
  tote: `<svg viewBox="0 0 160 235" aria-hidden="true">
    <path d="M52 90V51q0-29 28-29t28 29v39" fill="none" stroke="#263a36" stroke-width="10"/>
    <path d="M29 85h101l17 106-14 18H27l-14-18z" fill="#52685d" stroke="#273c35" stroke-width="3"/>
    <path d="M31 91h97l9 98H22z" fill="#667d70"/><path d="m28 94-9 91m113-91 10 91m-118 10h110" fill="none" stroke="#a7b1a2" stroke-width="1.4" stroke-dasharray="2 3"/>
    <path d="M52 88v23m56-23v23M54 136h52v41H54z" stroke="#243b33" fill="none" stroke-width="2"/>
    <text x="80" y="159" text-anchor="middle" font-family="sans-serif" font-weight="700" fill="#eaf0da" font-size="10">OFFLAYER</text>
  </svg>`,
  can: `<svg viewBox="0 0 160 235" aria-hidden="true">
    <path d="M48 44h63l10 14v140q0 16-15 17H54q-15-1-15-17V58z" fill="#e9b34f" stroke="#67451b" stroke-width="2.3"/>
    <path d="M39 60h82v132H39z" fill="#f4d473"/><path d="M39 130q33-35 82-6v47q-43-21-82 11z" fill="#f7e3a3"/>
    <ellipse cx="80" cy="45" rx="33" ry="6" fill="#c9c2a7" stroke="#5c513a" stroke-width="2"/>
    <ellipse cx="82" cy="44" rx="9" ry="2.5" fill="#837d67"/><path d="M43 202q37 10 74 0" stroke="#976c29" fill="none"/>
    <circle cx="80" cy="100" r="20" fill="#fdf3e1"/><path d="M69 99h22m-11-11v22m-8-19 16 16m0-16-16 16" stroke="#be7423" stroke-width="2"/>
    <text x="80" y="145" text-anchor="middle" font-family="Georgia" fill="#5d391a" font-size="12">Pale Current</text>
    <text x="80" y="158" text-anchor="middle" font-family="sans-serif" fill="#5d391a" font-size="5.5">C I T R U S  S E L T Z E R</text>
  </svg>`,
};

function text(tag, value, className) {
  const item = document.createElement(tag);
  item.textContent = value;
  if (className) item.className = className;
  return item;
}

let graphicId = 0;

function product(brief) {
  const art = text("span", "", "product-art");
  art.setAttribute("aria-hidden", "true");
  art.innerHTML = products[brief.icon].replaceAll("amber-body", `amber-body-${++graphicId}`);
  return art;
}

export function creativePreview(brief, decision, large = false) {
  const visual = decision.visual;
  const figure = text("figure", "", "creative-preview" + (large ? " creative-large" : ""));
  figure.dataset.palette = brief.palette;
  figure.dataset.kind = visual.kind;
  const stage = text("div", "", "creative-stage");
  if (visual.kind === "poster") {
    const words = text("div", "", "poster-type");
    words.append(text("span", brief.brand, "studio-mark"), text("strong", visual.title), text("span", brief.line));
    stage.append(words, text("span", "", "poster-sun"), product(brief));
  } else if (visual.kind === "store") {
    const productPage = text("div", "", "store-ui");
    productPage.append(text("span", brief.brand, "store-header"));
    const layout = text("div", "", "store-layout");
    const art = text("div", "", "store-art");
    art.append(product(brief));
    const detail = text("div", "", "store-detail");
    detail.append(text("strong", visual.title));
    const steps = text("div", "", "store-steps");
    visual.steps.forEach(step => steps.append(text("span", step)));
    detail.append(steps, text("span", "Add to bag", "fake-buy"));
    layout.append(art, detail);
    productPage.append(layout);
    stage.append(productPage);
  } else {
    const frames = text("ol", "", "story-frames");
    visual.steps.forEach((step, index) => {
      const frame = text("li", "");
      const artwork = text("div", "", "frame-art");
      artwork.append(product(brief));
      frame.append(artwork, text("span", String(index + 1).padStart(2, "0") + " / " + step));
      frames.append(frame);
    });
    stage.append(frames);
  }
  figure.append(stage, text("figcaption", `Illustrative ${visual.kind === "store" ? "wireframe" : "concept"} · ${visual.kicker ?? visual.title}`));
  return figure;
}
