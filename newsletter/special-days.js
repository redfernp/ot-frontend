// One-off Daily Shortlists, each approved by Paul for that date only.
// On these days the picks come from the listed matches instead of our usual
// Tier 1 and 2 leagues. Check every fixture is really on (date, kick-off, club
// names) before adding it: our data still had two Tanzanian games on
// 24 Dec 2026, one moved to January and one on no fixture list.
//
// A day with no Tier 1 or 2 football uses Tier 3 by itself (src/lib/dailyEmail.ts),
// so an entry here is only needed to pick a main game or limit the matches.
//
// lead: match_id of the main game. matches: every match_id allowed that day.
export default {
  // Paul, 24 Dec 2026: nothing in our usual leagues, and readers so far are in Africa.
  "2026-12-24": {
    lead: 8787176, // Raja Casablanca v Wydad Casablanca
    matches: [8787176, 8628590, 8670124], // + Olympique Beja v CS Sfaxien, Ceramica Cleopatra v Al Ahly
    leadLabel: "The big one: Casablanca derby",
    subject: "Raja v Wydad: our pick for tonight's derby",
    preview: "Plus a banker from Tunisia and an Al Ahly bet builder.",
    intro: "It&rsquo;s a quiet day in our usual leagues, so today&rsquo;s picks come from Africa: the Casablanca derby, plus games in Tunisia and Egypt. We have fewer stats on these leagues than our usual ones, so keep stakes small.",
  },
  // Paul, 25 Dec 2026: use the smaller leagues. Fixtures confirmed that morning.
  // Left out: Kawkab Marrakech v FUS Rabat (16:00 or 20:00, sources differ) and
  // Singida Black Stars v Kitayosce (one source only).
  "2026-12-25": {
    lead: 8634895, // USM Alger v MC Alger
    matches: [8634895, 8621292, 8628556, 8628658], // + Port City v All Blacks, Stade Tunisien v JS Omrane, CA Bizertin v Sakiet Eddaier
    leadLabel: "The big one: Algiers derby",
    subject: "USM Alger v MC Alger: our pick for today's derby",
    preview: "Plus a banker, a 3-fold acca and a bet builder.",
    intro: "Today&rsquo;s picks come from Africa: the Algiers derby, plus games in Tunisia and Ghana. We have fewer stats on these leagues than our usual ones, so keep stakes small.",
  },
};

// Days the email goes out late: only football and races from these UK times, so
// nothing in it has started. The usual picking rules still apply. Set it before
// drafting; the next day's results use it too. "lead" replaces the usual
// "Yesterday our picks went X from Y" (use {won} and {of}).
export const LATE_DAYS = {
  // Paul, 28 Dec 2026: sending after midday, pick games with a late kick-off.
  // SendFox readers got no email on 27 Dec (held in review, then cancelled).
  "2026-12-28": {
    football: "18:00",
    racing: "15:00",
    lead: "No email from us yesterday, sorry about that, but our best bets went {won} from {of}; they&rsquo;re all at the bottom.",
  },
};

// Matches never to use in the daily email: postponed, moved, or not confirmed.
// Keep old ids here, because the next day's email rebuilds the picks to report them.
export const SKIP_MATCHES = [
  8567074, // Swindon Town v Crawley Town, 1 Jan 2027: off, snow
];

// A short note under the NAP for one day, e.g. a meeting still to be inspected.
export const NAP_NOTES = {
  "2027-01-02": "Ayr still waiting on its 10:00 inspection",
};
