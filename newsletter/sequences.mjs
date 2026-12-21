// Soap opera sequences loaded into SendFox by scripts/sendfox-setup.mjs.
// Copy approved by Paul, 19 December 2026; offer wording removed 21 December.
//
// Rules for every email (Paul, 21 December 2026):
//   - Never link straight to Betfred. Every Betfred link goes to our
//     /betfred-offer/ bridge page (door "betfred").
//   - Never state the Betfred welcome offer or any promotion's figures or
//     terms in an email. Emails name Betfred and its features; the bridge
//     page connects the bookmaker to the offer details and full terms.
//
// Automation emails are fixed text, so anything that changes daily (today's
// pick) is a link to a page that always shows it. Every link is a tracked
// door (newsletter/doors.js).
//
// Markup in `body`: one paragraph per array item. Inside a paragraph:
//   [[door|link text]]   tracked link      **bold**
//   lines starting "- "  bullet list      lines starting "1. " numbered list
//   ">> door|Button text" a button
// `promo: true` marks an email that promotes Betfred (adds #Ad to the footer).

const SITE = "https://www.oddstips.co.uk";

const ALREADY = "Already with Betfred? [[betfred-customer|Tell us here]].";

export const welcome = {
  title: "Welcome sequence",
  trigger: "list",
  emails: [
    {
      delayHours: 0,
      subject: "You're in. Here's how this works",
      preview: "One email every morning, and why we show you our losers",
      promo: true,
      body: [
        "Hi,",
        "Thanks for joining OddsTips.",
        "Here's the deal. Every morning at 08:00 you'll get our best bets for the day: the banker, the acca, a bet builder, and the picks for both teams to score and goals. Short, no padding, straight to the bets.",
        "Today's strongest picks are on our [[banker|Banker Bet of the Day]] page.",
        "One thing you'll notice about us: we publish every tip we've ever given, including the ones that lost. Most tipping sites don't. Tomorrow we'll tell you why we decided to.",
        "OddsTips",
        "P.S. New to Betfred? Every day we match one of our bets to a Betfred offer. [[betfred|See today's Betfred bet]].",
      ],
    },
    {
      delayHours: 24,
      subject: "The tipster with no losers",
      preview: "If a tipster never shows a loser, ask why",
      body: [
        "Hi,",
        "A few years ago a friend of ours paid £30 a month for a football tipster. The results page was all green. Winner, winner, winner.",
        "He lost money for four months straight.",
        "The trick was simple. The losers just never made it onto the results page. Tips went out by text, and only the winners got posted.",
        "That's the reason OddsTips has a public record. Every tip we publish is settled and counted on [[record|Our Record]], win or lose, with the date it was given. You can check any day you like.",
        "It doesn't make us right every time. Nobody is. It just means you can see exactly how we've done before you follow a single tip.",
        "Tomorrow: how to read one of our match pages in under a minute, so you can make your own mind up.",
        "OddsTips",
      ],
    },
    {
      delayHours: 24,
      subject: "Read a match page in 60 seconds",
      preview: "Three things to look at before you place a bet",
      body: [
        "Hi,",
        "Every match we cover gets its own page. Here's how to use one quickly. Open any match from [[football|today's football tips]] and look at three things:",
        "1. **Our best bet** at the top. That's the one bet we'd back on the match, with the reason in one line.\n2. **The stats in brief.** Form, goals, head to head. If the stats and the bet don't agree, you'll see it straight away.\n3. **The bet builder.** Three or four legs that fit together for a bigger price.",
        "That's it. One minute, and you know whether you agree with us.",
        "Tomorrow: the parts of the site most people never find, including the one we use most on a Saturday.",
        "OddsTips",
      ],
    },
    {
      delayHours: 24,
      subject: "The bit of the site nobody finds",
      preview: "Change one setting and see every BTTS pick in the league",
      body: [
        "Hi,",
        "Most people open one match page and leave.",
        "Here's what they miss:",
        "- **League pages with a market picker.** Open the [[epl|English Premier League page]] and switch from match result to BTTS, over 2.5 goals or our best bet. Every match in the week, one tap.\n- **[[banker|Banker Bet of the Day]].** Our strongest single selection, every day.\n- **[[acca|The acca]].** Built from the day's picks, with each leg linked to its match page.",
        "The one we use most on a Saturday is the league page with the picker on BTTS.",
        "Tomorrow we'll tell you which bookie we'd pick if we were opening a new account today, and why.",
        "OddsTips",
      ],
    },
    {
      delayHours: 24,
      subject: "The bookie we'd pick today",
      preview: "And it isn't because of the sign-up offer",
      promo: true,
      body: [
        "Hi,",
        "If we were opening one new betting account today, it would be Betfred. Here's why:",
        "- A decent app with Cash Out and Bet Builder on the big matches.\n- Extras on football accas and on Lucky 15s, the bets most of us place anyway.\n- Best Odds Guaranteed on UK and Irish races.",
        "Every day we match one of our bets to a Betfred offer, and put the bet, the offer and its full terms together on one page.",
        ">> betfred|See today's Betfred bet",
        "From tomorrow it's just the 08:00 email. See you then.",
        "OddsTips",
      ],
    },
  ],
};

