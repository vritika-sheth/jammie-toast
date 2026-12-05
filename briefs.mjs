export const briefVersion = "2026-12-01";

export const briefs = [
  {
    id: "DR-01", brand: "Alder Hour", industry: "Skincare", palette: "amber",
    product: "Daily wash", line: "A morning ritual, simplified.", icon: "bottle",
    decisions: [
      {
        id: "DR-01-A", category: "Ad creative",
        title: "Show the wash in a morning routine.",
        context: "The current ad opens on ingredients. It takes several frames to see how the wash is used.",
        reasoning: "Opening on one everyday action makes the product’s role easier to understand.",
        visual: { kind: "poster", title: "The first thing.", kicker: "Morning routine / concept A" },
        reference: { choice: "yes", reason: "Keep the ingredient details in the caption. Let the first frame establish where the product belongs." },
      },
      {
        id: "DR-01-B", category: "Product page",
        title: "Place a three-step use guide next to the purchase button.",
        context: "Directions are currently below the ingredients list on mobile.",
        reasoning: "Putting the basic sequence by the purchase decision answers a practical question earlier.",
        visual: { kind: "store", title: "How it fits", steps: ["Wet", "Wash", "Rinse"] },
        reference: { choice: "no", reason: "Keep the purchase block compact. A single usage line in that spot could answer the question with less visual competition." },
      },
      {
        id: "DR-01-C", category: "Creative refresh",
        title: "Cut a quiet, product-only version of the routine ad.",
        context: "The current concept follows one person and ends with a close-up of the bottle.",
        reasoning: "A product-only cut keeps the routine idea and gives the team a different opening to review.",
        visual: { kind: "sequence", title: "Quiet morning", steps: ["Water", "One pump", "Rinse"] },
        reference: { choice: "yes", reason: "Reuse the close-up and change the opening. The two versions can be compared without changing the core message." },
      },
    ],
  },
  {
    id: "DR-02", brand: "Offlayer", industry: "Fashion & carry goods", palette: "ink",
    product: "The Fold Tote", line: "Carry what the day needs.", icon: "tote",
    decisions: [
      {
        id: "DR-02-A", category: "Ad creative",
        title: "Lead with what fits inside the tote.",
        context: "Most launch assets show the tote against a plain background.",
        reasoning: "A visible packing sequence can communicate capacity before the viewer reads the dimensions.",
        visual: { kind: "sequence", title: "Room for the day", steps: ["Laptop", "Layer", "Keys"] },
        reference: { choice: "yes", reason: "Use familiar objects to establish scale and keep the dimensions available in the caption." },
      },
      {
        id: "DR-02-B", category: "Store improvement",
        title: "Show the same tote on a person before the color swatches.",
        context: "The mobile listing leads with color options. The first carried image appears further down.",
        reasoning: "Showing how it sits on a shoulder can help someone judge scale before picking a color.",
        visual: { kind: "store", title: "Fit at a glance", steps: ["Carry", "Scale", "Color"] },
        reference: { choice: "no", reason: "Keep color access near the top for returning shoppers. Add a carried image to the first swipe instead." },
      },
      {
        id: "DR-02-C", category: "Campaign planning",
        title: "Build the next set of creatives around a single commute.",
        context: "The launch set covers work, travel, and weekends in one message.",
        reasoning: "Focusing on one occasion gives each frame a clear job and leaves room for later variations.",
        visual: { kind: "poster", title: "Out the door.", kicker: "Commute / concept A" },
        reference: { choice: "yes", reason: "Use the commute as the first chapter and keep the other occasions for subsequent concepts." },
      },
    ],
  },
  {
    id: "DR-03", brand: "Pale Current", industry: "Food & beverage", palette: "citrus",
    product: "Citrus seltzer", line: "A bright break in the day.", icon: "can",
    decisions: [
      {
        id: "DR-03-A", category: "Creative refresh",
        title: "Open the next ad with the pour rather than the can lineup.",
        context: "The current creative shows every flavor before revealing the drink itself.",
        reasoning: "The sound and movement of the pour can establish the product quickly. The lineup can close the spot.",
        visual: { kind: "sequence", title: "The cold pour", steps: ["Crack", "Pour", "Lineup"] },
        reference: { choice: "yes", reason: "Let the pour establish the experience first. Retain one clean final frame for the flavors and brand." },
      },
      {
        id: "DR-03-B", category: "Product page",
        title: "Add a side-by-side flavor guide to the variety pack.",
        context: "The variety page lists flavor names without describing how they differ.",
        reasoning: "A short flavor note next to each can can help customers choose without inferring taste from packaging.",
        visual: { kind: "store", title: "Meet the flavors", steps: ["Lemon", "Grapefruit", "Yuzu"] },
        reference: { choice: "yes", reason: "Lead with one grounded tasting note per flavor and keep the layout short enough to scan." },
      },
      {
        id: "DR-03-C", category: "Content concept",
        title: "Use an afternoon desk break as the next still-life concept.",
        context: "Recent posts pair the drink with weekend gatherings and meals.",
        reasoning: "An everyday occasion adds a different use context without introducing health or performance claims.",
        visual: { kind: "poster", title: "Take a minute.", kicker: "Desk break / concept A" },
        reference: { choice: "no", reason: "Try a shared afternoon table first if the team wants to keep the social occasion that ties the existing work together." },
      },
    ],
  },
];

export function briefById(id) {
  return briefs.find(brief => brief.id === id) ?? null;
}

export function dailyBrief(date = new Date()) {
  const day = Math.floor(date.getTime() / 86_400_000);
  return briefs[((day % briefs.length) + briefs.length) % briefs.length];
}
