export const groups = {
  idea: { name: "fresh idea", detail: "Give them a creative starting point.", icon: "✦" },
  eyes: { name: "fresh eyes", detail: "Leave a customer's perspective.", icon: "◉" },
  chair: { name: "spare chair", detail: "Offer a little time to help.", icon: "＋" },
};

export const contributions = {
  idea: {
    detail: ["Show a thoughtful product detail.", "One small detail does a lot.", "a close-up of the feature in use", "Compare the moment with and without that detail."],
    story: ["Tell the story behind the brand.", "It started with one small problem.", "an early sketch or first prototype", "Follow the first attempt with the current version."],
    made: ["Show customers how the product is made.", "Here’s what goes into making one.", "the hands or tools behind one step", "Show the raw material, that step, and the finished product."],
    everyday: ["Demonstrate the product in everyday life.", "Here’s where it fits into a real day.", "the product in a familiar everyday setting", "Show the situation, the action, and what happens next."],
    remix: ["Remix an existing creative angle.", "Same product, a different way in.", "one element from a creative you still like", "Keep the idea and change the opening visual or point of view."],
  },
  eyes: {
    used: ["I’d love to see how your product is used.", "Show me how to get started.", "a first-time user’s hands in a single setup", "Show what comes out of the box, the first step, and the result."],
    different: ["I’d love to understand what makes it different.", "Here’s one reason this is different.", "a side-by-side demonstration of the distinction", "Pick a feature people can see and explain when it matters."],
    story: ["I’d love to hear the story behind it.", "Why we decided to make this.", "a picture of the original problem or an early sample", "Tell the story from the customer’s problem to the design decision."],
    process: ["I’d love to see more of your making process.", "A look at the step you never see.", "a small behind-the-scenes step in the workshop", "Show the step in real time and say what you check before it goes out."],
  },
  chair: {
    campaign: ["Brainstorm the next advertising campaign."],
    creative: ["Review a creative idea."],
    store: ["Help think through a store improvement."],
    company: ["Work alongside each other."],
  },
};

export const formats = {
  social: "social post direction",
  reel: "short reel storyboard",
  page: "product-page content idea",
  ad: "advertisement creative angle",
};
export const chairMinutes = [5, 10, 15];
export const defaultCampaign = "breakfast-table";
const campaignCodes = [defaultCampaign, "jammie-toast"];

export function campaignFor(value) {
  return campaignCodes.includes(value) ? value : defaultCampaign;
}

function valid({ kind, option, minutes, id, campaign }) {
  return Object.hasOwn(contributions, kind) && Object.hasOwn(contributions[kind], option) &&
    (kind === "chair" ? chairMinutes.includes(minutes) : minutes === 0) &&
    typeof id === "string" && id.length === 32 && /^[a-f0-9]{32}$/.test(id) &&
    campaignCodes.includes(campaign);
}

export function invitationFragment(invitation) {
  if (!valid(invitation)) throw new Error("Invalid breakfast invitation");
  const { kind, option, minutes, id, campaign } = invitation;
  return `#chair=v1.${kind}.${option}.${minutes}.${id}.${campaign}`;
}

export function readInvitation(fragment) {
  if (typeof fragment !== "string" || fragment.length > 100 || !fragment.startsWith("#chair=")) return null;
  const parts = fragment.slice(7).split(".");
  const [version, kind, option, duration, id, campaign] = parts;
  if (parts.length !== 6 || version !== "v1" || !["0", "5", "10", "15"].includes(duration)) return null;
  const value = { kind, option, minutes: Number(duration), id, campaign };
  return valid(value) ? value : null;
}

export function creativeDirection(kind, option, format) {
  if (!Object.hasOwn(formats, format) || !["idea", "eyes"].includes(kind) ||
      !Object.hasOwn(contributions[kind], option)) return null;
  const [, hook, shot, sequence] = contributions[kind][option];
  switch (format) {
    case "social": return `Open with “${hook}” Use ${shot} as the lead image. ${sequence} End with one question the reader can answer from their own experience.`;
    case "reel": return `Frame 1 (0–3s): put “${hook}” on screen. Frame 2 (3–9s): film ${shot}. Frame 3 (9–15s): ${sequence}`;
    case "page": return `Add a small section titled “${hook}” beside ${shot}. ${sequence} Follow it with one factual caption in the brand’s own words.`;
    case "ad": return `Use ${shot} in the opening shot. Overlay “${hook}” ${sequence} Close with a simple invitation to see the product.`;
  }
}

export const replies = {
  accept: "Thanks for saving me a chair. I’d love to take you up on it. Let’s find a time that works for us both.",
  another: "Thank you for thinking of me. Could we find another time that works for both of us?",
  decline: "Thank you for offering to help. I’ll pass for now, but it meant a lot that you thought of me.",
};
