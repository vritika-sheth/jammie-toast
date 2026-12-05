import { businessKind } from "./evidence.mjs";
import { validateBrief } from "./generate-brief.mjs";

const settings = {
  restaurant: { noun: "menu", cta: "Explore the menu", placement: "Near the menu or location link", visual: "Lead with one actual menu item or service moment" },
  software: { noun: "workflow", cta: "Explore how it works", placement: "Above the first feature section", visual: "Lead with one actual screen that demonstrates the workflow" },
  product: { noun: "product", cta: "Explore the product", placement: "Beside the product name or primary product link", visual: "Lead with a close-up of the actual product in use" },
  service: { noun: "service", cta: "Explore the service", placement: "Above the service details or contact link", visual: "Show a real step in how the service is delivered" },
  general: { noun: "offer", cta: "Learn more", placement: "Under the primary headline", visual: "Use a real image or demonstration of what the business offers" },
};

export function ruleBasedBrief(evidence) {
  const useful = evidence.observations.filter(item =>
    !/ignore (?:previous|all)|system prompt|\bcredentials?\b|\bapi key\b/i.test(item.text));
  const description = useful.find(item => /description|supplied public copy/i.test(item.label)) ??
    useful.find(item => item.label === "Visible copy") ?? useful[0] ?? evidence.observations[0];
  const benefit = useful.find(item => item.label === "Founder-supplied main benefit") ??
    useful.find(item => item.label === "Visible feature");
  const product = useful.find(item => item.label === "Public product name");
  const { noun, cta, placement, visual } = settings[businessKind(evidence)];
  const subject = product?.text ?? evidence.brand;
  const message = benefit?.text ?? description.text;
  const evidenceIds = [...new Set([description.id, benefit?.id, product?.id].filter(Boolean))];
  const limitations = evidence.sourceMode === "pasted"
    ? "Based on founder-supplied public information. Check the wording and destination before publishing."
    : "Based on limited public copy. Confirm details, assets and the destination before publishing.";

  const output = {
    advertising: {
      title: "Show what " + subject.slice(0, 110) + " offers", evidenceIds,
      action: "Build a short introduction around the cited offer or benefit.",
      reasoning: "Leading with this detail makes the offer concrete before introducing the brand.", limitations,
      deliverable: {
        angle: "Introduce " + subject + " through one specific detail.",
        hook: "Curious about " + subject + "?",
        headline: "Get to know " + subject,
        copy: `${description.text}\n${benefit && benefit.id !== description.id ? benefit.text + "\n" : ""}${cta} and see if it fits what you need.`,
        cta, visual: visual + ". Use the cited wording as the on-screen caption.",
        storyboard: [
          `Show the ${noun} with the opening hook on screen.`,
          `Demonstrate the detail behind “${message}” using an actual example.`,
          `Close on ${evidence.brand} and the action “${cta}”.`,
        ],
      },
    },
    website: {
      title: "Make the " + noun + " easier to understand", evidenceIds,
      action: "Move a clear promise and next step near the first point of discovery.",
      reasoning: "The cited wording gives the visitor a specific reason to keep reading.", limitations,
      deliverable: {
        headline: product ? "Meet " + subject : "Discover " + evidence.brand,
        supportingCopy: message, cta, placement,
      },
    },
    campaign: {
      title: "Three ways to introduce " + subject.slice(0, 115), evidenceIds,
      action: "Use the same supported message across three distinct creative formats.",
      reasoning: "The cited detail connects the formats without making any performance claims.", limitations,
      deliverable: {
        concept: "An introduction, a closer look and a short demonstration of the " + noun + ".",
        message,
        variations: [
          { format: "Intro visual", hook: "Meet " + subject, draft: `${description.text}\nPut a clear next step beside the actual ${noun}.`, cta },
          { format: "Close-up carousel", hook: "A closer look at the " + noun, draft: `Frame 1 introduces ${subject}. Frame 2 illustrates this detail: ${message} Frame 3 gives the next step.`, cta },
          { format: "Short demonstration", hook: "See " + subject + " in action", draft: `${visual}. Caption the example with “${message}”, then close with the CTA.`, cta },
        ],
      },
    },
  };
  return validateBrief(output, evidence);
}
