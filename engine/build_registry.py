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
    "Scotland Scottish League Cup": "scotland-league-cup scotland-scottish-league-cup",
    "Europe UEFA Super Cup": "uefa-super-cup",
    "International UEFA Euro Championship": "uefa-european-championship uefa-euro-championship european-championship euros",
    "International UEFA Euro Qualifiers": "uefa-european-championship-qualifiers uefa-euro-qualifiers european-championship-qualifying",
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
    "Spain Copa del Rey": "spain-copa-del-rey",
    "Italy Coppa Italia": "coppa-italia",
    "Germany DFB Pokal": "germany-dfb-pokal",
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

# Preserve existing stat-pack coverage independently of category links.
STAT_PACK_NAMES = {
    "Albania Superliga": "Albania Superliga",
    "Algeria Ligue 1": "Algeria Ligue 1",
    "Angola Girabola": "Angola Girabola",
    "Argentina Primera División": "Argentina Primera Division",
    "Brazil Serie B": "Brazil Serie B",
    "Bulgaria First League": "Bulgaria First League",
    "Cameroon Elite One": "Cameroon Elite One",
    "Chile Primera División": "Chile Primera Division",
    "China Chinese Super League": "China Super League",
    "Colombia Categoria Primera A": "Colombia Primera A",
    "Ecuador Primera Categoría Serie A": "Ecuador Serie A",
    "Egypt Egyptian Premier League": "Egypt Premier League",
    "Ethiopia Ethiopia Premier League": "Ethiopia Premier League",
    "FYR Macedonia First Football League": "North Macedonia First League",
    "Georgia Erovnuli Liga": "Georgia Erovnuli Liga",
    "Ghana Ghana Premier League": "Ghana Premier League",
    "India Indian Super League": "India Super League",
    "Iran Persian Gulf Pro League": "Iran Persian Gulf Pro League",
    "Ivory Coast Ivory Coast Ligue 1": "Ivory Coast Ligue 1",
    "Kenya Kenyan Premier League": "Kenya Premier League",
    "Malawi Super League": "Malawi Super League",
    "Mexico Liga MX": "Mexico Liga MX",
    "Morocco Botola Pro": "Morocco Botola Pro",
    "Mozambique Mocambola": "Mozambique Mocambola",
    "Nigeria NPFL": "Nigeria Premier League",
    "Paraguay Division Profesional": "Paraguay Division Profesional",
    "Peru Primera División": "Peru Primera Division",
    "Romania Liga I": "Romania Liga I",
    "Rwanda National Soccer League": "Rwanda Premier League",
    "Senegal Senegal Premier League": "Senegal Premier League",
    "South Africa Premier Soccer League": "South Africa Premier Soccer League",
    "Tanzania Ligi kuu Bara": "Tanzania Premier League",
    "Tunisia Ligue 1": "Tunisia Ligue 1",
    "Turkey 1. Lig": "Turkey 1. Lig",
    "Uganda Uganda Premier League": "Uganda Premier League",
    "Uruguay Primera División": "Uruguay Primera Division",
    "Zambia Super League": "Zambia Super League",
    "Zimbabwe Premier Soccer League": "Zimbabwe Premier Soccer League",
}

# Negative IDs belong only to the projected tree. The build resolves these
# by exact URI once WordPress allocates the permanent IDs at migration.
NEW_INTERNATIONAL = {
    "International UEFA Euro Championship": (-100001, "uefa-european-championship"),
    "International UEFA Euro Qualifiers": (-100002, "uefa-european-championship-qualifiers"),
    "International FIFA Arab Cup": (-100003, "fifa-arab-cup"),
}
WP_ONLY = {"wales-premier-league": {"full_name": "Cymru Premier"}}

