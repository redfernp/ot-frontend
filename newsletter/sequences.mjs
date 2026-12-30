// Soap opera sequences loaded into SendFox by scripts/sendfox-setup.mjs.
// Copy approved by Paul, 19 December 2026; offer rules applied 21 December.
//
// Offer rules for every email (Paul, 21 December 2026, same as the EveryTip
// newsletter):
//   1. Never link straight to a bookmaker. Offer links go to our bridge page
//      (/betfred-offer/, door "offer"); Betfred's name links to our review.
//   2. Never put a bookmaker's offer next to its name. Offer lines are
//      unbranded hooks; the bridge page names the bookmaker and shows the terms.
//   3. An offer line that states a benefit carries a "Key terms:" line in the
//      email (CAP significant conditions), shown small and grey.
//   4. Emails that name Betfred state no offer figures, and the "Already with
//      Betfred?" link only goes in emails without an offer line.
//
// No offers for now (Paul, 26 December 2026): SendFox does not allow affiliate
// emails, so the welcome emails carry no bookmaker names or offers and the
// Betfred sequence is switched off (`paused`, skipped by sendfox-setup.mjs).
// Do not bring offers back without SendFox's written yes and Paul's.
//
// Automation emails are fixed text, so anything that changes daily (today's
// pick) is a link to a page that always shows it. Every link is a tracked
// door (newsletter/doors.js).
//
// Markup in `body`: one paragraph per array item. Inside a paragraph:
//   [[door|link text]]   tracked link      **bold**
//   [[door:/page/|text]] tracked link to another page on this site
//   lines starting "- "  bullet list      lines starting "1. " numbered list
//   ">> door|Button text" a button         "Key terms: ..." small grey line
// `tipsOnly: true` on a sequence drops "and bookmaker offers" from the footer.
// `promo: true` marks an email that promotes a bookmaker (adds #Ad to the footer).

export const SITE = "https://www.oddstips.co.uk";

export const WELCOME_TERMS =
  "Key terms: New customers only, 18+. Deposit with a debit card and place a first bet of £10+ " +
  "at evens (2.0)+ on sports, settled within 7 days, to get £30 in Sports Free Bets and £20 in " +
  "Bet Builder Free Bets. Free bets expire after 7 days. T&Cs apply.";
const ACCA_TERMS =
  "Key terms: Football accas of 5+ legs at 1/2+ per leg, pre-match or in-play. All win: cash " +
  "bonus from 5% (5 legs) to 100% (20 legs), max £35,000. One leg loses: stake back in cash, " +
  "£0.50 to £10. First qualifying acca of the day only. 18+. T&Cs apply.";
const LUCKY_TERMS =
  "Key terms: Win or each way Lucky 15, 31 or 63 on horse racing or greyhounds, all selections " +
  "must run. Only one wins: paid at 3x (Lucky 15), 4x (Lucky 31) or 5x (Lucky 63) its odds. All " +
  "win: 10%, 20% or 25% bonus on winnings (also Yankee, Canadian, Heinz and virtuals). Paid in " +
  "cash. 18+. T&Cs apply.";

const OFFER_BET = "**Today's offer bet:** one of our picks qualifies for £50 in free bets for new customers when you bet £10. [[offer|See the bet and the offer]].";

const ALREADY = "Already with Betfred? [[betfred-customer|Tell us here]].";

export const welcome = {
  title: "Welcome sequence",
  trigger: "list",
  tipsOnly: true,
  emails: [
    {
      delayHours: 0,
      subject: "You're in. Here's how this works",
      preview: "One email every morning, and why we show you our losers",
      body: [
        "Hi,",
        "Thanks for joining OddsTips.",
        "Here's the deal. Every morning you'll get our best bets for the day: the banker, the acca, a bet builder, and the picks for both teams to score and goals. Short, no padding, straight to the bets.",
        "Today's strongest picks are on our [[banker|Banker Bet of the Day]] page.",
        "One thing you'll notice about us: we publish every tip we've ever given, including the ones that lost. Most tipping sites don't. Tomorrow we'll tell you why we decided to.",
        "OddsTips Team",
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
        "OddsTips Team",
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
        "OddsTips Team",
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
        "Tomorrow: how to get the most out of the morning email.",
        "OddsTips Team",
      ],
    },
    {
      delayHours: 24,
      subject: "How to use the morning email",
      preview: "Three ways to get the most from it",
      body: [
        "Hi,",
        "This is the last of our welcome emails. From tomorrow it's just the Daily Shortlist each morning there's something worth sending.",
        "Three ways to get the most from it:",
        "- **Start with the [[banker|banker]].** It's our strongest pick of the day.\n- **Read the reason, not just the pick.** If you don't agree with it, leave it alone.\n- **Set a budget first.** No bet is a sure thing, and some days the best bet is no bet.",
        "You can check how we're doing any time on [[record|Our Record]], wins and losses.",
        "See you in the morning.",
        "OddsTips Team",
      ],
    },
  ],
};

