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

# In display order. Include WP-only leagues as well as FootyStats names.
# Category slugs identify the competition, never a whole country directory.
TIER1 = {
    "England Premier League": "england-premier-league",
    "England Championship": "england-championship",
    "Scotland Premiership": "scotland-premiership",
    "Spain La Liga": "spain-primera-liga spain-la-liga",
    "Italy Serie A": "italy-serie-a",
    "Germany Bundesliga": "germany-bundesliga-i germany-bundesliga",
    "France Ligue 1": "france-ligue-1",
    "Netherlands Eredivisie": "holland-eredivisie netherlands-eredivisie",
    "Europe UEFA Champions League": "uefa-champions-league uefa-champions-league-qualifying",
    "Europe UEFA Europa League": "uefa-europa-league uefa-europa-league-qualifying",
    "Europe UEFA Europa Conference League": ("uefa-europa-conference-league uefa-conference-league "
                                           "uefa-europa-conference-league-qualifying uefa-conference-league-qualifying"),
    "Portugal Liga NOS": "portugal-primeira-liga portugal-liga-nos",
    "England EFL League One": "england-league-1 england-efl-league-one",
    "England EFL League Two": "england-league-2 england-efl-league-two",
    "England National League": "england-national-league",
    "England FA Cup": "england-fa-cup",
    "England League Cup": "england-efl-cup england-league-cup",
    "Scotland Championship": "scotland-championship",
    "Scotland Scottish Cup": "scotland-fa-cup scotland-scottish-cup",
    "Republic of Ireland Premier Division": "league-of-ireland-premier-division ireland-premier-division",
    "Republic of Ireland FAI Cup": "republic-of-ireland-cup ireland-fai-cup",
    "Northern Ireland NIFL Premiership": "northern-ireland-premier northern-ireland-nifl-premiership",
    "Wales Welsh Premier League": "wales-premier-league wales-cymru-premier",
    "International UEFA Euro Championship": "uefa-euro-championship european-championship euros",
    "International UEFA Euro Qualifiers": "uefa-euro-qualifiers european-championship-qualifying",
    "International UEFA Nations League": ("uefa-nations-league uefa-nations-league-a uefa-nations-league-b "
                                        "uefa-nations-league-c uefa-nations-league-d"),
    "International WC Qualification Europe": "europe-world-cup-qualifying",
}

TIER2 = {
    "Belgium Pro League": "belgium-first-division-a belgium-pro-league",
    "Turkey S\u00fcper Lig": "turkey-super-lig",
    "Greece Super League": "greece-super-league",
    "Switzerland Super League": "switzerland-super-league",
    "Austria Bundesliga": "austria-bundesliga",
    "Denmark Superliga": "denmark-superliga denmark-superligaen",
    "Norway Eliteserien": "norway-eliteserien",
    "Sweden Allsvenskan": "sweden-allsvenskan",
    "Poland Ekstraklasa": "poland-ekstraklasa",
    "Czech Republic First League": "czech-republic-first-league",
    "Croatia Prva HNL": "croatia-1-hnl croatia-prva-hnl",
    "Serbia SuperLiga": "serbia-superliga serbia-super-liga",
    "Ukraine Ukrainian Premier League": "ukraine-ukrainian-premier-league ukraine-vyscha-liga",
    "Spain Segunda Divisi\u00f3n": "spain-segunda spain-segunda-division",
    "Italy Serie B": "italy-serie-b",
    "Germany 2. Bundesliga": "germany-bundesliga-ii germany-2-bundesliga",
    "France Ligue 2": "france-ligue-2",
    "Scotland League One": "scotland-league-one",
    "Scotland League Two": "scotland-league-two",
    "England FA Women's Super League": "england-fa-womens-super-league england-wsl fa-wsl",
    "USA MLS": "usa-mls",
    "Saudi Arabia Professional League": "saudi-arabia-professional-league saudi-arabia-premier-league",
    "Brazil Serie A": "brazil-serie-a",
}

# Mixed competitions need a fixture-level decision. Non-European games
# and all unmapped competitions remain in the match list at tier 3.
MIXED = {
    "International World Cup": "world-cup fifa-world-cup",
    "International FIFA World Cup 2018 Russia": "",
    "International FIFA World Cup 2022 Qatar": "",
    "International International Friendlies": "international-match international-friendlies europe-friendlies friendlies",
    "International WC Qualification Intercontinental Playoffs": "world-cup-qualifying world-cup-intercontinental-play-offs",
}
EUROPEAN_TEAMS = {
    "albania", "andorra", "armenia", "austria", "azerbaijan", "belarus", "belgium",
    "bosnia and herzegovina", "bosnia & herzegovina", "bosnia-herzegovina", "bulgaria",
    "croatia", "cyprus", "czech republic", "czechia", "denmark", "england", "estonia",
    "faroe islands", "finland", "france", "georgia", "germany", "gibraltar", "greece",
    "hungary", "iceland", "ireland", "israel", "italy", "kazakhstan", "kosovo", "latvia",
    "liechtenstein", "lithuania", "luxembourg", "malta", "moldova", "montenegro",
    "netherlands", "north macedonia", "fyr macedonia", "northern ireland", "norway",
    "poland", "portugal", "republic of ireland", "romania", "russia", "san marino",
    "scotland", "serbia", "slovakia", "slovenia", "spain", "sweden", "switzerland",
    "turkey", "t\u00fcrkiye", "ukraine", "wales",
}


def tier_for(name, home="", away=""):
    if name in MIXED:
        return 1 if any(t.strip().lower() in EUROPEAN_TEAMS for t in (home, away)) else 3
    return 1 if name in TIER1 else 2 if name in TIER2 else 3


def tier_rules():
    return [{"name": name, "categories": slugs.split(), "tier": tier_for(name),
             "checkTeams": name in MIXED}
            for name, slugs in {**TIER1, **MIXED, **TIER2}.items()]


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
            "tier": tier_for(display),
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
    return {"count": len(leagues), "leagues": leagues,
            "tierRules": tier_rules(), "europeanTeams": sorted(EUROPEAN_TEAMS)}


def main():
    data = footystats.get("league-list", chosen_leagues_only="true")["data"]
    doc = registry(data)
    leagues = doc["leagues"]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    counts = [sum(lg["tier"] == tier for lg in leagues) for tier in (1, 2, 3)]
    print(f"wrote {OUT}: {len(leagues)} leagues, tiers 1/2/3: {counts}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