# Stable WordPress category IDs. Phase-specific competitions have multiple IDs.
CATEGORY_IDS = {
    "Africa CAF Champions League": [881],
    "Africa CAF Confederations Cup": [877],
    "Albania Superliga": [7223],
    # Added 22 December 2026 so their old tip posts can pair and 301.
    "Albania First Division": [1471],
    # Added 1 January 2027, Paul's choice.
    "England FA Women's Super League": [7247],
    "Europe UEFA Super Cup": [1021],
    "Germany DFB Pokal": [369],
    "Italy Coppa Italia": [364],
    "Scotland Scottish League Cup": [1100],
    "Spain Copa del Rey": [361],
    "Indonesia Liga 1": [727],
    "Jamaica Jamaica National Premier League": [7342, 7272],
    "Portugal LigaPro": [538],
    "UAE Arabian Gulf League": [1316],
    "Vietnam V.League 1": [7308, 1010],
    "Algeria Ligue 1": [7259],
    "Angola Girabola": [7240],
    "Argentina Primera Division": [704],
    "Asia AFC Champions League": [750],
    "Austria Bundesliga": [413],
    "Belgium Pro League": [1123],
    "Brazil Serie A": [445],
    "Brazil Serie B": [402],
    "Bulgaria First League": [398],
    "Cameroon Elite One": [7351],
    "Chile Primera Division": [2032],
    "China Super League": [7164],
    "Colombia Primera A": [539],
    "Croatia Prva HNL": [379],
    "Czech Republic First League": [415],
    "Denmark Superliga": [7169],
    "Ecuador Serie A": [541],
    "Egypt Premier League": [7189],
    "England Championship": [459],
    "England EFL League One": [408],
    "England EFL League Two": [461],
    "England FA Cup": [367],
    "England League Cup": [1047],
    "England National League": [1143],
    "England Premier League": [370],
    "Ethiopia Premier League": [684],
    "Europe UEFA Champions League": [444],
    "Europe UEFA Europa Conference League": [5138],
    "Europe UEFA Europa League": [449],
    "France Ligue 1": [406],
    "France Ligue 2": [525],
    "Georgia Erovnuli Liga": [561],
    "Germany 2. Bundesliga": [418],
    "Germany Bundesliga": [404],
    "Ghana Premier League": [933],
    "Greece Super League": [599],
    "India Super League": [7314],
    "International AFC Asian Cup": [3921],
    "International Africa Cup of Nations": [4247],
    "International Africa Cup of Nations Qualification": [1023],
    "International African Nations Championship": [1950],
    "International Asian Cup Qualification": [1018],
    "International CONCACAF Champions League": [2124],
    "International CONCACAF Gold Cup": [1087],
    "International CONCACAF Nations League": [4096],
    "International Copa America": [4240],
    "International FIFA Club World Cup": [1803],
    "International FIFA Intercontinental Cup": [7366],
    "International FIFA World Cup 2018 Russia": [2592],
    "International FIFA World Cup 2022 Qatar": [2592],
    "International Gulf Cup of Nations": [1871],
    "International International Friendlies": [931],
    "International UEFA Nations League": [3204],
    "International WC Qualification Africa": [1273],
    "International WC Qualification Asia": [911],
    "International WC Qualification CONCACAF": [912],
    "International WC Qualification Europe": [903],
    "International WC Qualification Intercontinental Playoffs": [1585],
    "International WC Qualification South America": [1266],
    "International World Cup": [2592],
    "Iran Persian Gulf Pro League": [7210],
    "Italy Serie A": [389],
    "Italy Serie B": [526],
    "Ivory Coast Ligue 1": [7347],
    "Kenya Premier League": [1042],
    "Malawi Super League": [800],
    "Mexico Liga MX": [1117, 664],
    "Morocco Botola Pro": [7307],
    "Mozambique Mocambola": [7211],
    "Netherlands Eredivisie": [1165],
    "Nigeria Premier League": [840],
    "North Macedonia First League": [7221],
    "Northern Ireland NIFL Premiership": [1198],
    "Norway Eliteserien": [385],
    "Paraguay Division Profesional": [520],
    "Peru Primera Division": [847],
    "Poland Ekstraklasa": [381],
    "Portugal Liga NOS": [522],
    "Republic of Ireland FAI Cup": [4819],
    "Republic of Ireland Premier Division": [390],
    "Romania Liga I": [524],
    "Rwanda Premier League": [680],
    "Saudi Arabia Professional League": [7176],
    "Scotland Championship": [1144],
    "Scotland League One": [1145],
    "Scotland League Two": [1146],
    "Scotland Premiership": [377],
    "Scotland Scottish Cup": [366],
    "Senegal Premier League": [809],
    "Serbia SuperLiga": [7184],
    "South Africa Premier Soccer League": [7226],
    "South America Copa Libertadores": [436],
    "South America Copa Sudamericana": [950],
    "Spain La Liga": [407],
    "Spain Segunda División": [527],
    "Sweden Allsvenskan": [387],
    "Switzerland Super League": [376],
    "Tanzania Premier League": [7209],
    "Tunisia Ligue 1": [701],
    "Turkey 1. Lig": [548],
    "Turkey Süper Lig": [523],
    "USA MLS": [420],
    "Uganda Premier League": [7250],
    "Ukraine Ukrainian Premier League": [7048],
    "Uruguay Primera Division": [2056, 695, 1233, 1806],
    "Zambia Super League": [4854],
    "Zimbabwe Premier Soccer League": [1052],
}