// International signups (everyone outside the UK and Ireland). Three emails in
// two days, because Paul removes people who haven't opened anything within four
// days of signing up. Tips only. Copy approved by Paul, 30 December 2026.
export const welcomeIntl = {
  title: "Welcome sequence international",
  trigger: "list:international",
  tipsOnly: true,
  emails: [
    {
      delayHours: 0,
      subject: "You're in. Here's how this works",
      preview: "Today's strongest picks are ready for you now",
      body: [
        "Hi,",
        "Thanks for joining OddsTips. Each morning there's something worth sending, you'll get our best bets of the day. Short, and straight to the picks.",
        "Don't wait for the first one: today's strongest picks are on our [[banker|Banker Bet of the Day]] page.",
        "One quick favour: if this email went to spam or promotions, move it to your main inbox so you don't miss tomorrow's tips.",
        "Tomorrow: the tipster who never had a loser.",
        "OddsTips Team",
      ],
    },
    {
      delayHours: 24,
      subject: "The tipster with no losers",
      preview: "If a tipster never shows a loser, ask why",
      body: [
        ...welcome.emails[1].body.slice(0, -2),
        "Tomorrow: where to find tips for leagues all over the world.",
        "OddsTips Team",
      ],
    },
    {
      delayHours: 24,
      subject: "Tips from your part of the world",
      preview: "Which league do you follow most?",
      body: [
        "Hi,",
        "Most people only look at the big English games. We cover far more than that:",
        "- **[[football:/football-1x2-tips/|1X2 tips]]:** tap Europe or Rest of World to see just those matches.\n- **[[banker|Banker Bet of the Day]]:** our strongest picks.\n- **[[acca|The acca]]:** built from the day's picks.",
        "Which league do you follow most? Reply and tell us. We read every one.",
        "We only keep sending to people who open our emails, so look out for the next one.",
        "OddsTips Team",
      ],
    },
  ],
};

export const betfred = {
  title: "Betfred sequence",
  trigger: "tag:betfred",
  paused: true,
  emails: [
    {
      delayHours: 1,
      subject: "How our offer bet works",
      preview: "One bet a day, matched to an offer, everything on one page",
      promo: true,
      body: [
        "Hi,",
        "You had a look at our offer page, so here's how it works.",
        "1. Every day we pick one of our bets that qualifies for a current bookmaker offer.\n2. The page shows the bet, the reason we like it, and the offer with its full terms, all in one place.\n3. You decide. If it suits you, the button takes you on to sign up.",
        "One tip before you sign up anywhere: read the terms first, especially how you're asked to pay in and the minimum odds. That's what trips most people up.",
        ">> offer|See today's offer bet",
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
        "Tomorrow: the three things worth checking before you pick a bookie.",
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
        "1. **The app on a Saturday afternoon.** Cash Out, Bet Builder and in-play on the big matches, and football coupons and racing cards that are quick to use.\n2. **What you get on accas.** Some bookies give you something back on accas, whether they all come in or one leg lets you down.\n3. **What you get on racing.** Look for best odds guaranteed on UK and Irish races.",
        "Our [[review|top-rated bookmaker review]] scores our pick on all three, with the pros and the cons.",
        "Tomorrow: the Lucky 15 extras, which most people don't know are there.",
        "OddsTips",
        "P.S. **An acca offer we rate:** a cash bonus of up to 100% when every leg of a 5+ leg football acca wins, and your stake back in cash if one leg loses. [[offer|See the offer]].",
        ACCA_TERMS,
      ],
    },
    {
      delayHours: 24,
      subject: "The Lucky 15 extras most people miss",
      preview: "One winner out of four can still pay well",
      promo: true,
      body: [
        "Hi,",
        "If you ever do a Lucky 15 on the horses, one bookie we rate has two extras worth knowing:",
        "- **Only one winner?** That winner is paid at 3x its odds (4x on a Lucky 31, 5x on a Lucky 63), in cash.\n- **All four win?** You get a 10% cash bonus on the winnings (20% on a Lucky 31, 25% on a Lucky 63).",
        "Both work win or each way, on horse racing and greyhounds. All selections have to run.",
        ">> offer|See the Lucky 15 offers",
        LUCKY_TERMS,
        "Tomorrow: why the weekend is the time to decide.",
        "OddsTips",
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
        OFFER_BET,
        WELCOME_TERMS,
        "And whichever bookie you use, try our [[builder|bet builder tips]] on the big matches.",
        "If it's not for you, no problem. You'll keep getting our tips every morning as normal.",
        "OddsTips",
      ],
    },
  ],
};

// One email to subscribers who have stopped opening (scripts/sendfox-clean.mjs
// adds the `reengage` tag). Opening it or clicking the button keeps them on;
// no reply in 7 days and the cleaning job removes them.
export const reengage = {
  title: "Re-engagement",
  trigger: "tag:reengage",
  tipsOnly: true,
  emails: [
    {
      delayHours: 0,
      subject: "Still want your daily tips?",
      preview: "One click keeps you on the list",
      body: [
        "Hi,",
        "You haven't opened the Daily Shortlist for a while, so we wanted to check before we stop sending it.",
        "We only send it to people who read it. If you'd still like our best football and racing bets each morning, click the button and you'll stay on the list.",
        ">> keep|Yes, keep me on",
        "If we don't hear from you in the next 7 days, we'll take you off the list. You can sign up again any time at oddstips.co.uk.",
        "OddsTips Team",
      ],
    },
  ],
};

