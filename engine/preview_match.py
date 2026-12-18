"""Preview one upcoming Premier League match, without writing fixtures or tips.

From engine/, run python preview_match.py 8557788 --port 4386.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

import pipeline


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("match_id", type=int)
    parser.add_argument("--port", type=int, default=4386)
    parser.add_argument("--hours", type=int, default=168)
    args = parser.parse_args()
    sid = next(lg["current_season_id"] for lg in pipeline.load_leagues()
               if lg["name"] == "England Premier League")
    fixtures = pipeline.run(hours=args.hours, only_season=sid, dry_run=True, verbose=False)
    match = next((f for f in fixtures if f["match_id"] == args.match_id), None)
    if not match or not match.get("player_props") or not match.get("stat_pack"):
        raise SystemExit("No upcoming match with player prices for that ID in the preview window.")

    root = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="ot-props-") as directory:
        path = Path(directory) / "fixture.json"
        path.write_text(json.dumps(match, allow_nan=False), encoding="utf8")
        print(f"Previewing {match['home']} v {match['away']} from {path}", flush=True)
        env = dict(os.environ, OT_PREVIEW_FIXTURE=str(path))
        for key in ("FOOTYSTATS_API_KEY", "FOOTYSTATS_ENV_FILE"):
            env.pop(key, None)
        subprocess.run(["node", "node_modules/astro/astro.js", "dev", "--host", "127.0.0.1",
                        "--port", str(args.port)], cwd=root, env=env, check=True)


if __name__ == "__main__":
    main()