# Keep the feed name stable for modelling and use these names for readers.
FULL_NAMES = {
    "Africa CAF Champions League": "CAF Champions League",
    "Africa CAF Confederations Cup": "CAF Confederation Cup",
    "Albania Superliga": "Albanian Superliga",
    "Albania First Division": "Albanian First Division",
    "England FA Women's Super League": "English Women's Super League",
    "Europe UEFA Super Cup": "UEFA Super Cup",
    "Germany DFB Pokal": "German DFB-Pokal",
    "Italy Coppa Italia": "Italian Coppa Italia",
    "Scotland Scottish League Cup": "Scottish League Cup",
    "Spain Copa del Rey": "Spanish Copa del Rey",
    "Indonesia Liga 1": "Indonesian Liga 1",
    "Jamaica Jamaica National Premier League": "Jamaican Premier League",
    "Portugal LigaPro": "Portuguese Segunda Liga",
    "UAE Arabian Gulf League": "UAE Pro League",
    "Vietnam V.League 1": "Vietnamese V.League 1",
    "Algeria Ligue 1": "Algerian Ligue 1",
    "Angola Girabola": "Angolan Girabola",
    "Argentina Primera Division": "Argentine Primera División",
    "Asia AFC Champions League": "AFC Champions League",
    "Austria Bundesliga": "Austrian Bundesliga",
    "Belgium Pro League": "Belgian Pro League",
    "Brazil Serie A": "Brazilian Serie A",
    "Brazil Serie B": "Brazilian Serie B",
    "Bulgaria First League": "Bulgarian First League",
    "Cameroon Elite One": "Cameroonian Elite One",
    "Chile Primera Division": "Chilean Primera División",
    "China Super League": "Chinese Super League",
    "Colombia Primera A": "Colombian Primera A",
    "Croatia Prva HNL": "Croatian First Football League",
    "Czech Republic First League": "Czech First League",
    "Denmark Superliga": "Danish Superliga",
    "Ecuador Serie A": "Ecuadorian Serie A",
    "Egypt Premier League": "Egyptian Premier League",
    "England Championship": "English Championship",
    "England EFL League One": "English League One",
    "England EFL League Two": "English League Two",
    "England FA Cup": "English FA Cup",
    "England League Cup": "English League Cup",
    "England National League": "English National League",
    "England Premier League": "English Premier League",
    "Ethiopia Premier League": "Ethiopian Premier League",
    "Europe UEFA Champions League": "UEFA Champions League",
    "Europe UEFA Europa Conference League": "UEFA Conference League",
    "Europe UEFA Europa League": "UEFA Europa League",
    "France Ligue 1": "French Ligue 1",
    "France Ligue 2": "French Ligue 2",
    "Georgia Erovnuli Liga": "Georgian Erovnuli Liga",
    "Germany 2. Bundesliga": "German 2. Bundesliga",
    "Germany Bundesliga": "German Bundesliga",
    "Ghana Premier League": "Ghanaian Premier League",
    "Greece Super League": "Greek Super League",
    "India Super League": "Indian Super League",
    "International AFC Asian Cup": "AFC Asian Cup",
    "International Africa Cup of Nations": "Africa Cup of Nations",
    "International Africa Cup of Nations Qualification": "Africa Cup of Nations Qualifiers",
    "International African Nations Championship": "African Nations Championship",
    "International Asian Cup Qualification": "AFC Asian Cup Qualifiers",
    "International CONCACAF Champions League": "CONCACAF Champions League",
    "International CONCACAF Gold Cup": "CONCACAF Gold Cup",
    "International CONCACAF Nations League": "CONCACAF Nations League",
    "International Copa America": "Copa América",
    "International FIFA Arab Cup": "FIFA Arab Cup",
    "International FIFA Club World Cup": "FIFA Club World Cup",
    "International FIFA Intercontinental Cup": "FIFA Intercontinental Cup",
    "International FIFA World Cup 2018 Russia": "2018 FIFA World Cup",
    "International FIFA World Cup 2022 Qatar": "2022 FIFA World Cup",
    "International Gulf Cup of Nations": "Arabian Gulf Cup",
    "International International Friendlies": "International Friendlies",
    "International UEFA Euro Championship": "UEFA European Championship",
    "International UEFA Euro Qualifiers": "UEFA European Championship Qualifiers",
    "International UEFA Nations League": "UEFA Nations League",
    "International WC Qualification Africa": "FIFA World Cup African Qualifiers",
    "International WC Qualification Asia": "FIFA World Cup Asian Qualifiers",
    "International WC Qualification CONCACAF": "FIFA World Cup CONCACAF Qualifiers",
    "International WC Qualification Europe": "FIFA World Cup European Qualifiers",
    "International WC Qualification Intercontinental Playoffs": "FIFA World Cup Intercontinental Play-offs",
    "International WC Qualification South America": "FIFA World Cup South American Qualifiers",
    "International World Cup": "FIFA World Cup",
    "Iran Persian Gulf Pro League": "Iranian Persian Gulf Pro League",
    "Italy Serie A": "Italian Serie A",
    "Italy Serie B": "Italian Serie B",
    "Ivory Coast Ligue 1": "Ivorian Ligue 1",
    "Kenya Premier League": "Kenyan Premier League",
    "Malawi Super League": "Malawian Super League",
    "Mexico Liga MX": "Mexican Liga MX",
    "Morocco Botola Pro": "Moroccan Botola Pro",
    "Mozambique Mocambola": "Mozambican Moçambola",
    "Netherlands Eredivisie": "Dutch Eredivisie",
    "Nigeria Premier League": "Nigerian Premier League",
    "North Macedonia First League": "North Macedonian First League",
    "Northern Ireland NIFL Premiership": "NIFL Premiership",
    "Norway Eliteserien": "Norwegian Eliteserien",
    "Paraguay Division Profesional": "Paraguayan División Profesional",
    "Peru Primera Division": "Peruvian Primera División",
    "Poland Ekstraklasa": "Polish Ekstraklasa",
    "Portugal Liga NOS": "Portuguese Primeira Liga",
    "Republic of Ireland FAI Cup": "FAI Cup",
    "Republic of Ireland Premier Division": "League of Ireland Premier Division",
    "Romania Liga I": "Romanian Liga I",
    "Rwanda Premier League": "Rwandan Premier League",
    "Saudi Arabia Professional League": "Saudi Pro League",
    "Scotland Championship": "Scottish Championship",
    "Scotland League One": "Scottish League One",
    "Scotland League Two": "Scottish League Two",
    "Scotland Premiership": "Scottish Premiership",
    "Scotland Scottish Cup": "Scottish Cup",
    "Senegal Premier League": "Senegalese Premier League",
    "Serbia SuperLiga": "Serbian SuperLiga",
    "South Africa Premier Soccer League": "South African Premier Soccer League",
    "South America Copa Libertadores": "Copa Libertadores",
    "South America Copa Sudamericana": "Copa Sudamericana",
    "Spain La Liga": "Spanish La Liga",
    "Spain Segunda División": "Spanish Segunda División",
    "Sweden Allsvenskan": "Swedish Allsvenskan",
    "Switzerland Super League": "Swiss Super League",
    "Tanzania Premier League": "Tanzanian Premier League",
    "Tunisia Ligue 1": "Tunisian Ligue 1",
    "Turkey 1. Lig": "Turkish 1. Lig",
    "Turkey Süper Lig": "Turkish Süper Lig",
    "USA MLS": "Major League Soccer",
    "Uganda Premier League": "Ugandan Premier League",
    "Ukraine Ukrainian Premier League": "Ukrainian Premier League",
    "Uruguay Primera Division": "Uruguayan Primera División",
    "Zambia Super League": "Zambian Super League",
    "Zimbabwe Premier Soccer League": "Zimbabwean Premier League"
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
        display = STAT_PACK_NAMES.get(name, display)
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
        league["category_ids"] = CATEGORY_IDS.get(display, [])
        if display in NEW_INTERNATIONAL:
            preview_id, slug = NEW_INTERNATIONAL[display]
            league["category_ids"] = [preview_id]
            league["category_uri"] = f"/football/international/{slug}/"
        if name in STAT_PACK_NAMES:
            league["stat_pack"] = True
        league["full_name"] = FULL_NAMES.get(display, display)
        leagues.append(league)
    leagues.sort(key=lambda l: (l["tier"], l["name"]))
    return {"count": len(leagues), "leagues": leagues,
            "wpOnly": WP_ONLY, "tierRules": tier_rules(), "europeanTeams": sorted(EUROPEAN_TEAMS)}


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
