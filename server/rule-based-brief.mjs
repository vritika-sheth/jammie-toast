import { businessKind } from "./evidence.mjs";
import { brandDirections, groundedAngle } from "./brand-directions.mjs";
import { jammieExample } from "./jammie-example.mjs";
import { validateBrief } from "./generate-brief.mjs";

const settings = {
  restaurant: { cta: "Explore the menu", placement: "Beside the homepage menu link", next: "menu opens" },
  software: { cta: "Explore how it works", placement: "Above the first feature section", next: "feature or demo link clicks" },
  product: { cta: "Explore the product", placement: "Beside the primary product link", next: "product page visits" },
  service: { cta: "Explore the service", placement: "Beside the service details or contact link", next: "service details clicks" },
  general: { cta: "Learn more", placement: "Under the primary headline", next: "primary link clicks" },
};

export function ruleBasedBrief(evidence) {
  const preparedExample = jammieExample(evidence);
  if (preparedExample) return validateBrief(preparedExample, evidence);
  const useful = evidence.observations.filter(item =>
    !/ignore (?:previous|all)|system prompt|\bcredentials?\b|\bapi key\b/i.test(item.text));
  const product = useful.find(item => item.label === "Public product name" && item.sourceUrl !== evidence.sourceUrl) ??
    useful.find(item => item.label === "Public product name");
  const related = useful.filter(item => item.sourceUrl && item.sourceUrl !== evidence.sourceUrl);
  const concreteText = /\b(removable|replaceable|migration|repairable|waterproof|modular|adjustable|handmade|included|made from|pockets?|certified|appointments?|integration)\b/i;
  const productCopy = product?.sourceUrl ? useful.find(item => item.sourceUrl === product.sourceUrl &&
    (item.label === "Public product description" || item.label === "Page description" && product.sourceUrl !== evidence.sourceUrl)) ??
    useful.find(item => item.sourceUrl === product.sourceUrl && item.label === "Visible copy" &&
      item.text.toLowerCase().includes(product.text.toLowerCase())) : null;
  const detailFromRelated = related.find(item => item.label === "Visible feature" && concreteText.test(item.text)) ??
    related.find(item => item.label === "Public product description" || item.label === "Visible feature") ??
    related.find(item => item.label === "Visible copy");
  const heroCopy = useful.find(item => item.text === evidence.hero?.copy);
  const offerLabel = evidence.hero?.cta;
  const namedOffer = offerLabel && evidence.hero.headline?.toLowerCase().includes(offerLabel.toLowerCase()) ? offerLabel : null;
  const concreteHome = useful.find(item => /^(Visible copy|Visible feature)$/.test(item.label) &&
    item.sourceUrl === evidence.sourceUrl && concreteText.test(item.text));
  const description = productCopy ?? useful.find(item => item.label === "Public product description") ??
    (namedOffer ? related.find(item => item.label === "Page description") : null) ??
    useful.find(item => /description|supplied public copy/i.test(item.label)) ??
    useful.find(item => item.label === "Visible copy") ?? useful[0] ?? evidence.observations[0];
  const benefit = useful.find(item => item.label === "Founder-supplied main benefit") ??
    (product?.sourceUrl ? useful.find(item => item.sourceUrl === product.sourceUrl && /^(Visible feature|Public product detail)$/.test(item.label)) : null) ??
    productCopy ?? heroCopy ?? (namedOffer ? detailFromRelated : null) ?? concreteHome ?? detailFromRelated;
  const siteHeading = useful.find(item => item.text === evidence.hero?.headline);
  const kind = businessKind(evidence);
  const { cta: defaultCTA, placement, next } = settings[kind];
  const direction = { ...brandDirections[kind], ...groundedAngle(useful) };
  const { visual } = direction;
  const productAction = product && useful.find(item => item.label === "Visible call to action" &&
    item.sourceUrl === product.sourceUrl && (product.sourceUrl !== evidence.sourceUrl ||
      item.text.toLowerCase().includes(product.text.toLowerCase())));
  const heroAction = !product && useful.find(item => item.text === evidence.hero?.cta);
  const cta = (productAction || heroAction)?.text ?? defaultCTA;
  const subject = (product?.text ?? namedOffer ?? evidence.brand).slice(0, 105);
  const proof = direction.proof ?? benefit ?? description;
  const detail = proof.text;
  const webProof = direction.secondary ?? proof;
  const webCTA = direction.webCTA ?? cta;
  const [firstChannel, secondChannel, thirdChannel] = direction.channels;
  const useTitle = (name, text) => name.length <= 45 ? `${text} · ${name}` : text;
  const cite = (...entries) => {
    const citations = new Map();
    for (const [item, note] of entries) if (item && !citations.has(item.id) && citations.size < 3) citations.set(item.id, note);
    return { evidenceIds: [...citations.keys()], evidenceNotes: [...citations.values()] };
  };
  const limitations = evidence.sourceMode === "pasted"
    ? "Uses founder-supplied copy. Confirm the wording and destination before publishing."
    : "Uses a limited public reading. Confirm the details, image rights and destination before publishing.";

  const output = {
    advertising: {
      title: useTitle(subject, direction.ad),
      ...cite([proof, "This detail goes in the middle shot, before the link appears."],
        [product, "Use the name shown here on the end card and as the link destination."]),
      action: `Cut a 9-second ad for ${subject}. ${visual} End on the public page that shows the detail.`,
      reasoning: `A buyer might ask, “${direction.question}” Put the answer in the first two shots and use the source page for the next step.`,
      metric: "Compare source-page visits per 1,000 ad impressions with the existing brand introduction, using the same audience and placement.",
      limitations,
      deliverable: {
        angle: direction.question,
        hook: direction.opening,
        headline: `${subject}, up close.`,
        copy: direction.copy(subject),
        cta, visual,
        storyboard: [
          `0–3 seconds · ${visual}`,
          `3–6 seconds · Pause on the detail and add a short caption using the published wording: ${detail}`,
          `6–9 seconds · Show ${subject} with “${cta}” and the corresponding public page.`,
        ],
      },
    },
    website: {
      title: useTitle(subject, direction.website),
      ...cite([webProof, direction.webCTA ? "This is the service behind the proposed appointment link." : "This is the detail readers should see beside the existing link."],
        [siteHeading, "Use this opening as the baseline when measuring the new line."],
        [product, "This is the product the revised copy directs shoppers to."]),
      action: direction.webAction,
      reasoning: `A visitor might ask, “${direction.webQuestion}” Answer it beside the link they would use next.`,
      metric: direction.webCTA ? "Compare boutique appointment-page visits per fragrance landing-page session between the current and revised layouts."
        : `Compare ${next} per page session between the existing and revised section.`,
      limitations,
      deliverable: {
        headline: direction.website,
        supportingCopy: direction.supportCopy ?? webProof.text, cta: webCTA,
        placement: direction.webCTA ? "Place the link next to the fragrance feature, above the fold on mobile." : placement,
      },
    },
    campaign: {
      title: useTitle(subject, direction.campaign),
      ...cite([proof, "This detail gives the opening placement a single subject."],
        [direction.secondary, "This is the next step the follow-up can send someone to."],
        [product ?? description, "This establishes the offer the series follows across placements."]),
      action: `Build one sequence for ${subject}. Use the first asset to earn attention, the second to help someone decide and the third to point them to a next step already offered on the site.`,
      reasoning: `A buyer might ask, “${direction.campaignQuestion}” Give that question a practical answer across different points in the customer’s journey.`,
      metric: "Tag each destination by placement. Read source-page visits per 1,000 social impressions and per 100 delivered emails separately.",
      limitations,
      deliverable: {
        concept: direction.campaign,
        message: direction.campaignQuestion,
        variations: [
          { format: firstChannel, hook: direction.opening, draft: direction.copy(subject), cta },
          { format: secondChannel, hook: direction.webQuestion, draft: direction.followUp(subject), cta: webCTA },
          { format: thirdChannel, hook: direction.website, draft: `Keep the ${subject} page handy when you’re ready. Open it to check ${direction.webCTA ? "boutique and appointment details" : "the details for yourself"}.`, cta: webCTA },
        ],
      },
    },
  };
  return validateBrief(output, evidence);
}
