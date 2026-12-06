const pack = { label: "Product in the example", text: "The Crosstown is a red ripstop daypack from the fictional brand Offlayer.", use: "This is the product shown in every layout." };
const page = { label: "Current hero", text: "Built for wherever.", use: "The opening could describe almost any bag. It gives us a clean baseline for the new copy." };
const use = { label: "Fictional product notes", text: "The front zip pocket holds small items such as keys and a transit card.", use: "The ad can show the pocket taking one everyday annoyance out of the commute." };
const care = { label: "Fictional brand brief", text: "Offlayer wants customers to picture using the same pack for the commute and after work.", use: "The campaign gives those two moments different jobs and keeps the same product throughout." };

const photo = {
  alt: "Red Crosstown daypack with black zips, photographed against blue steel",
  width: 960, height: 640,
  label: "Fictional Offlayer campaign photograph", role: "offer", offerName: "Crosstown",
};

export const studioExample = {
  brand: "Offlayer",
  businessKind: "example",
  sourceMode: "example",
  generationMode: "example",
  sourceUrl: null,
  sources: [],
  images: [photo],
  hero: { headline: page.text, copy: "A red ripstop daypack from Offlayer.", cta: "Shop the Crosstown" },
  discovery: [pack, use, care],
  proposals: [
    {
      id: "advertising", category: "Ad creative", title: "Put the front pocket on the clock",
      action: "Make a nine-second Reel. The first shot is a hand reaching for a transit card as the train arrives. End on the red Crosstown and send the click to its product page.",
      reasoning: "Someone who commutes with a bag knows what it’s like to hold up a queue while digging for a card. The pocket earns its close-up by solving that one problem.",
      metric: "Compare product-page clicks per 1,000 impressions with the same edit opening on the full bag. Keep the audience and placement fixed.",
      limitations: "Film the card coming out of the actual front pocket. Use a doorway or platform you have permission to film in.",
      evidence: [use, pack],
      deliverable: {
        angle: "A pocket demonstration disguised as a tiny race against a train.",
        hook: "Train’s here. Card’s right here.",
        headline: "Beat the doors.",
        copy: "Keys, card, go. The Crosstown puts the things you reach for most in the front zip pocket.",
        cta: "See the Crosstown",
        visual: "Cut to the zip on the sound of the train doors. Keep the bag red and the background blue across the edit.",
        storyboard: [
          "0–3 sec · Open tight on the front zip. The train arrives just out of frame.",
          "3–6 sec · Pull out the transit card in one motion. Let the sound of the zip carry the cut.",
          "6–9 sec · Reveal the red bag from shoulder height. End on the Crosstown product link.",
        ],
      },
    },
    {
      id: "website", category: "Website direction", title: "Give the Crosstown a reason to be red",
      action: "Test a homepage hero that puts the Crosstown in the late-afternoon commute. Pair the campaign photograph with one line about the daypack’s job and a direct product link.",
      reasoning: "A visitor can picture where the bag fits in their day and knows what they’ll see when they tap.",
      metric: "Compare Crosstown product-page visits per homepage session with the current hero using the same traffic split.",
      limitations: "Keep the existing product link, image and placement constant when testing the new wording.",
      evidence: [page, pack, care], currentWording: [page],
      deliverable: {
        headline: "Take the long way home.",
        supportingCopy: "A red ripstop daypack for the commute and whatever comes after.",
        cta: "Meet the Crosstown",
        placement: "Replace the line beside the red Crosstown photo on the homepage. Keep the existing product link.",
      },
    },
    {
      id: "campaign", category: "Campaign strategy", title: "Follow one bag from 8:42 to 6:05",
      action: "Run a commute-to-evening series. Use an Instagram carousel to show how the pocket works, an email to bring product browsers back, and a Story to get people to pick an after-work route.",
      reasoning: "The pocket gives new audiences a practical reason to swipe. The after-work scene gives a shopper who already knows the bag a new reason to go back.",
      metric: "Give each placement its own URL tag. Track product-page visits per 1,000 carousel impressions and per 100 emails delivered. Read Story replies separately.",
      limitations: "Use opted-in recipients for the email. Photograph one actual pack across the series.",
      evidence: [care, use, pack],
      deliverable: {
        concept: "Same bag. Two different days before dinner.",
        message: "A weekday has more than one dress code.",
        variations: [
          { format: "Instagram carousel", hook: "8:42 a.m. Find your card.", draft: "First swipe: the rush to the platform. Second swipe: the card in the front pocket. Last swipe: the Crosstown, doors still open.", cta: "See how it carries" },
          { format: "Email", hook: "6:05 p.m. Take the long way.", draft: "Work’s done. No need to stop at home. Take the same red daypack to the late train, the park or wherever you said you’d meet.", cta: "Revisit the Crosstown" },
          { format: "Story poll", hook: "Which way are you taking home?", draft: "Put the red Crosstown between two route cards. Let people vote “Straight there” or “One more stop.” Reveal the result on the next slide.", cta: "Vote on the route" },
        ],
      },
    },
  ],
};

export function examplePhoto(image) {
  return image === photo ? "./campaign-field.jpg" : null;
}
