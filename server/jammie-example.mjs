export function jammieExample(evidence) {
  if (evidence.sourceUrl !== "https://jammie.ai/") return null;
  const offer = evidence.observations.find(({ text }) => /every morning.*ready.to.approve.*ads.*store.*creatives.*nothing ships without your yes/i.test(text));
  const hero = evidence.observations.find(({ text }) => text === "what if doomscrolling made your brand money?");
  const demo = evidence.observations.find(({ text }) => /^see a demo store$/i.test(text));
  if (!offer || !hero || !demo) return null;
  return {
    advertising: {
      title: "Put the approval decision in the first frame",
      evidenceIds: [offer.id, demo.id],
      action: "Turn one approved demo-store draft into a 12-second screen recording for social. Show the ad idea, then the YES and NO choices. Link to the public demo.",
      reasoning: "A viewer can see what arrives ready to review and what they still control before clicking.",
      metric: "Compare public-demo link clicks per 1,000 impressions with a text-only ad in the same placement.",
      limitations: "Capture the public demo and use creative you have permission to show.",
      deliverable: {
        angle: "Show the founder’s decision at the start of the ad.",
        hook: "Your first ad idea is already on the table.",
        headline: "Wake up to work you can review.",
        copy: "Open an ad idea for your store. Read the hook, check the draft and make the call. Jammie prepares the work each morning. You decide what ships.",
        cta: "See a demo store",
        visual: "Start tight on the actual draft and its review choices. Pull back once to show where the draft sits in the workflow.",
        storyboard: [
          "0–4s: Open a real ad draft in the demo store. Highlight the hook.",
          "4–8s: Scroll to YES and NO. Caption: “You decide what ships.”",
          "8–12s: Show the demo store invitation with the same CTA as the destination.",
        ],
      },
    },
    website: {
      title: "Explain the morning routine under the hero",
      evidenceIds: [hero.id, offer.id, demo.id],
      action: "Add one product sentence directly below the current hero headline. Move a link to the existing demo-store path into the same block.",
      reasoning: "The opening question starts a conversation. The next line can tell a brand team what it will actually receive.",
      metric: "Compare demo-store clicks per homepage session with the current hero over split traffic.",
      limitations: "Keep the existing headline as the comparison. Use the confirmed demo destination in both variants.",
      deliverable: {
        headline: "See what your brand could ship tomorrow.",
        supportingCopy: "Get fresh ideas for your ads, store and creative each morning, ready for your review. You decide what goes live.",
        cta: "See a demo store",
        placement: "Use the supporting line and demo link immediately below the existing homepage headline.",
      },
    },
    campaign: {
      title: "Make a week of the work, one decision at a time",
      evidenceIds: [offer.id, demo.id],
      action: "Publish a three-part series from one approved example store. Show an ad on Monday, a store-page change on Wednesday and a creative variation on Friday.",
      reasoning: "The series demonstrates the three jobs named on the site through the same store, so a founder can picture the workflow across a week.",
      metric: "Tag the three links by topic and compare demo-store visits per 1,000 impressions.",
      limitations: "Use the existing demo store or a consenting example brand. Keep before-and-after frames clearly labeled as drafts.",
      deliverable: {
        concept: "Three mornings with one store.",
        message: "One thing to review each morning. Here’s what the work looks like.",
        variations: [
          { format: "Monday / ad", hook: "Morning one: pick the opening line.", draft: "Open the prepared ad. Read the hook next to the product it introduces. Which version would you approve?", cta: "See a demo store" },
          { format: "Wednesday / store", hook: "Morning two: sharpen the first screen.", draft: "Read the current hero beside the proposed line. See exactly what copy changes before you make the call.", cta: "See a demo store" },
          { format: "Friday / creative", hook: "Morning three: take the idea into a new format.", draft: "See one approved message as a still and as a short storyboard. Pick the version that fits your channel.", cta: "See a demo store" },
        ],
      },
    },
  };
}
