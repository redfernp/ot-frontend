// Soap opera sequences loaded into SendFox by scripts/sendfox-setup.mjs.
// Copy approved by Paul, 19 December 2026 (newsletter-plan/SEQUENCES-DRAFT.md).
//
// Automation emails are fixed text, so anything that changes daily (today's
// pick) is a link to a page that always shows it: the /betfred-offer/ bridge
// page or the tips pages. Every link is a tracked door (newsletter/doors.js).
//
// Markup in `body`: one paragraph per array item. Inside a paragraph:
//   [[door|link text]]   tracked link      **bold**
//   lines starting "- "  bullet list      lines starting "1. " numbered list
//   ">> door|Button text" a button

const SITE = "https://www.oddstips.co.uk";

const BETFRED_TERMS =
  "New customers only. Register, deposit with a Debit Card, and place a first bet of £10+ at " +
  "Evens (2.0)+ on Sports, to be settled within 7 days, to get £30 in Sports Free Bets and £20 " +
  "in Bet Builder Free Bets within 24 hours of settlement. 7-day expiry. Eligibility & payment " +
  "exclusions apply. Full T&Cs apply. 18+.";

const ALREADY = "Already with Betfred? [[betfred-customer|Tell us here]].";

export const welcome = {
  title: "Welcome sequence",
  trigger: "list",
  emails: [
    {
      delayHours: 0,
      subject: "You're in. Here's how this works",
      preview: "One email every morning, and why we show you our losers",
      offer: true,
      body: [
        "Hi,",
        "Thanks for joining OddsTips.",
        "Here's the deal. Every morning at 08:00 you'll get our best bets for the day: the banker, the acca, a bet builder, and the picks for both teams to score and goals. Short, no padding, straight to the bets.",
        "Today's strongest picks are on our [[banker|Banker Bet of the Day]] page.",
        "One thing you'll notice about us: we publish every tip we've ever given, including the ones that lost. Most tipping sites don't. Tomorrow we'll tell you why we decided to.",
        "OddsTips",
        "P.S. New to Betfred? Betfred's welcome offer gives you £50 in free bets when you bet £10 at evens or bigger, and we match one of our bets to it every day. [[betfred|See today's Betfred bet]]. Key terms: " + BETFRED_TERMS,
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
        "Tomorrow we'll send you the one offer we'd take if we were opening a new account today, and why.",
        "OddsTips",
      ],
    },
    {
      delayHours: 24,
      subject: "The offer we'd take today",
      preview: "£50 in free bets, and the terms that actually matter",
      offer: true,
      body: [
        "Hi,",
        "If we were opening one new betting account today, it would be Betfred. Here's why:",
        "- £50 in free bets when you bet £10 at evens or bigger. (Full terms below.)\n- Acca Flex on football accas of five legs or more: a cash bonus if they all win, and your stake back in cash (£0.50 to £10) if one leg lets you down. First qualifying acca of the day.\n- A decent app with Cash Out and Bet Builder.",
        "The terms that matter: you need to deposit with a debit card, your first bet must be at evens (2.0) or bigger, and the free bets expire after 7 days. So use them on a weekend when you're already planning to bet.",
        "We match one of our bets at evens or bigger to the offer every day.",
        ">> betfred|See today's Betfred bet",
        "Key terms: " + BETFRED_TERMS,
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
      subject: "Your Betfred offer, step by step",
      preview: "Four steps, and the one that trips people up",
      offer: true,
      body: [
        "Hi,",
        "You had a look at the Betfred offer, so here's exactly how to claim it.",
        "1. Register a new Betfred account.\n2. Deposit with a **debit card**. This is the one that trips people up: other payment methods don't qualify.\n3. Place a first bet of £10 or more at **evens (2.0) or bigger** on sports.\n4. Once it settles, Betfred adds £30 in Sports Free Bets and £20 in Bet Builder Free Bets within 24 hours. You've got 7 days to use them.",
        "We pick a bet at evens or bigger for this every day.",
        ">> betfred|See today's Betfred bet",
        "Key terms: " + BETFRED_TERMS,
        "Tomorrow: the mistake that costs people more than any welcome offer is worth.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "The £50 that cost him £200",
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
      body: [
        "Hi,",
        "Here's what matters week to week:",
        "1. **The app on a Saturday afternoon.** Betfred's app is practical: Cash Out, Bet Builder and in-play on the big matches, and it handles the football coupons and racing cards well.\n2. **What you get on accas.** Betfred's Acca Flex pays a cash bonus when a five-leg-plus football acca comes in, and gives your stake back in cash (£0.50 to £10) if one leg loses. First qualifying acca each day.\n3. **What you get on racing.** Best Odds Guaranteed on UK and Irish races from 08:00 on race day.",
        "Our [[review|full Betfred review]] has the scores, the pros and the cons.",
        "Tomorrow: the Lucky 15 extras, which most people don't know are there.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "The Lucky 15 extras most people miss",
      preview: "One winner out of four can still pay well",
      body: [
        "Hi,",
        "If you ever do a Lucky 15 on the horses, Betfred has two extras worth knowing:",
        "- **Multiply Your Odds.** All four run and only one wins? Betfred pays that winner at 3x the odds (4x on a Lucky 31, 5x on a Lucky 63), in cash.\n- **Lucky Bonus.** All four win? You get a 10% cash bonus on the winnings (20% on a Lucky 31, 25% on a Lucky 63).",
        "Both work win or each way, on horse racing and greyhounds. All selections have to run.",
        "Add Acca Flex on football and Best Odds Guaranteed on the races, and you're getting something extra on the bets most of us place anyway.",
        "Tomorrow: the welcome offer one last time, and when it's worth using.",
        "OddsTips",
        ALREADY,
      ],
    },
    {
      delayHours: 24,
      subject: "Use it this weekend",
      preview: "£50 in free bets, 7 days to use them",
      offer: true,
      body: [
        "Hi,",
        "Last one on this. If you're betting this weekend anyway, this is when the Betfred offer works best, because the free bets only last 7 days.",
        "- Bet £10 at evens or bigger, get £30 in Sports Free Bets and £20 in Bet Builder Free Bets.\n- Use the Bet Builder free bets on our [[builder|bet builder tips]].\n- Keep the account for Acca Flex, the Lucky 15 extras and Best Odds Guaranteed.",
        ">> betfred|See today's Betfred bet",
        "Key terms: " + BETFRED_TERMS,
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
  const small = text.startsWith("Key terms:") || text.startsWith("Already with Betfred?");
  return `<p style="margin:0 0 16px;${small ? "font-size:13px;color:#4a5568;" : ""}">${inline(text)}</p>`;
}

export function emailHtml(email) {
  const footer = email.offer
    ? "#Ad. 18+ only. New customers only for welcome offers. Please gamble responsibly: BeGambleAware.org."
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
