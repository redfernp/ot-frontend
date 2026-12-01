// Bookmaker review data. Hand-authored in TypeScript; this is the production
// data store, not a placeholder. WordPress does not have a Bookmaker custom
// post type and there is no plan to add one. Edit reviews here, run a build,
// and the live pages update.
//
// Each entry follows the same shape: verdict, offer terms, safety, markets,
// app, payments, pros/cons and practical FAQs.

import type { Bookmaker } from "@/components/BookmakerReviewPage.astro";

export const bookmakers: Record<string, Bookmaker> = {
  betfred: {
    slug: "betfred",
    brand: "Betfred",
    color: "#092c74",
    offerHref: "/go/betfred/",
    rating: 4.8,
    tagline: "A heritage UK bookmaker with a large free-bet bundle and strong racing credentials.",
    established: "1967",
    license: "UKGC",
    minDeposit: "\u00a310",
    payout: "1 to 5 business days",
    payments: ["Visa", "Mastercard", "PayPal", "Apple Pay", "Bank Transfer", "Skrill", "Neteller", "Paysafecard"],
    bonus: {
      headline: "Bet \u00a310 Get \u00a350 in Free Bets",
      code: "No code",
      cta: "Claim Betfred offer",
      terms: "New customers only. Register, deposit with a Debit Card, and place a first bet of \u00a310+ at Evens (2.0)+ on Sports, to be settled within 7 days, to get \u00a330 in Sports Free Bets and \u00a320 in Bet Builder Free Bets within 24 hours of settlement. 7-day expiry. Eligibility & payment exclusions apply. Full T&Cs apply.18+.",
      wagering: "1x qualifying bet",
      expiry: "7 days",
    },
    pros: [
      "Large headline welcome package split across sports and Bet Builder free bets",
      "Long-established UK brand with strong horse racing coverage",
      "Good mobile app, Cash Out, Bet Builder and live-streaming options",
      "Broad payment support compared with many newer brands",
    ],
    cons: [
      "Debit card deposit requirement for the welcome offer",
      "Free bet tokens expire quickly",
      "Odds are not always as sharp as the market leaders",
    ],
    scores: [
      { label: "Odds quality", value: 4.5 },
      { label: "Market depth", value: 4.8 },
      { label: "Welcome offer", value: 5.0 },
      { label: "Mobile app", value: 4.8 },
      { label: "Customer support", value: 4.7 },
      { label: "Banking", value: 4.9 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>Betfred is the best fit in this list for bettors who want a recognisable UK bookmaker, a chunky free-bet bundle and a familiar racing-first feel. It is not the slickest sportsbook in every area, but it scores well for reliability, horse racing, football promotions and payment choice.</p><p>The welcome offer is attractive, but the 7-day clock matters. If you are unlikely to use several free bet tokens quickly, a smaller but simpler offer may suit you better.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The Oddstips-listed Betfred deal gives &pound;30 in Sports Free Bets and &pound;20 in Bet Builder Free Bets after a qualifying &pound;10+ sports bet at evens or bigger. The Bet Builder slice is useful if you regularly build same-game multiples, but slightly less flexible if you mainly stake singles.</p><p>The key terms are the debit card deposit requirement, the evens minimum odds and the 7-day expiry after the free bets are credited. Credits land within 24 hours of qualifying bet settlement, so plan your stakes once they arrive rather than treating it as one &pound;50 pot.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>Betfred covers the usual UK staples well: football, horse racing, greyhounds, rugby league, rugby union, darts, snooker and cricket. The brand's heritage shows most clearly in racing, where Betfred tends to feel more comfortable than many newer app-led bookmakers.</p><p>Football market depth is strong enough for most Oddstips match previews, with Bet Builder, Cash Out and in-play markets available on major fixtures. Prices should still be checked against Betway, Spreadex and exchanges before taking short odds.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>The Betfred app is practical rather than flashy. It handles mainstream football and racing coupons well, and the in-play area is good enough for regular use. Live streaming is available on selected events, although coverage can vary by sport and meeting.</p><p>For mobile-first bettors, Betfred is a safe middle ground: more established than newer challengers, but not quite as polished as the best app-led brands.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>Betfred is UKGC-licensed and supports a wider range of banking options than several operators in this list. The welcome offer itself has payment exclusions, so check the qualifying deposit method before registering.</p><p>Support is available through the normal online channels, and the brand's long UK high-street history gives it a level of familiarity that newer sites cannot match. As always, complete account verification early to avoid withdrawal delays.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is Betfred safe?",
        a: "Yes. Betfred is a long-established UK bookmaker licensed by the UK Gambling Commission.",
      },
      {
        q: "What is the Betfred welcome offer?",
        a: "The Oddstips-listed offer is Bet \u00a310 Get \u00a350 in Free Bets, split into \u00a330 in Sports Free Bets and \u00a320 in Bet Builder Free Bets.",
      },
      {
        q: "Does Betfred require a bonus code?",
        a: "The offer listed here does not show a code, but always check the promotion panel before depositing because Betfred promotions can change.",
      },
      {
        q: "Who is Betfred best for?",
        a: "Betfred suits racing bettors, football Bet Builder and acca fans, and users who prefer an established UK brand over a new challenger site.",
      },
    ],
    verdict: `Betfred earns a 4.8 because the offer is strong and the underlying sportsbook is reliable. It is especially good for racing fans, Bet Builder players and acca bettors, but the short token expiry means you should only claim it when you are ready to use the free bets. Compare alternatives on our <a href="/free-bets/">free bets page</a> before choosing solely by headline value.`,
  },

  betway: {
    slug: "betway",
    brand: "Betway",
    color: "#111111",
    offerHref: "/go/betway/",
    rating: 4.5,
    tagline: "A polished in-play and football sportsbook with a simple free-bet-token offer.",
    established: "2006",
    license: "UKGC, MGA",
    minDeposit: "\u00a310",
    payout: "1 to 3 business days",
    payments: ["Visa", "Mastercard", "PayPal", "Apple Pay", "Google Pay", "Bank Transfer"],
    bonus: {
      headline: "Bet \u00a310, Get \u00a340 in Free Bets",
      code: "No code",
      cta: "Claim Betway offer",
      terms: "New customers only. Place a min \u00a310 bet at min odds of 2.0. \u00a340 worth of Free Bet Tokens awarded on bet settlement. 4 x \u00a310 each with betting restrictions. 7 day expiry. Debit Card deposits only, exclusions apply. 18+ GambleAware.org. Full Terms apply.",
      wagering: "1x qualifying bet",
      expiry: "7 days",
    },
    pros: [
      "Clear \u00a340 free-bet-token offer after a \u00a310 qualifying bet",
      "Strong football, in-play and esports reputation",
      "Good mobile app performance for everyday betting",
      "Useful recurring promotions for acca and football bettors",
    ],
    cons: [
      "Debit card requirement for the welcome offer",
      "Trustpilot sentiment is weaker than the app-store ratings",
      "Odds can be less competitive outside high-liquidity markets",
    ],
    scores: [
      { label: "Odds quality", value: 4.3 },
      { label: "Market depth", value: 4.6 },
      { label: "Welcome offer", value: 4.7 },
      { label: "Mobile app", value: 4.8 },
      { label: "Customer support", value: 4.1 },
      { label: "Banking", value: 4.3 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>Betway is still a good UK sportsbook in 2026 for football, in-play betting and a clean mobile experience. It is less convincing if your main priority is getting the best price on every niche market.</p><p>Oddstips readers who mainly follow Premier League, Champions League, horse racing and tennis tips will find enough depth. More specialist bettors should compare odds before staking.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The Oddstips-listed Betway offer is Bet &pound;10 and Get &pound;40 in Free Bets, paid as four &pound;10 tokens after the qualifying bet settles. That makes the reward easy to spread across several selections rather than using one larger free bet.</p><p>The main terms to check are the 2.0 minimum odds, debit card deposit requirement and 7-day expiry. If you prefer very low-odds qualifiers or non-card deposits, Betway's welcome offer will feel less flexible.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>Betway has a broad sportsbook with especially visible coverage for football, racing, tennis, cricket, basketball and esports. The brand is often positioned as an in-play and esports-friendly bookmaker, and that matches the feel of the product.</p><p>For football, Bet Builder and in-play markets are the key features. For racing, check whether the specific meeting has the promotions or streaming you want before making it your default bookmaker.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>Betway's app is one of its stronger selling points. It is clean, responsive and built for quick repeat betting, which suits users who place small singles or accas around live fixtures.</p><p>The gap between app-store positivity and Trustpilot negativity is worth noting. The product can feel smooth day to day, but customer service and withdrawal experiences attract complaints from some users. Keep balances sensible and verify early.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>Betway is UKGC-licensed and part of a major international gambling group. It supports mainstream UK payment methods, though the exact qualifying method for the welcome offer is narrower than the full cashier list.</p><p>Support is available online, but our caution is around escalated account or withdrawal cases, where a simple help-centre answer is not always enough. Keep screenshots of promotional terms when claiming any offer.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is Betway legit in the UK?",
        a: "Yes. Betway is licensed for UK customers and has operated as a major sportsbook brand since 2006.",
      },
      {
        q: "What is the Betway welcome offer?",
        a: "The Oddstips-listed offer is Bet \u00a310 and Get \u00a340 in Free Bets, paid as four free bet tokens.",
      },
      {
        q: "Is Betway good for football?",
        a: "Yes. Football is one of Betway's strongest areas, especially for in-play betting, accas and mainstream match markets.",
      },
      {
        q: "What is Betway's biggest weakness?",
        a: "Betway's main weaknesses are inconsistent customer feedback, payment restrictions on promotions and odds that are not always best-in-market.",
      },
    ],
    verdict: `Betway earns a 4.5 because it is a capable football and in-play sportsbook with a decent token-based welcome offer. The product is better than its Trustpilot score suggests, but the complaints are serious enough that Oddstips would not frame Betway as a no-caveats pick. Compare it with Betfred and Spreadex on our <a href="/free-bets/">free bets page</a>.`,
  },

  quinnbet: {
    slug: "quinnbet",
    brand: "QuinnBet",
    color: "#103b7a",
    offerHref: "/go/quinnbet/",
    rating: 4.4,
    tagline: "A racing-leaning UK and Ireland bookmaker with a loss-back style welcome offer.",
    established: "2017",
    license: "UKGC, Gibraltar",
    minDeposit: "\u00a310",
    payout: "Same day to 3 business days",
    payments: ["Visa", "Mastercard", "Apple Pay", "Revolut", "Instant Bank Transfer"],
    bonus: {
      headline: "Up to \u00a325 in Free Bets",
      code: "No code",
      cta: "Claim QuinnBet offer",
      terms: "18+ New UK Customers Only. Bet \u00a310+ on any sportsbook markets at odds of evens (2.00) or greater. No cash out. Get up to \u00a325 back on your first day's losses (from first bet settlement until 23:59) as a Free Bet, valid for 7 days. Min. 3 bets on different events required, with 2 bets being at least 50% of your largest stake. Place at least 1 bet of \u00a310+ at odds 2.00+ to receive a \u00a35 Free Bet, even if your account is up or losses are under \u00a35. T&Cs Apply. Gamble Responsibly.",
      wagering: "No wagering on free bet stake",
      expiry: "7 days",
    },
    pros: [
      "Strong horse racing focus with useful existing-customer promotions",
      "Loss-back offer gives value if the first betting day goes badly",
      "Good Trustpilot score compared with many UK bookmakers",
      "Useful for UK and Irish racing, football and GAA-aware bettors",
    ],
    cons: [
      "Loss-back offer is more complex than bet-and-get free bets",
      "Payment choice is narrower than major UK brands",
      "Betting margins can be higher than sharper rivals",
    ],
    scores: [
      { label: "Odds quality", value: 4.1 },
      { label: "Market depth", value: 4.3 },
      { label: "Welcome offer", value: 4.1 },
      { label: "Mobile app", value: 4.3 },
      { label: "Customer support", value: 4.6 },
      { label: "Banking", value: 4.1 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>QuinnBet is a better fit for racing and promotion hunters than for bettors who want the simplest sign-up offer. Its strengths are clear: horse racing appeal, a busy promotions area and decent customer feedback, balanced by limited banking choice and less competitive margins in some markets.</p><p>If you bet racing most weeks, QuinnBet is worth a look. If you just want a quick football free bet, Betfred or Betway may feel easier.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The QuinnBet welcome offer gives you up to &pound;25 back on your first day's losses as a free bet, valid for 7 days. That is different from a standard bet-and-get offer: you need to understand the loss-back calculation, the minimum number of bets and the stake distribution rule.</p><p>The upside is that QuinnBet also includes a minimum-value route where eligible customers can receive a smaller free bet even if the account finishes up or losses are low. Read the full terms before making your first-day plan.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>QuinnBet covers the main UK sports well, but its clearest identity is racing. UK and Irish racing, Best Odds Guaranteed style promotions and recurring racing offers are the reasons many bettors keep it after the first day.</p><p>Football coverage is solid for major leagues, but Oddstips readers should price-check shorter football picks because the brand is not always the sharpest option on mainstream match odds.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>The QuinnBet app and mobile site are straightforward, with enough in-play depth for regular bettors. It will not feel as feature-rich as Betfred, but the basics are easy to find and the racing areas are prominent.</p><p>User-review scores are healthier than many operators in this category, but complaints still mention verification, payment and bonus misunderstandings. That makes QuinnBet a good example of why the terms need to be read before depositing.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>QuinnBet is licensed for the UK and also has Gibraltar oversight. Payment support is more limited than some larger brands, so check that your preferred method is available before registering.</p><p>Live chat is one of QuinnBet's better support routes, but account checks can still happen. Complete KYC requests quickly and avoid claiming promotions unless you are happy with every condition.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is QuinnBet safe?",
        a: "Yes. QuinnBet operates under UK gambling regulation and is commonly reviewed as a legitimate UK and Ireland sportsbook.",
      },
      {
        q: "How does the QuinnBet welcome offer work?",
        a: "It is a loss-back offer: eligible new customers can get up to \u00a325 of first-day losses back as a free bet, subject to the bet count and stake rules.",
      },
      {
        q: "Is QuinnBet good for horse racing?",
        a: "Yes. Racing is one of QuinnBet's strongest areas, with recurring promotions and UK/Irish racing coverage.",
      },
      {
        q: "What should I watch before signing up?",
        a: "Check the loss-back rules, payment options, minimum odds, three-bet requirement and 7-day free bet expiry.",
      },
    ],
    verdict: `QuinnBet earns a 4.4 because it has a clear niche: racing, UK and Ireland coverage, and ongoing promotions. The welcome offer is useful but not beginner-simple, so it suits bettors who are happy to plan their first day carefully. For easier bet-and-get options, compare the rest of our <a href="/free-bets/">free bets list</a>.`,
  },

  pricedup: {
    slug: "pricedup",
    brand: "Pricedup",
    color: "#F2C300",
    ink: "#111111",
    offerHref: "/go/pricedup/",
    rating: 4.5,
    tagline: "A racing-led UK bookmaker with Best Odds Guaranteed, daily #PricedUpPushes price boosts and a simple bet-and-get offer.",
    established: "2024 (operator Off Course Bookmakers Limited)",
    license: "UKGC (account 1776)",
    minDeposit: "£10",
    payout: "Up to 5 working days",
    payments: ["Visa", "Mastercard", "Apple Pay", "Bank Transfer"],
    bonus: {
      headline: "Bet £20 Get £20 in Free Bets",
      code: "bet20",
      cta: "Claim Pricedup offer",
      terms: "18+. New customers only. Must use promo code bet20. Opt in required. Minimum bet of £20 on any selections. Min odds of evens (2.00). Pre-game only. Free bet awarded upon settlement. Free bet split into 4 x £5 Free Bets. Free bet expiry 24 hours. Other free bet terms apply. Maximum pay-outs apply. GamCare.org.uk | UK only. Full T&Cs apply.",
      wagering: "None on free bet stake",
      expiry: "24 hours",
    },
    pros: [
      "Best Odds Guaranteed on UK and Irish racing, recently introduced for new and existing customers",
      "Daily #PricedUpPushes boosts on racing and football",
      "Simple 100% bet-and-get welcome offer with a clear code",
      "Bet builder and acca boosts for football",
      "iOS and Android apps plus a mobile site",
    ],
    cons: [
      "Free bets expire 24 hours after they are credited",
      "No PayPal or e-wallets for deposits or withdrawals",
      "No phone support",
      "Fewer markets on sports outside racing and football",
    ],
    scores: [
      { label: "Horse racing", value: 4.7 },
      { label: "Odds quality", value: 4.5 },
      { label: "Market depth", value: 4.1 },
      { label: "Welcome offer", value: 4.5 },
      { label: "Mobile app", value: 4.3 },
      { label: "Customer support", value: 3.9 },
      { label: "Banking", value: 4.0 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>Pricedup is a young brand with an old head behind it. The name only dates from 2024, but the operator, Off Course Bookmakers Limited in Hove, has been taking bets for decades, and it shows in how racing sits at the centre of the site.</p><p>Pricedup has recently introduced Best Odds Guaranteed on UK and Irish racing. Put that together with the daily #PricedUpPushes price boosts and it is a great bookmaker to have in your app folder, especially if horse racing is your main bet. If you need PayPal, look elsewhere.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>New customers get &pound;20 in free bets for a &pound;20 qualifying bet, which makes it a straight 100% match. Enter the code <strong>bet20</strong> when you sign up, opt in, then place &pound;20 on anything at evens (2.00) or bigger before the event starts. Once that bet settles, win or lose, four &pound;5 free bets appear in your account.</p><p>The catch is the clock. Those free bets last 24 hours, so claim the offer when you already have a busy day of racing or football lined up. Splitting the reward into four tokens is useful, though: you can spread them across a few selections instead of putting it all on one.</p>`,
      },
      {
        id: "racing",
        title: "Horse racing and Best Odds Guaranteed",
        body: `<p>Racing is where Pricedup is strongest, and it has recently got better. Pricedup now offers Best Odds Guaranteed on UK and Irish racing: take a price on the day of the race, and if the starting price is bigger, you are paid at the bigger odds. Together with the daily #PricedUpPushes boosts, that makes Pricedup a great bookmaker to have, especially for horse racing.</p><p>The Best Odds Guaranteed terms in short:</p><ul><li>UK and Irish racing, singles only, on race winner markets</li><li>Bets placed from 10am UK time on the day of the race</li><li>Each way bets are included</li><li>Not available on boosted selections, free bets, Tote or pari-mutuel bets, extra place races, or derivative markets such as match bets, betting without, specials and each way extra</li><li>If a Rule 4 deduction applies, you are paid at the bigger odds after the deduction</li><li>Maximum extra winnings of &pound;250 per race and &pound;1,000 per day</li><li>Open to new and existing customers</li></ul>`,
      },
      {
        id: "markets",
        title: "Football and other sports",
        body: `<p>Football is the other big pillar, with a bet builder, acca boosts and #PricedUpPushes boosts on popular matches. Beyond racing and football you get tennis, golf, darts, cricket and the other usual sports, but the depth thins out quickly. Pricedup is a specialist rather than a do-everything sportsbook.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>Pricedup has apps for iOS and Android plus a mobile site. They are clean and quick to find your way around, with the boosted prices easy to spot. In-play is there for football and the bigger events, though it is not the strongest part of the product.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>Pricedup is licensed by the UK Gambling Commission (account 1776), so UK rules on age checks, safer gambling tools and complaints apply.</p><p>You can deposit from &pound;10 by Visa, Mastercard, Apple Pay or bank transfer. There is no PayPal or e-wallet option. Withdrawals take up to five working days. As with any UK bookmaker, you may be asked for ID before your first withdrawal, so have your documents ready. Support runs through live chat and email, with no phone line.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is Pricedup a legit bookmaker?",
        a: "Yes. Pricedup is run by Off Course Bookmakers Limited and holds a UK Gambling Commission licence (account 1776).",
      },
      {
        q: "What is the Pricedup promo code?",
        a: "Use bet20 when you register. Bet £20 at evens or bigger before the event starts and you get four £5 free bets once it settles.",
      },
      {
        q: "Does Pricedup offer Best Odds Guaranteed?",
        a: "Yes. Pricedup has recently introduced Best Odds Guaranteed on UK and Irish horse racing singles placed from 10am on race day, for new and existing customers. Extra winnings are capped at £250 per race and £1,000 per day.",
      },
      {
        q: "How long do Pricedup free bets last?",
        a: "24 hours from when they are credited, so use them quickly.",
      },
      {
        q: "Can I use PayPal at Pricedup?",
        a: "No. Deposits and withdrawals use Visa, Mastercard, Apple Pay or bank transfer.",
      },
    ],
    verdict: `Pricedup scores 4.5 thanks to strong racing, newly added Best Odds Guaranteed, daily #PricedUpPushes boosts and a welcome offer that is easy to understand. For horse racing fans it is a great bookmaker to have. The 24-hour free bet expiry and narrow banking hold it back. Compare it with the rest of our <a href="/free-bets/">free bets list</a> before you sign up.`,
  },

  spreadex: {
    slug: "spreadex",
    brand: "Spreadex",
    color: "#003f2e",
    offerHref: "/go/spreadex/",
    rating: 4.7,
    tagline: "A unique fixed-odds and spread-betting operator with a high-value mixed free-bet package.",
    established: "1999",
    license: "UKGC, FCA",
    minDeposit: "\u00a310",
    payout: "Same day to 3 business days",
    payments: ["Visa", "Mastercard", "Apple Pay", "Google Pay", "Bank Transfer"],
    bonus: {
      headline: "Bet \u00a310, Get \u00a360 in Free Bets",
      code: "No code",
      cta: "Claim Spreadex offer",
      terms: "Bet \u00a310 Get \u00a360 in Free Bets. 18+ gambleaware.org. Spread betting losses can exceed deposit. Place a qualifying \u00a310 fixed odds bet at odds of 1/2 or greater and get 3x \u00a310 free fixed odds bets and 6x \u00a35 free spread bets across consecutive days. Free bets expire in 28 days if unused.",
      wagering: "1x qualifying bet",
      expiry: "28 days",
    },
    pros: [
      "Unique fixed-odds, sports spread betting and financial trading mix",
      "Higher-value welcome package than many mainstream sportsbooks",
      "Strong Trustpilot and app-store sentiment",
      "Good for football, racing and bettors curious about spread markets",
    ],
    cons: [
      "Spread betting is riskier because losses can exceed deposit",
      "Sports list is narrower than market-leading sportsbooks",
      "Separate products and apps can feel less simple for beginners",
    ],
    scores: [
      { label: "Odds quality", value: 4.6 },
      { label: "Market depth", value: 4.4 },
      { label: "Welcome offer", value: 4.9 },
      { label: "Mobile app", value: 4.7 },
      { label: "Customer support", value: 4.6 },
      { label: "Banking", value: 4.1 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>Spreadex is the most distinctive bookmaker in this set. It is not just another fixed-odds sportsbook; it combines fixed odds, sports spread betting, casino and financial trading under the same broader brand.</p><p>The important caveat is risk. Spread betting is not the same as a normal fixed-odds bet, and losses can exceed your deposit. Beginners should stick to fixed odds until they understand the spread product.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The Oddstips-listed Spreadex offer gives &pound;60 in mixed free bets after a qualifying &pound;10 fixed-odds bet. Part of the package is fixed odds and part is spread-bet credit, which is why the headline value is higher than many standard bookmakers.</p><p>The 28-day expiry is more generous than the 7-day windows used by several rivals. Still, users should only claim the spread-bet portion if they understand how spread stakes, wins and losses are calculated.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>Spreadex covers key UK sports such as football, horse racing, tennis, cricket and darts, but its sports menu is not as wide as Betfred or NetBet. What it lacks in breadth, it replaces with unique fixed-odds and spread-betting options.</p><p>For Oddstips readers, Spreadex is best used when you want competitive fixed odds plus the option to explore specialist spread markets. It is less ideal if you simply want every niche sport in one coupon.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>Spreadex's sports app reviews well and is cleaner than the desktop experience for many users. In-play betting, Cash Out and streaming are available on selected events, while the dedicated app structure helps separate sports, casino and financial products.</p><p>The separation is helpful once you know the ecosystem, but beginners may prefer a single-app bookmaker until they are comfortable.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>Spreadex operates under gambling and financial regulatory oversight, which reflects its hybrid sports and trading model. That extra complexity is a strength for experienced users and a reason for caution for casual bettors.</p><p>Trustpilot sentiment is unusually positive for a betting brand, with frequent praise for ease of use and quick payouts. Negative reviews still mention eligibility, account holds and offer misunderstandings, so document checks and terms still matter.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is Spreadex safe?",
        a: "Spreadex is regulated in the UK, but sports spread betting has different risk characteristics from fixed odds and losses can exceed deposit.",
      },
      {
        q: "What is the Spreadex welcome offer?",
        a: "The Oddstips-listed offer is Bet \u00a310 and Get \u00a360 in Free Bets, split between fixed-odds and spread-bet credits.",
      },
      {
        q: "Is Spreadex good for beginners?",
        a: "It can be good for fixed-odds betting, but beginners should avoid sports spread betting until they understand how liability works.",
      },
      {
        q: "What makes Spreadex different?",
        a: "It combines fixed-odds sports betting, sports spread betting and financial trading, which is unusual in the UK market.",
      },
    ],
    verdict: `Spreadex earns a 4.7 because it has a genuine point of difference and a strong welcome package. It is a good Oddstips recommendation for experienced bettors who understand risk, but the spread-betting warning needs to stay prominent on every review and offer card. For standard free-bet offers, see the full <a href="/free-bets/">Oddstips free bets comparison</a>.`,
  },

  betwright: {
    slug: "betwright",
    brand: "BetWright",
    color: "#18224a",
    offerHref: "/go/betwright/",
    rating: 3.9,
    tagline: "A newer Playbook-powered UK sportsbook focused on rewards, football and racing.",
    established: "2024",
    license: "UKGC",
    minDeposit: "\u00a31",
    payout: "Minutes to 2 business days",
    payments: ["Visa", "Mastercard", "Maestro", "Apple Pay"],
    bonus: {
      headline: "Bangers N' Cash Rewards",
      code: "Opt in",
      cta: "Sign up to BetWright",
      terms: "Opt into a banger rewards program and track your progress over time. When time is up, claim your rewards with no wagering requirements. 18+ only. GambleAware.org.",
      wagering: "No wagering on rewards",
      expiry: "Claim when time is up",
    },
    pros: [
      "Modern UK sportsbook with a clean Playbook-style interface",
      "Low minimum deposit compared with most mainstream operators",
      "Football and racing are the natural strengths",
      "Rewards structure may suit regular bettors more than bonus hunters",
    ],
    cons: [
      "Newer brand with shorter operating history",
      "Limited payment choice and no broad e-wallet support",
      "Mixed customer-review sentiment around withdrawals and support",
      "No traditional high-value bet-and-get welcome offer",
    ],
    scores: [
      { label: "Odds quality", value: 4.2 },
      { label: "Market depth", value: 4.0 },
      { label: "Welcome offer", value: 3.3 },
      { label: "Mobile app", value: 3.9 },
      { label: "Customer support", value: 3.3 },
      { label: "Banking", value: 3.5 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>BetWright is the challenger brand in this set. The fair Oddstips view is that BetWright has a usable core product, but it is not yet as proven as Betfred, Betway or Spreadex.</p><p>It suits curious bettors who like trying newer books, especially for football and racing. It is less suitable if you want broad banking, a huge welcome bonus or a long track record.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The Oddstips-listed BetWright offer is not a classic bet-and-get welcome bonus. It is a Bangers N' Cash style rewards programme where users opt in, track progress and claim rewards when the promotion period completes.</p><p>That makes the page important for searchers looking for a BetWright bonus code: the useful answer is that the value is opt-in led rather than code-led. Check the live promo page before depositing, because newer brands can change reward mechanics quickly.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>BetWright focuses on core sports rather than trying to beat the biggest bookmakers for total market count. Football and horse racing are the strongest areas, with Bet Builder, Cash Out and racing streams giving it enough substance for everyday betting.</p><p>For Oddstips football tips, BetWright is worth checking when you want an alternative price. For niche sports or very deep live markets, the larger operators still have the edge.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>The app and mobile experience are simple and modern, but app-store and Trustpilot volumes are still low compared with established brands. That makes real-world reliability harder to judge.</p><p>In-play betting is good enough for regular football and racing use, but BetWright is not yet a feature-for-feature rival to Betfred. Treat it as a secondary account rather than your only bookmaker.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>BetWright is licensed by the UK Gambling Commission and operated by Onyx Gaming Limited. That gives it a legitimate regulatory base, but the brand's short history means users should be more cautious with account balances.</p><p>Payment options are limited compared with major UK bookmakers. Complete KYC early, keep promotion screenshots and test a small withdrawal before committing larger stakes.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is BetWright legit?",
        a: "Yes. BetWright is a UKGC-licensed sportsbook, but it is a newer brand and has less long-term track record than major UK operators.",
      },
      {
        q: "Does BetWright have a bonus code?",
        a: "The Oddstips-listed promotion is opt-in rewards led rather than a traditional bonus-code offer.",
      },
      {
        q: "What is BetWright best for?",
        a: "BetWright is best for football, racing and bettors who want to try a newer sportsbook with low minimum deposits.",
      },
      {
        q: "What should I watch with BetWright?",
        a: "Watch payment method limits, verification, promotion rules and the shorter customer-review history.",
      },
    ],
    verdict: `BetWright earns a 3.9 because the sportsbook has promise but the brand is still young. Oddstips should frame it as a secondary option for football and racing bettors, not a main-account recommendation. Bonus hunters may prefer the clearer deals on our <a href="/free-bets/">free bets page</a>.`,
  },

  netbet: {
    slug: "netbet",
    brand: "NetBet",
    color: "#004b9b",
    offerHref: "/go/netbet-50/",
    rating: 4.3,
    tagline: "A broad mid-sized sportsbook with strong payments, good support signals and mixed app feedback.",
    established: "2001",
    license: "UKGC, MGA",
    minDeposit: "\u00a310",
    payout: "1 to 5 business days",
    payments: ["Visa", "Mastercard", "PayPal", "Trustly", "Paysafecard", "Skrill", "Neteller", "Bank Transfer"],
    bonus: {
      headline: "Bet \u00a310, Get \u00a320 in Free Bets",
      code: "No code",
      cta: "Claim NetBet offer",
      terms: "New UK customers only. Activate the welcome offer under Sports Quests before betting. Bet \u00a310+ at minimum odds of 1/1 (2.00), including at least one football selection. Horse Racing excluded. Receive 4 x \u00a35 Free Bets upon settlement and claim. Free Bets valid for 7 days. 18+. Full T&Cs apply.",
      wagering: "1x qualifying bet",
      expiry: "7 days",
    },
    pros: [
      "Broad sports coverage for a mid-sized UK operator",
      "Good payment variety including PayPal and bank options",
      "Positive Trustpilot sentiment compared with many rivals",
      "Separate sports and casino welcome offers, each from a \u00a310 stake",
    ],
    cons: [
      "Sports offer needs a football selection and excludes horse racing",
      "Live streaming is not a clear strength",
      "App feedback is weaker than the sportsbook itself",
      "Free bets arrive as 4 x \u00a35 tokens rather than one larger bet",
    ],
    scores: [
      { label: "Odds quality", value: 4.3 },
      { label: "Market depth", value: 4.5 },
      { label: "Welcome offer", value: 3.9 },
      { label: "Mobile app", value: 3.7 },
      { label: "Customer support", value: 4.5 },
      { label: "Banking", value: 4.7 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>NetBet is a solid mid-table sportsbook rather than a headline-grabbing market leader. It stands out for broad sports coverage, useful payment choice and better customer-review sentiment than many operators, but it is weaker for live streaming and app polish.</p><p>For Oddstips, NetBet is a sensible review page because it gives us a balanced recommendation: good for breadth and banking, less good for users who want the smoothest app or the easiest free bet.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>NetBet has two separate welcome offers for new UK customers, and they cannot be combined.</p><p><strong>Sports: Bet &pound;10, Get &pound;20 in Free Bets.</strong> New UK customers only. Activate the welcome offer under Sports Quests before betting. Bet &pound;10+ at minimum odds of 1/1 (2.00), including at least one football selection. Horse Racing excluded. Receive 4 x &pound;5 Free Bets upon settlement and claim. Free Bets valid for 7 days. 18+. Full T&Cs apply.</p><p><strong>Casino: Bet &pound;10, Get 100 Free Spins.</strong> New UK customers only. Minimum &pound;10 deposit. Opt in via Quests and wager &pound;10+ on any slot. 100 Free Spins on Big Bass Splash, valued at &pound;0.10 per spin. Winnings paid as cash with no wagering requirements. Maximum winnings of &pound;100. 18+. Full T&Cs apply.</p><p>For Oddstips readers the sports offer is the one to take. The football selection rule suits our tips, but the 4 x &pound;5 split and 7-day expiry mean you should plan four smaller bets rather than one big one.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>NetBet is frequently described as covering a wide range of sports, with football, horse racing, tennis, cricket, golf, basketball and darts all relevant to UK users. Some reviews also highlight features such as Bet Maker, stats and acca-style promotions.</p><p>It is a good backup account for market coverage, especially when checking prices against larger brands. The lack of live streaming makes it less attractive as an all-in-one matchday account.</p>`,
      },
      {
        id: "app",
        title: "App and in-play betting",
        body: `<p>The mobile website is generally easier to recommend than the app story. NetBet's platform is clean enough for everyday use, but app quality and Android availability are weaker points.</p><p>In-play betting is usable and supported by match stats, but NetBet is not a dedicated live-streaming hub. Use it for price checks, mainstream markets and bonuses rather than as your only live-betting app.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>NetBet's payment list is one of its strengths. PayPal, Trustly, Paysafecard and card options make it more flexible than many newer UK bookmakers. Public customer-review sentiment is also healthier than most betting brands.</p><p>Check withdrawal fees, limits and verification requirements before larger deposits. The sportsbook is legitimate, but users should still document bonus terms and complete account checks early.</p>`,
      },
    ],
    faqs: [
      {
        q: "Is NetBet safe?",
        a: "Yes. NetBet is a licensed sportsbook and casino brand for UK users, but always verify the current licence and promotion terms before depositing.",
      },
      {
        q: "What is the NetBet welcome offer?",
        a: "New UK customers can bet \u00a310 and get \u00a320 in free bets (4 x \u00a35) on sports, or take a separate casino offer of 100 free spins. The two offers cannot be combined. Full terms are in the offer section above.",
      },
      {
        q: "Is NetBet good for live streaming?",
        a: "No. NetBet is better for sports coverage and payments than for live streaming.",
      },
      {
        q: "Who should choose NetBet?",
        a: "NetBet suits bettors who want a broad sportsbook, good payment choice and a simple \u00a310 bet-and-get sports offer.",
      },
    ],
    verdict: `NetBet earns a 4.3 because it is reliable in the middle of the pack: broad, practical and payment-friendly, but not best in class for app quality or live streaming. The sports offer is a straightforward &pound;10 bet-and-get, though the free bets come as four &pound;5 tokens. Compare it with larger welcome offers on our <a href="/free-bets/">free bets page</a>.`,
  },

  "10bet": {
    slug: "10bet",
    brand: "10Bet",
    color: "#101820",
    offerHref: "/go/10bet/",
    rating: 4.2,
    tagline: "A long-running sportsbook with decent markets, regular boosts and a wagering-led welcome bonus.",
    established: "2003",
    license: "UKGC",
    minDeposit: "\u20ac15",
    payout: "Same day to 3 business days",
    payments: ["Visa", "Mastercard", "PayPal", "Apple Pay", "Bank Transfer", "Skrill", "Neteller"],
    bonus: {
      headline: "Up to \u00a350 Welcome Bonus",
      code: "PLAY10",
      cta: "Claim 10Bet bonus",
      terms: "New customers only. Min deposit \u20ac15, no Skrill/Neteller, use bonus code PLAY10. Bonus amount is 100% of deposit up to \u20ac50. Wager the qualifying deposit and bonus amount 5x within 30 days to convert bonus winnings into real money. Min odds and max stake contribution rules apply. Terms apply. 18+.",
      wagering: "5x deposit + bonus",
      expiry: "30 days",
    },
    pros: [
      "Long-running sportsbook with broad mainstream coverage",
      "Regular boosts and loyalty-style staking rewards",
      "Positive Trustpilot score compared with many competitors",
      "Bet Builder, Cash Out and football-focused promotions",
    ],
    cons: [
      "Welcome bonus has wagering requirements rather than simple free bets",
      "Some app reviews mention bugs and logouts",
      "Live streaming and niche-market depth trail the market leaders",
      "Bonus terms use payment exclusions and a code requirement",
    ],
    scores: [
      { label: "Odds quality", value: 4.2 },
      { label: "Market depth", value: 4.3 },
      { label: "Welcome offer", value: 3.6 },
      { label: "Mobile app", value: 4.0 },
      { label: "Customer support", value: 4.2 },
      { label: "Banking", value: 4.3 },
    ],
    sections: [
      {
        id: "quick-verdict",
        title: "Quick verdict",
        body: `<p>10Bet is a steady sportsbook with a better reputation than many casual bettors realise. Its strengths are long operating history, wide sports coverage, regular boosts and decent customer feedback, while the weaker areas are app consistency and streaming depth.</p><p>It suits users who like football promotions and do not mind a wagering-style welcome bonus. It is less suitable for people who want simple free bet tokens.</p>`,
      },
      {
        id: "offer-analysis",
        title: "Welcome offer analysis",
        body: `<p>The Oddstips-listed 10Bet offer is a 100% match up to &pound;50 using bonus code PLAY10, with a 5x wagering requirement on deposit plus bonus. That is fundamentally different from a free bet: you must clear wagering before bonus winnings become real money.</p><p>This can be worthwhile for users comfortable with rollover terms, but beginners should compare it with Betfred or Betway if they prefer a cleaner bet-and-get route.</p>`,
      },
      {
        id: "markets",
        title: "Sports, odds and features",
        body: `<p>10Bet covers football, racing, tennis, basketball, cricket, darts, boxing and other mainstream sports. It is not the deepest UK bookmaker, but it gives casual and semi-regular bettors enough market variety for most Oddstips selections.</p><p>Football is the easiest use case thanks to Bet Builder, boosts and 2up-style promotions. Horse racing is serviceable, though specialist racing bettors may still prefer Betfred, QuinnBet or Spreadex.</p>`,
      },
      {
        id: "app",
        title: "App and mobile betting",
        body: `<p>The 10Bet app is functional and familiar, but not flawless. Review results show a split between useful day-to-day mobile betting and complaints about bugs, crashes or forced logouts.</p><p>For Oddstips readers, 10Bet is best used as a price-check and promo account rather than your only mobile sportsbook. Keep the app updated and avoid leaving bets until the final seconds of an in-play market.</p>`,
      },
      {
        id: "payments",
        title: "Payments, safety and support",
        body: `<p>10Bet is UKGC-licensed and supports mainstream UK payment methods. The welcome bonus has payment exclusions, so do not deposit via an excluded e-wallet if your aim is to claim the offer.</p><p>Public review scores are healthier than several rivals, especially around support and payments, but verification rules still apply. Complete KYC and read the wagering contribution table before relying on the bonus.</p>`,
      },
    ],
    faqs: [
      {
        q: "What is the 10Bet bonus code?",
        a: "The Oddstips-listed code is PLAY10, used for the up to \u00a350 welcome bonus.",
      },
      {
        q: "Is 10Bet a free bet offer?",
        a: "No. The listed offer is a deposit-match bonus with wagering requirements, not simple free bet tokens.",
      },
      {
        q: "Is 10Bet good for football?",
        a: "Yes. Football promotions, Bet Builder and regular boosts are among 10Bet's stronger features.",
      },
      {
        q: "What is 10Bet's main downside?",
        a: "The welcome bonus is more complex than bet-and-get offers, and some app feedback mentions bugs or logouts.",
      },
    ],
    verdict: `10Bet earns a 4.2 because it is a legitimate, useful sportsbook, but the welcome bonus is not as beginner-friendly as a free-bet-token deal. It is worth reviewing for bonus-code searches, especially because PLAY10 gives the page a clear keyword angle. For simpler offers, compare the rest of our <a href="/free-bets/">free bets page</a>.`,
  },

};

// Lead bookmaker for sitewide offer blocks and tip CTAs (tip pages, coupon
// rows, category sidebar). Offer headline and terms come from its entry above,
// so swapping the lead partner is a one-line change here.
export const featuredBookmaker = bookmakers.betfred;
