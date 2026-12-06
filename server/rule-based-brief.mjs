import { businessKind } from "./evidence.mjs";
import { jammieExample } from "./jammie-example.mjs";
import { validateBrief } from "./generate-brief.mjs";

const settings = {
  restaurant: { noun: "menu", cta: "Explore the menu", placement: "Beside the homepage menu link", visual: "Film an actual menu item being prepared and served", next: "menu opens" },
  software: { noun: "workflow", cta: "Explore how it works", placement: "Above the first feature section", visual: "Record the relevant step in the real product", next: "feature or demo link clicks" },
  product: { noun: "product", cta: "Explore the product", placement: "Beside the primary product link", visual: "Photograph the actual product from the angle that shows the cited detail", next: "product page clicks" },
  service: { noun: "service", cta: "Explore the service", placement: "Above the service details or contact link", visual: "Show one real step in how the service is delivered", next: "service details clicks" },
  general: { noun: "offer", cta: "Learn more", placement: "Under the primary headline", visual: "Show the actual offer or the relevant part of the published page", next: "primary link clicks" },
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
  const { noun, cta: defaultCTA, placement, visual, next } = settings[businessKind(evidence)];
  const productAction = product && useful.find(item => item.label === "Visible call to action" &&
    item.sourceUrl === product.sourceUrl && (product.sourceUrl !== evidence.sourceUrl ||
      item.text.toLowerCase().includes(product.text.toLowerCase())));
  const heroAction = !product && useful.find(item => item.text === evidence.hero?.cta);
  const cta = (productAction || heroAction)?.text ?? defaultCTA;
  const subject = (product?.text ?? namedOffer ?? evidence.brand).slice(0, 105);
  const proof = benefit ?? description;
  const detail = proof.text;
  const cite = (...items) => [...new Set(items.filter(Boolean).map(item => item.id))];
  const limitations = evidence.sourceMode === "pasted"
    ? "Uses founder-supplied copy. Confirm the wording and destination before publishing."
    : "Uses a limited public reading. Confirm the details, image rights and destination before publishing.";

  const output = {
    advertising: {
      title: "Show " + subject + " in use", evidenceIds: cite(proof, product),
      action: `Make a short social ad for ${subject}. ${visual}, and send viewers to the public source page for that detail.`,
      reasoning: "A demonstration lets viewers see what the cited detail means before deciding whether to click.",
      metric: "Source-page link clicks per ad impression, compared with a brand-introduction ad in the same placement.",
      limitations,
      deliverable: {
        angle: "Show the offer in use through one cited detail.",
        hook: `What does ${subject} look like in use?`,
        headline: `A closer look at ${subject}`,
        copy: `See how ${subject} works in practice. Here’s the detail to look for: ${detail}`,
        cta, visual: `${visual}. Keep that detail in frame long enough for a viewer to identify it.`,
        storyboard: [
          `Open on ${subject} in context with the hook on screen.`,
          `Demonstrate this detail: ${detail}`,
          `Close on ${evidence.brand} and the action “${cta}”.`,
        ],
      },
    },
    website: {
      title: `Bring the ${noun} detail forward`, evidenceIds: cite(proof, siteHeading, product),
      action: `Place the cited detail next to the ${noun} link on the reviewed page. Keep the existing link destination for the test.`,
      reasoning: "Putting the detail at the decision point gives a visitor a concrete reason to take the next step.",
      metric: `Compare ${next} per page session between the existing and revised section.`,
      limitations,
      deliverable: {
        headline: `Explore ${subject}`,
        supportingCopy: detail, cta, placement,
      },
    },
    campaign: {
      title: `Answer a buyer’s first questions about ${subject}`, evidenceIds: cite(description, proof, product),
      action: `Create a three-post series for ${subject}: introduce the offer, explain the cited detail, then show how to explore it. Link each post to the same public page.`,
      reasoning: "The cited wording supports a different job for each post: orientation, product understanding and a concrete next step.",
      metric: "Tag links by post. Compare source-page visits per 1,000 impressions for the three versions.",
      limitations,
      deliverable: {
        concept: `What it is, how it works and where to find it: a closer look at ${subject}.`,
        message: detail,
        variations: [
          { format: "Introduction", hook: `New to ${subject}?`, draft: `Start here. ${description.text} See the details on the public page.`, cta },
          { format: "Detail carousel", hook: `What to look for in the ${noun}`, draft: `Slide 1: show the detail in context. Slide 2: explain it using this source wording: ${detail} Slide 3: show where to find it.`, cta },
          { format: "Short demonstration", hook: `See ${subject} up close`, draft: `${visual}. Show where to find more information, then close with the CTA.`, cta },
        ],
      },
    },
  };
  return validateBrief(output, evidence);
}
