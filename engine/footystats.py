"""Thin FootyStats client. Key comes from the environment, never from a file in
this repo. Locally: set FOOTYSTATS_API_KEY, or point FOOTYSTATS_ENV_FILE at an
env file kept outside the repo. In CI: a repository secret.
"""
import json
import os
import time
import urllib.error
import urllib.request

BASE = "https://api.football-data-api.com"


def api_key():
    key = os.environ.get("FOOTYSTATS_API_KEY")
    if key:
        return key.strip()
    path = os.environ.get("FOOTYSTATS_ENV_FILE")
    if path and os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("FOOTYSTATS_API_KEY="):
                    return line.split("=", 1)[1].strip()
    raise SystemExit(
        "No API key. Set FOOTYSTATS_API_KEY, or FOOTYSTATS_ENV_FILE to an env "
        "file outside this repo."
    )


def get(endpoint, retries=3, **params):
    params["key"] = api_key()
    qs = "&".join("%s=%s" % (k, v) for k, v in params.items())
    url = "%s/%s?%s" % (BASE, endpoint, qs)
    last = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(url, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            # 429 is the hourly request cap. Back off rather than hammer it.
            if exc.code in (429, 500, 502, 503, 504):
                last = exc
                time.sleep(2 ** attempt * 3)
                continue
            raise
        except urllib.error.URLError as exc:
            last = exc
            time.sleep(2 ** attempt * 3)
    raise SystemExit("FootyStats %s failed after %d tries: %s" % (endpoint, retries, last))


def match(match_id):
    return get("match", match_id=match_id)["data"]
