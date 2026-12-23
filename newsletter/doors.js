// Tracked email links ("doors"). Each email link points at /e/<door>/?r=<ref>.
// A click adds the door's tag in SendFox, and a tag can start a soap opera
// sequence (see newsletter-plan/EMAIL-PLAN.md). Destinations are fixed here,
// so the tracker can never be used to send people to another site.
//
// tag: SendFox tag name (ids live in sendfox-tags.js, written by
//      scripts/sendfox-setup.mjs). null = count the click, tag nothing.

export const DOORS = {
  "betfred":          { tag: "betfred", to: "/betfred-offer/" },
  // Unbranded offer links in emails ("See today's offer bet"); same page and tag.
  "offer":            { tag: "betfred", to: "/betfred-offer/" },
  "betfred-go":       { tag: "betfred", to: "/go/betfred-email/" },
  "betfred-customer": { tag: "betfred-customer", to: "/email-preferences-saved/" },
  "review":           { tag: "review", to: "/reviews/betfred/" },
  "banker":           { tag: "banker", to: "/banker-bet-of-the-day/" },
  "builder":          { tag: "builder", to: "/bet-builder-tips/" },
  "goals":            { tag: "goals", to: "/football/" },
  "acca":             { tag: "acca", to: "/football-acca-tips/" },
  "football":         { tag: null, to: "/football/" },
  "epl":              { tag: "goals", to: "/football/england/england-premier-league/" },
  "record":           { tag: "record", to: "/our-record/" },
  "racing":           { tag: "racing", to: "/horse-racing-tips/" },
  // "Yes, keep me on" in the re-engagement email. The click itself is what
  // keeps them (scripts/sendfox-clean.mjs), so no tag.
  "keep":             { tag: null, to: "/still-on-the-list/" },
};

// Doors whose tag starts the Betfred sequence. The offer is UK only, so the
// tracker skips these tags for clicks from outside the UK.
export const UK_ONLY_TAGS = new Set(["betfred"]);

// "non-uk" is set at signup and "reengage" by the list cleaning job
// (scripts/sendfox-clean.mjs), not by a door.
export const TAG_NAMES = [...new Set([...Object.values(DOORS).map((d) => d.tag).filter(Boolean), "non-uk", "reengage"])];