export const betfred = {
  title: "Betfred sequence",
  trigger: "tag:betfred",
  emails: [
    {
      delayHours: 1,
      subject: "How our Betfred bet works",
      preview: "One bet a day, matched to an offer, everything on one page",
      promo: true,
      body: [
        "Hi,",
        "You had a look at our Betfred page, so here's how it works.",
        "1. Every day we pick one of our bets that fits a current Betfred offer.\n2. Our Betfred page shows the bet, the reason we like it, and the offer with its full terms, all in one place.\n3. You decide. If it suits you, the button takes you to Betfred.",
        "One tip before you sign up anywhere: read the terms first, especially how you're asked to pay in and the minimum odds. That's what trips most people up.",
        ">> betfred|See today's Betfred bet",
        "Tomorrow: the mistake that costs people more than any sign-up offer is worth.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "The sign-up offer that cost him £200",
      preview: "Picking a bookie on the welcome offer alone",
      body: [
        "Hi,",
        "A reader told us this one. He opened an account purely for the biggest welcome offer he could find, used the free bets, and stayed.",
        "Then came the first Saturday. Accas in the afternoon, racing in between. The app kept logging him out, Cash Out wasn't there when he wanted it, and there was nothing extra on accas or racing. Over a season the missing extras cost him far more than the welcome offer ever gave him.",
        "The welcome offer is one week. The bookie is the next few years.",
        "Tomorrow: the three things worth checking before you pick a bookie, and how Betfred does on each.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "Three things to check before you pick a bookie",
      preview: "None of them is the welcome offer",
      promo: true,
      body: [
        "Hi,",
        "Here's what matters week to week:",
        "1. **The app on a Saturday afternoon.** Betfred's app is practical: Cash Out, Bet Builder and in-play on the big matches, and it handles the football coupons and racing cards well.\n2. **What you get on accas.** Betfred's Acca Flex gives you something back on football accas of five legs or more, whether they all come in or one leg lets you down.\n3. **What you get on racing.** Best Odds Guaranteed on UK and Irish races.",
        "The details and terms for Acca Flex are on [[betfred|our Betfred page]], and our [[review|full Betfred review]] has the scores, the pros and the cons.",
        "Tomorrow: the Lucky 15 extras, which most people don't know are there.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "The Lucky 15 extras most people miss",
      preview: "One winner out of four can still pay well",
      promo: true,
      body: [
        "Hi,",
        "If you ever do a Lucky 15 on the horses, Betfred has two extras worth knowing:",
        "- **Multiply Your Odds.** Pays you more when only one of your selections wins.\n- **Lucky Bonus.** Adds a bonus to your winnings when they all win.",
        "Both cover horse racing and greyhounds. The figures and full terms are on [[betfred|our Betfred page]].",
        "Add Acca Flex on football and Best Odds Guaranteed on the races, and you're getting something extra on the bets most of us place anyway.",
        "Tomorrow: why the weekend is the time to decide.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "Pick your bookie before Saturday",
      preview: "Why the weekend is when this matters",
      promo: true,
      body: [
        "Hi,",
        "Last one on this. If you're betting this weekend anyway, now is the time to choose where.",
        "- Check today's bet and offer on our Betfred page.\n- Try our [[builder|bet builder tips]] on the big matches.\n- Keep the account for Acca Flex, the Lucky 15 extras and Best Odds Guaranteed.",
        ">> betfred|See today's Betfred bet",
        "If it's not for you, no problem. You'll keep getting our tips every morning as normal.",
        "OddsTips",
        ALREADY,
      ],
    },
  ],
};

export const SEQUENCES = [welcome, betfred];

// ---- HTML ---------------------------------------------------------------

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const doorUrl = (door) => `${SITE}/e/${door}/?r={{contact.fields.ref}}`;
const LINK = "color:#092c74;font-weight:700;";

function inline(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[\[([a-z-]+)\|(.+?)\]\]/g, (_, door, label) => `<a href="${doorUrl(door)}" style="${LINK}">${label}</a>`);
}

function block(text) {
  if (text.startsWith(">> ")) {
    const [door, label] = text.slice(3).split("|");
    return `<p style="margin:22px 0;text-align:center;"><a href="${doorUrl(door)}" style="display:inline-block;background:#f2c94c;color:#0f2747;font-weight:800;text-decoration:none;padding:14px 28px;border-radius:999px;">${esc(label)}</a></p>`;
  }
  const lines = text.split("\n");
  if (lines.every((l) => l.startsWith("- "))) {
    return `<ul style="margin:0 0 16px;padding-left:22px;">${lines.map((l) => `<li style="margin:0 0 8px;">${inline(l.slice(2))}</li>`).join("")}</ul>`;
  }
  if (lines.every((l) => /^\d+\. /.test(l))) {
    return `<ol style="margin:0 0 16px;padding-left:22px;">${lines.map((l) => `<li style="margin:0 0 8px;">${inline(l.replace(/^\d+\. /, ""))}</li>`).join("")}</ol>`;
  }
  const small = text.startsWith("Already with Betfred?");
  return `<p style="margin:0 0 16px;${small ? "font-size:13px;color:#4a5568;" : ""}">${inline(text)}</p>`;
}

export function emailHtml(email) {
  const footer = email.promo
    ? "#Ad. 18+ only. Please gamble responsibly: BeGambleAware.org."
    : "18+ only. Please gamble responsibly: BeGambleAware.org.";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f5f9;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#10203d;">
<div style="background:#fff;border-radius:10px;padding:24px 22px;">
${email.body.map(block).join("\n")}
</div>
<p style="margin:16px 4px 0;font-size:12px;line-height:1.5;color:#5a6478;">${footer} If gambling stops being fun, our <a href="${SITE}/safer-gambling/" style="color:#5a6478;">safer gambling page</a> has free support. You're getting this because you signed up for free tips and bookmaker offers at oddstips.co.uk.</p>
</div>
</body></html>`;
}
