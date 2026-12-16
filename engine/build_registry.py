"""Rebuild data/leagues.json from the leagues chosen on the FootyStats account.

Run it after changing the league selection, and at the turn of a season so the
current season ids move on. It is not part of the daily job.
"""
import json
import os
import sys

import footystats

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data", "leagues.json")

# Tier 1 is what UK and Irish punters actually bet on, plus the European
# competitions that carry British and Irish interest. Everything else chosen is
# tier 2: published, but never the lead pick on a page.
TIER1 = {
    "England Premier League", "England Championship", "England EFL League One",
    "England EFL League Two", "England FA Cup", "England League Cup",
    "England National League",
    "Scotland Premiership", "Scotland Championship", "Scotland Scottish Cup",
    "Republic of Ireland Premier Division", "Republic of Ireland FAI Cup",
    "Northern Ireland NIFL Premiership",
    "Europe UEFA Champions League", "Europe UEFA Europa League",
    "Europe UEFA Europa Conference League",
    "International UEFA Euro Championship", "International UEFA Euro Qualifiers",
    "International UEFA Nations League", "International WC Qualification Europe",
    "International International Friendlies",
    "Spain La Liga", "Italy Serie A", "Germany Bundesliga", "France Ligue 1",
}


def main():
    data = footystats.get("league-list", chosen_leagues_only="true")["data"]
    leagues = []
    for lg in data:
        name = lg.get("name", "")
        country = lg.get("country", "")
        seasons = sorted(lg.get("season", []), key=lambda s: s["year"])
        if not seasons:
            continue
        label = ("%s %s" % (country, name)).strip()
        # FootyStats repeats the country inside the league name for most entries.
        display = name if name.startswith(country) else label
        leagues.append({
            "name": display,
            "country": country,
            "tier": 1 if display in TIER1 else 2,
            "current_season_id": seasons[-1]["id"],
            "current_season_year": seasons[-1]["year"],
            "previous_season_id": seasons[-2]["id"] if len(seasons) > 1 else None,
        })
    leagues.sort(key=lambda l: (l["tier"], l["name"]))
    doc = {"count": len(leagues), "leagues": leagues}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    t1 = sum(1 for l in leagues if l["tier"] == 1)
    print("wrote %s: %d leagues, %d tier 1, %d tier 2" % (OUT, len(leagues), t1, len(leagues) - t1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
