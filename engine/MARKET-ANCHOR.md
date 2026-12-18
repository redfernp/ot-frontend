# Market anchor, 16 December 2026

Run from engine/. The fit reads about 1,280 API responses. The ordinary
single-season command remains the historical model benchmark. The anchor
command writes only the requested report. To reproduce the fit and audit:

    python backtest.py --anchor 15050 14968 14943 15209 15053 14954 15031 --cutoff 2026-03-01 --out data/anchor.json
    python compression.py
    python -m unittest test_anchor

The seven 2025/26 competitions were the Premier League, Bundesliga,
Scottish League One and Two, Croatian Prva HNL, French Ligue 2 and Polish
Ekstraklasa. Tier refers to the registry grouping. The feed supplies
historical comparison odds without a verified publication-time snapshot.
Replays may differ if the feed or registry changes.

After 80 matches per competition the walk-forward predictions use only
prior UTC days for the team fit and tempering. We require both quoted
markets in the fit. Within each market we keep complete valid books,
average decimal prices by selection and normalise the reciprocals.
The two log losses per fixture have equal weight. The result Brier score
sums the three squared errors and the total Brier uses one binary error.

The model share is b0 + b1 * clip((10 - books)/7, 0, 1) + b2 * I(tier=2).
Nonnegative coefficients summing to at most one impose monotonicity.
We share the curve across markets and use each group's own count.
The logit blend is normalised within 1X2. A constrained Dixon-Coles fit
matches these probabilities and under 2.5. If rho hits a bound, iterative
proportional fitting reconciles the margins. An absent group retains its
model marginal. With no quotes the calibrated grid passes through unchanged.

The first 726 games fitted the holdout curve. The next 546 evaluated it.
The final coefficients refitted on all 1,272 were zero. There is no
demonstrated gain from deviating from the two market targets. The audit
slope of 1.000 follows from matching them by construction.

Intervals in data/anchor.json are percentile estimates from 1,000 resamples
of 155 UTC match dates with replacement. Boundary estimates can collapse
to zero. They do not prove the true weight is exactly zero. In the coverage
counts each pair is [result, total]. Just 28 totals and no results had
three or fewer books. Thin result weights are extrapolations.