export const SEQUENCES = [welcome, welcomeIntl, betfred, reengage];

// ---- HTML ---------------------------------------------------------------

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const doorUrl = (door, page) => `${SITE}/e/${door}/?r={{contact.fields.ref}}${page ? `&amp;p=${page}` : ""}`;
const LINK = "color:#092c74;font-weight:700;";

function inline(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[\[([a-z-]+)(?::(\/[a-z0-9/-]+\/))?\|(.+?)\]\]/g, (_, door, page, label) => `<a href="${doorUrl(door, page)}" style="${LINK}">${label}</a>`);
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

// Email header: gold "OT" badge and white text on navy, in HTML and CSS rather
// than an image so it shows with images off. No link: mail apps colour link text.
export const HEADER = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0b1f3f;border-radius:10px 10px 0 0;">
<tr><td style="padding:16px 22px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#d8ad55;border-radius:8px;width:40px;height:40px;text-align:center;vertical-align:middle;font:800 17px/40px Arial,Helvetica,sans-serif;color:#0b1f3f;letter-spacing:0.5px;">OT</td>
<td style="padding-left:12px;font:800 22px/1 Arial,Helvetica,sans-serif;color:#ffffff;letter-spacing:-0.2px;">OddsTips</td>
</tr></table>
</td>
<td align="right" style="padding:16px 22px;font:700 12px/1.3 Arial,Helvetica,sans-serif;color:#ffffff;text-transform:uppercase;letter-spacing:0.8px;">Free football tips</td></tr>
</table>`;

export function emailHtml(email, { tipsOnly = false } = {}) {
  return emailShell(email.body.map(block).join("\n"), { promo: email.promo, tipsOnly, unsubscribe: true });
}

/** The page around an email body: header, white card, footer. `preheader` is
 *  hidden text some mail apps show as the preview when none is set. */
/** Masthead for an email with its own name, e.g. the daily email: the OT badge,
 *  "OddsTips" with the email's name under it in gold, and the date on the right. */
export function masthead({ name, right = "", rightSub = "" }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0b1f3f;border-radius:10px 10px 0 0;">
<tr><td style="padding:18px 22px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#d8ad55;border-radius:9px;width:46px;height:46px;text-align:center;vertical-align:middle;font:800 19px/46px Arial,Helvetica,sans-serif;color:#0b1f3f;letter-spacing:0.5px;">OT</td>
<td style="padding-left:13px;vertical-align:middle;">
<div style="font:800 23px/1.05 Arial,Helvetica,sans-serif;color:#ffffff;letter-spacing:-0.2px;">OddsTips</div>
<div style="font:800 12px/1.2 Arial,Helvetica,sans-serif;color:#f2c94c;text-transform:uppercase;letter-spacing:1.6px;padding-top:5px;">${esc(name)}</div>
</td></tr></table>
</td>
<td align="right" style="padding:18px 22px;vertical-align:middle;">
<div style="font:700 14px/1.2 Arial,Helvetica,sans-serif;color:#ffffff;">${esc(right)}</div>
${rightSub ? `<div style="font:400 12px/1.3 Arial,Helvetica,sans-serif;color:#a9c1e0;padding-top:3px;">${esc(rightSub)}</div>` : ""}
</td></tr>
</table>`;
}

export function emailShell(bodyHtml, { promo = false, preheader = "", title = "", header = HEADER, unsubscribe = false, tipsOnly = false } = {}) {
  const footer = promo
    ? "#Ad. 18+ only. Please gamble responsibly: BeGambleAware.org."
    : "18+ only. Please gamble responsibly: BeGambleAware.org.";
  const head = title ? `<title>${esc(title)}</title><meta name="robots" content="noindex,nofollow">` : "";
  const pre = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head>
<body style="margin:0;padding:0;background:#f3f5f9;">
${pre}<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#10203d;">
${header}
<div style="background:#fff;border-radius:0 0 10px 10px;border-top:3px solid #d8ad55;padding:24px 22px;">
${bodyHtml}
</div>
<p style="margin:16px 4px 0;font-size:12px;line-height:1.5;color:#5a6478;">${footer} If gambling stops being fun, our <a href="${SITE}/safer-gambling/" style="color:#5a6478;">safer gambling page</a> has free support. You're getting this because you signed up for ${tipsOnly ? "free tips" : "free tips and bookmaker offers"} at oddstips.co.uk.${unsubscribe ? ' <a href="{{unsubscribe_url}}" style="color:#5a6478;">Unsubscribe</a>.' : ""}</p>
</div>
</body></html>`;
}
