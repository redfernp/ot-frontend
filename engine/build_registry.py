"""Rebuild data/leagues.json from the leagues chosen on the FootyStats account.

Run it after changing the league selection, and at the turn of a season so the
current season ids move on. It is not part of the daily job.
"""
import json
import os
import re
import sys
import unicodedata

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


EXCLUDED = {"Congo DR", "DR Congo", "Benin", "Mauritius"}
# Keep these in the season inventory but out of the domestic model.
DEFERRED = {"International", "Africa", "Asia", "South America"}

# Stable feed name -> display name and verified site route. Mexico and
# Uruguay have separate phase pages, so use the country directory.
DOMESTIC_PAGES = {
    "Albania Superliga": ("Albania Superliga",
        "/football/international/albania-superliga/"),
    "Algeria Ligue 1": ("Algeria Ligue 1",
        "/football/algeria/algeria-ligue-1/"),
    "Angola Girabola": ("Angola Girabola",
        "/football/international/angola-girabola/"),
    "Argentina Primera División": ("Argentina Primera Division",
        "/football/argentina/argentina-primera-division/"),
    "Brazil Serie B": ("Brazil Serie B",
        "/football/brazil/brazil-serie-b/"),
    "Bulgaria First League": ("Bulgaria First League",
        "/football/bulgaria/bulgaria-first-league/"),
    "Cameroon Elite One": ("Cameroon Elite One",
        "/football/international/cameroon-elite-one/"),
    "Chile Primera División": ("Chile Primera Division",
        "/football/chile/chile-primera-division/"),
    "China Chinese Super League": ("China Super League",
        "/football/china/china-chinese-super-league/"),
    "Colombia Categoria Primera A": ("Colombia Primera A",
        "/football/colombia/colombia-primera-a/"),
    "Ecuador Primera Categoría Serie A": ("Ecuador Serie A",
        "/football/ecuador/ecuador-campeonato-nacional/"),
    "Egypt Egyptian Premier League": ("Egypt Premier League",
        "/football/egypt/egypt-egyptian-premier-league/"),
    "Ethiopia Ethiopia Premier League": ("Ethiopia Premier League",
        "/football/international/ethiopia-premier-league/"),
    "FYR Macedonia First Football League": ("North Macedonia First League",
        "/football/international/fyr-macedonia-first-football-league/"),
    "Georgia Erovnuli Liga": ("Georgia Erovnuli Liga",
        "/football/international/georgia-erovnuli-liga/"),
    "Ghana Ghana Premier League": ("Ghana Premier League",
        "/football/ghana/ghana-premier-league/"),
    "India Indian Super League": ("India Super League",
        "/football/india/india-indian-super-league/"),
    "Iran Persian Gulf Pro League": ("Iran Persian Gulf Pro League",
        "/football/international/iran-persian-gulf-pro-league/"),
    "Ivory Coast Ivory Coast Ligue 1": ("Ivory Coast Ligue 1",
        "/football/international/ivory-coast-ivory-coast-ligue-1/"),
    "Kenya Kenyan Premier League": ("Kenya Premier League",
        "/football/kenya/kenya-premier-league/"),
    "Malawi Super League": ("Malawi Super League",
        "/football/international/malawi-super-league/"),
    "Mexico Liga MX": ("Mexico Liga MX",
        "/football/mexico/"),
    "Morocco Botola Pro": ("Morocco Botola Pro",
        "/football/morocco/morocco-botola-pro/"),
    "Mozambique Mocambola": ("Mozambique Mocambola",
        "/football/international/mozambique-mocambola/"),
    "Nigeria NPFL": ("Nigeria Premier League",
        "/football/nigeria/nigeria-premier-league/"),
    "Paraguay Division Profesional": ("Paraguay Division Profesional",
        "/football/paraguay/paraguay-division-profesional/"),
    "Peru Primera División": ("Peru Primera Division",
        "/football/peru/peru-primera-division/"),
    "Romania Liga I": ("Romania Liga I",
        "/football/romania/romania-liga-i/"),
    "Rwanda National Soccer League": ("Rwanda Premier League",
        "/football/rwanda/rwanda-national-league/"),
    "Senegal Senegal Premier League": ("Senegal Premier League",
        "/football/senegal/senegal-premier-league/"),
    "South Africa Premier Soccer League": ("South Africa Premier Soccer League",
        "/football/south-africa/south-africa-premier-soccer-league/"),
    "Tanzania Ligi kuu Bara": ("Tanzania Premier League",
        "/football/tanzania/tanzania-ligi-kuu-bara/"),
    "Tunisia Ligue 1": ("Tunisia Ligue 1",
        "/football/tunisia/tunisia-league-1/"),
    "Turkey 1. Lig": ("Turkey 1. Lig",
        "/football/turkey/turkey-1-lig/"),
    "Uganda Uganda Premier League": ("Uganda Premier League",
        "/football/uganda/uganda-uganda-premier-league/"),
    "Uruguay Primera División": ("Uruguay Primera Division",
        "/football/uruguay/"),
    "Zambia Super League": ("Zambia Super League",
        "/football/international/zambia-super-league/"),
    "Zimbabwe Premier Soccer League": ("Zimbabwe Premier Soccer League",
        "/football/international/zimbabwe-premier-soccer-league/"),
}


def slugify(name):
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", text.lower()).strip("-")


def registry(data):
    leagues = []
    for lg in data:
        name, country = lg["name"], lg["country"]
        if country in EXCLUDED:
            continue
        # A calendar season can follow a split season. IDs are not chronological.
        seasons = sorted(lg.get("season", []),
                         key=lambda s: (int(s["year"]) % 10000, int(s["id"])))
        if not seasons:
            continue
        display = name if name.startswith(country) else f"{country} {name}"
        page = DOMESTIC_PAGES.get(name)
        if page:
            display = page[0]
        if country == "FYR Macedonia":
            country = "North Macedonia"
        league = {
            "name": display,
            "slug": slugify(display),
            "country": country,
            "tier": 1 if display in TIER1 else 2,
            "current_season_id": seasons[-1]["id"],
            "current_season_year": seasons[-1]["year"],
            "previous_season_id": seasons[-2]["id"] if len(seasons) > 1 else None,
        }
        if country in DEFERRED:
            league["deferred"] = True
        if page:
            league["page"] = page[1]
        leagues.append(league)
    leagues.sort(key=lambda l: (l["tier"], l["name"]))
    return {"count": len(leagues), "leagues": leagues}


def main():
    data = footystats.get("league-list", chosen_leagues_only="true")["data"]
    doc = registry(data)
    leagues = doc["leagues"]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    t1 = sum(1 for l in leagues if l["tier"] == 1)
    print("wrote %s: %d leagues, %d tier 1, %d tier 2" % (OUT, len(leagues), t1, len(leagues) - t1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
