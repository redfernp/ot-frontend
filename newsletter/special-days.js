// One-off Daily Shortlists, each approved by Paul for that date only.
// On these days the picks come from the listed matches instead of our usual
// Tier 1 and 2 leagues. Check every fixture is really on (date, kick-off, club
// names) before adding it: our data still had two Tanzanian games on
// 24 Dec 2026, one moved to January and one on no fixture list.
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
};
