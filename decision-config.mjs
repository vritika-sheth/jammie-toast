// Set to an organizer-confirmed HTTPS waitlist link. Blank uses the Jammie.ai homepage.
export const officialWaitlist = "";

export function getJammieDestination(value = officialWaitlist) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return { url: url.href, fallback: false };
  } catch {}
  return { url: "https://jammie.ai/", fallback: true };
}
