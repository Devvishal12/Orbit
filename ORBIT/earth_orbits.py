"""Fetch public Earth-satellite orbital elements from fixed upstreams."""

import json
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from time import monotonic
from urllib.error import URLError
from urllib.request import urlopen

from redis_cache import shared_cache

catalog = json.loads(Path(__file__).with_name("earth-satellite-catalog.json").read_text())
satellite_ids = {str(row[0]) for row in catalog}
snapshot_path = Path(__file__).with_name("assets") / "earth-orbit-snapshot.json"


def snapshot_element(satellite_id):
    try:
        snapshot = json.loads(snapshot_path.read_text())
        data = snapshot["elements"][satellite_id]
        start = datetime(2000 + int(data["a"][18:20]), 1, 1, tzinfo=timezone.utc)
        epoch = start + timedelta(days=float(data["a"][20:32]) - 1)
        if abs(datetime.now(timezone.utc) - epoch) > timedelta(days=7):
            return None
        return {**data, "source": data["source"] + " · bundled snapshot"}
    except (OSError, KeyError, ValueError, TypeError):
        return None


def valid_pair(satellite_id, first, second):
    return (isinstance(first, str) and isinstance(second, str)
            and first.startswith("1 " + satellite_id) and second.startswith("2 " + satellite_id)
            and len(first) >= 69 and len(second) >= 69)


@lru_cache(maxsize=64)
def fetch_elements(satellite_id, window):
    upstreams = [
        ("CelesTrak", f"https://celestrak.org/NORAD/elements/gp.php?CATNR={satellite_id}&FORMAT=TLE"),
        ("TLE API", f"https://tle.ivanstanojevic.me/api/tle/{satellite_id}"),
    ]
    for source, url in upstreams:
        try:
            with urlopen(url, timeout=5) as response:
                body = response.read(16_384).decode("utf-8")
            if source == "CelesTrak":
                first, second = body.strip().splitlines()[-2:]
            else:
                data = json.loads(body)
                first, second = data.get("line1"), data.get("line2")
            if valid_pair(satellite_id, first, second):
                return {"a": first, "b": second, "source": source}
        except (URLError, OSError, ValueError, AttributeError):
            continue
    return None


def orbit_elements(satellite_id):
    key = shared_cache.key("tle", [satellite_id])
    data = shared_cache.get(key)
    if isinstance(data, dict) and valid_pair(satellite_id, data.get("a"), data.get("b")):
        return data
    data = fetch_elements(satellite_id, int(monotonic() // 600))
    if data is not None:
        shared_cache.put(key, data, ttl=1800)
    return data if data is not None else snapshot_element(satellite_id)
