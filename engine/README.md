# OddsTips tip engine: settlement

Reads results back from FootyStats and keeps the public record honest. This is
the half that makes everything else worth publishing: a tip nobody settles is
just an opinion.

## Why it does not go through WordPress

The old path was Bet365 feed, `paul365` plugin, WP posts, snapshot JSON, Astro
build. That path has been off since the June 2026 incident and it put the
weakest machine in the chain (a 2GB Cloudways box shared by nine apps) in the
middle of the tips pipeline. This engine writes JSON straight into the repo, so
a commit is what triggers a Cloudflare Pages build. No WordPress, no cron on
Cloudways, no snapshot lag, and the full history of every tip is in git.

## Layout

    engine/
      footystats.py   API client. Key from the environment only.
      markets.py      Settlement rules. Pure functions, no IO, directly testable.
      store.py        The ledger: one JSON file per publication day.
      settle.py       The job.
      record.py       Aggregates for the public record block.
      data/tips/YYYY-MM-DD.json
      data/record.json

## Running it

The key is never stored in this repo.

    # locally, env file kept outside the repo
    export FOOTYSTATS_ENV_FILE="C:/Users/jpred/Documents/Claude Projects/fnm/everytip/.footystats.env"
    python settle.py --dry-run     # report, write nothing
    python settle.py               # settle what is due

    # in CI
    FOOTYSTATS_API_KEY=${{ secrets.FOOTYSTATS_API_KEY }} python settle.py

Safe to run repeatedly. It only touches tips that are still pending, makes one
API call per match rather than per tip, and writes day files atomically.

## Two decisions worth knowing

**The 150 minute grace period.** A match plus half time and stoppage runs a
shade under two hours, and FootyStats updates results every 20 minutes. Reading
a result too early is how you get phantom voids, so nothing is read until 150
minutes after kickoff. A match that is postponed or abandoned stays `pending`
rather than being marked on a guess; a later run picks it up.

**What counts as a card.** Yellows plus reds as the feed reports them, which
means a player sent off for a second yellow can be counted twice. That is also
how most books price total cards, but it is a convention rather than a fact, so
any card line we publish has to state it on the page.

## Outcomes

`won`, `lost`, `void`, `push`. A whole-number line (over 2.0 goals) pushes on
exactly 2 and stakes nothing. Pushes and voids are excluded from the strike rate
but reported, so the counts reconcile.

Profit is level stakes, 1 unit a tip, decimal prices.

## Markets covered

1x2, double chance, BTTS, goals over/under, half time goals, corners, cards,
correct score, anytime scorer, first scorer.

Own goals are excluded from both scorer markets. First scorer handles stoppage
time correctly (`45+2` sorts after the 45th minute) and settles 0-0 as a loss,
not a void.

## The engine

    build_registry.py   rebuild data/leagues.json from the chosen leagues
    model.py            Dixon-Coles score grid
    match_profile.py    the profile block
    pipeline.py         the daily job
    settle.py           the settlement job

    python pipeline.py --hours 48          price the next 48 hours
    python pipeline.py --league 17146      one season
    python pipeline.py --dry-run           print, write nothing

Every market on a page is read off **one** score grid per match, so the tips
cannot contradict each other. A page can never say under 2.5 and also imply
three goals somewhere else.

### Two picks a match

A **confidence pick** at any price and a **main bet** at 1.50 or better. The
2025/26 backtest found no price threshold that creates an edge, so this is a
product choice, not an optimisation: unrestricted picks read well (about three
winners in four) but 1.26 is not a price anyone places, and clicks are the
business.

### Shrinkage, chosen by sweep not by feel

The first live run produced expected totals from 1.59 to 4.65 against a league
average of 2.73. The mean was right, the spread was not: a few matches were
enough to give a team an extreme rating. That is the same overconfidence the
backtest measured, where 70-80% picks won 44%.

Ridge shrinkage towards the league average, swept over both backtest leagues:

| l2 | EPL 1X2 | EPL over 2.5 | L1 1X2 | L1 over 2.5 |
| --- | --- | --- | --- | --- |
| 0 | 0.6132 | 0.7408 | 0.6201 | 0.7213 |
| 4 | **0.6088** | 0.7200 | 0.6130 | 0.7036 |
| 8 | 0.6113 | 0.7138 | **0.6129** | 0.6995 |
| 16 | 0.6169 | 0.7092 | 0.6147 | **0.6978** |

`DEFAULT_L2 = 4.0`: the Premier League's match result optimum and within noise
of League One's. The goals markets would prefer more shrinkage than the match
result market, which is a known trade-off, not an oversight. Live totals now
span 1.91 to 3.85.

### What the pipeline refuses to do

**No edge claim, anywhere.** The model does not beat the market and two
backtests say so. `model_prob` is stored so calibration can be tracked over
time; it is not an edge and must not be printed as one.

**No bookings line.** Removed from the profile after the backtest showed that
knowing which teams are playing makes card predictions about 3% worse than
using the league average, in two separate leagues.

**No first goal verdict.** The profile shows both teams' percentages without
naming a favourite, because the two numbers come from different sets of matches
and a verdict would imply a comparison they do not support.

**Nothing under 40 completed matches.** Below that the fit is not trustworthy
and the league is skipped rather than published thin.

### Known problem: the confidence picks repeat

On the first live run all six confidence picks were either "under 3.5 goals" or
"over 1.5 goals". That is correct (those genuinely are the most likely outcomes
in most matches) and useless as content. Six pages all leading with the same bet
is not a product.

The fix is editorial rather than technical: lead each match page with the main
bet, and surface the confidence picks as a single daily "most likely" list
across all fixtures instead of one per match. Not yet implemented.

## The old benchmark tips have been cleared

`data/tips` previously held 286 retrospective benchmark tips over every
completed 2026/27 Premier League fixture. They were deleted when the engine went
live so the record starts clean. The baselines they established:

| Baseline | Tips | Strike | ROI |
| --- | --- | --- | --- |
| Favourite on 1X2 | 143 | 46.9% | -13.4% |
| BTTS yes, every match | 143 | 50.3% | -17.8% |

Both are what blind betting into the margin looks like.
