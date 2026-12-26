"""Serve ORBIT and its same-origin NASA/JPL Horizons endpoint."""

import argparse
import csv
import json
import math
import re
import threading
import webbrowser
from datetime import datetime, timezone
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen

from atomic_time import utc_sample
from earth_orbits import orbit_elements, satellite_ids
from redis_cache import shared_cache

ROOT = Path(__file__).resolve().parent
CATALOG = json.loads((ROOT / "ephemeris-targets.json").read_text())
PARENT_CODES = dict(earth=399, mars=499, jupiter=599, saturn=699, uranus=799, neptune=899, pluto=999)
HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
SAMPLES_PER_DAY = 144
MAX_TIMELINE_SAMPLES = 161
# Horizons requests are serialized across browsers, including when a user changes views.
HORIZONS_LOCK = threading.Lock()


def vector_rows(parent, target, dates):
    params = dict(
        format="json", COMMAND=f"'{target}'", CENTER=f"'500@{PARENT_CODES[parent]}'",
        EPHEM_TYPE="'VECTORS'", VEC_TABLE="'2'", REF_PLANE="'ECLIPTIC'",
        OUT_UNITS="'KM-S'",
        CSV_FORMAT="'YES'", VEC_CORR="'NONE'",
    )
    if len(dates) > 8:
        params.update(START_TIME=f"'JD{dates[0]:.10f}'", STOP_TIME=f"'JD{dates[-1]:.10f}'",
                      STEP_SIZE=f"'{len(dates) - 1}'")
    else:
        params["TLIST"] = "'" + " ".join(f"{date:.10f}" for date in dates) + "'"
    with urlopen(f"{HORIZONS}?{urlencode(params)}", timeout=12) as response:
        payload = json.load(response)
    text = payload.get("result", "")
    if "$$SOE" not in text or "$$EOE" not in text:
        if payload.get("error") and not text:
            raise ValueError("The ephemeris service rejected the request.")
        return [], payload.get("error") or text
    lines = text.split("$$SOE", 1)[1].split("$$EOE", 1)[0].strip().splitlines()
    samples = [[float(row[0]), *map(float, row[2:8])] for row in csv.reader(lines) if len(row) >= 8]
    if len(samples) != len(dates) or not all(math.isfinite(value) for row in samples for value in row):
        raise ValueError("The returned state vectors did not match the requested sample count.")
    if any(abs(row[0] - date) > 1e-7 for row, date in zip(samples, dates)):
        raise ValueError("The returned epochs did not match the requested dates.")
    return samples, ""


@lru_cache(maxsize=1024)
def moon_samples(parent, target, interval):
    dates = (interval / SAMPLES_PER_DAY, (interval + 1) / SAMPLES_PER_DAY)
    samples, _ = vector_rows(parent, target, dates)
    if not samples:
        return {"status": "unavailable"}
    return {"status": "ready", "samples": samples}


@lru_cache(maxsize=256)
def moon_timeline(parent, target, dates):
    first, last = 0, len(dates)
    # Horizons can reject the entire batch when one end crosses kernel coverage.
    # Keep only epochs within any boundary it reports, leaving other frames empty.
    for _ in range(3):
        rows, message = vector_rows(parent, target, dates[first:last])
        if rows:
            return {"status": "ready", "samples": [None] * first + rows + [None] * (len(dates) - last)}
        boundary = re.search(r'(prior to|after) A\.D\. (\d{4}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?) TDB', message)
        if not boundary:
            break
        pattern = "%Y-%b-%d %H:%M:%S.%f" if "." in boundary[2] else "%Y-%b-%d %H:%M:%S"
        edge = datetime.strptime(boundary[2], pattern).replace(tzinfo=timezone.utc)
        julian_day = 2440587.5 + edge.timestamp() / 86400
        if boundary[1] == "prior to":
            new_first = next((i for i in range(first, last) if dates[i] >= julian_day), last)
            if new_first == first or new_first == last:
                break
            first = new_first
        else:
            new_last = next((i for i in range(first, last) if dates[i] > julian_day), last)
            if new_last == last or new_last == first:
                break
            last = new_last
    return {"status": "unavailable"}


class OrbitHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        # Keep local environment files and implementation modules outside the public site.
        relative = Path(self.translate_path(self.path)).relative_to(ROOT)
        if any(part.startswith(".") or part in {"node_modules", "__pycache__", "server"} for part in relative.parts):
            self.send_error(404)
            return None
        if relative.suffix == ".py" or relative.name in {"package.json", "package-lock.json", "requirements.txt"}:
            self.send_error(404)
            return None
        return super().send_head()

    def send_response(self, code, message=None):
        super().send_response(code, message)
        path = urlsplit(self.path).path
        if code in (200, 304) and path.startswith("/assets/planet-textures/") and path.endswith(".webp"):
            self.send_header("Cache-Control", "public, max-age=86400")

    def do_GET(self):
        request = urlsplit(self.path)
        if request.path == "/api/atomic-time":
            sample = utc_sample()
            if sample is None:
                return self.send_json(503, {"status": "unavailable"})
            return self.send_json(200, sample, cache_control="no-store")

        if request.path == "/api/orbit-elements":
            satellite_id = parse_qs(request.query).get("id", [""])[0]
            if satellite_id not in satellite_ids:
                return self.send_json(400, {"status": "invalid"}, cache_control="no-store")
            elements = orbit_elements(satellite_id)
            if elements is None:
                return self.send_json(503, {"status": "unavailable"}, cache_control="no-store")
            return self.send_json(200, elements, cache_control="public, max-age=600")

        timeline = request.path == "/api/moon-timeline"
        if request.path != "/api/moon-state" and not timeline:
            return super().do_GET()

        args = parse_qs(request.query)
        try:
            parent = args["parent"][0]
            index = int(args["index"][0])
            if not 0 <= index < len(CATALOG[parent]):
                raise ValueError
            if timeline:
                start = float(args["start"][0])
                end = float(args["end"][0])
                intervals = int(args["intervals"][0])
                if not 2415020 <= start < end <= 2488440 or not 1 <= intervals < MAX_TIMELINE_SAMPLES:
                    raise ValueError
                dates = tuple(start + (end - start) * i / intervals for i in range(intervals + 1))
            else:
                interval = int(args["interval"][0])
                if not 2415020 <= interval / SAMPLES_PER_DAY <= 2488440:
                    raise ValueError
            target = CATALOG[parent][index]
        except (KeyError, IndexError, ValueError):
            return self.send_json(400, {"status": "invalid"})

        if target is None:
            return self.send_json(200, {"status": "unavailable"})
        coordinates = dates if timeline else interval
        key = shared_cache.key("moon-timeline" if timeline else "moon-state", [parent, target, coordinates])
        with HORIZONS_LOCK:
            cached = shared_cache.get(key)
            if isinstance(cached, dict) and cached.get("status") == "ready":
                state, cache_status = cached, "HIT"
            else:
                try:
                    state = moon_timeline(parent, target, dates) if timeline else moon_samples(parent, target, interval)
                except (URLError, TimeoutError, ValueError, OSError) as error:
                    self.log_error("Horizons request failed: %s", error)
                    return self.send_json(502, {"status": "retry"})
                if state.get("status") == "ready":
                    shared_cache.put(key, state, ttl=86400)
                cache_status = "MISS" if shared_cache.client else "BYPASS"
        return self.send_json(200, state, cache_status=cache_status)

    def send_json(self, status, data, *, cache_control=None, cache_status=None):
        payload = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache_control or ("public, max-age=86400" if status == 200 else "no-store"))
        if cache_status:
            self.send_header("X-Orbit-Cache", cache_status)
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=3000, help="use 0 to choose a free port")
    parser.add_argument("--open", action="store_true", help="open ORBIT in the default browser")
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), OrbitHandler) as server:
        browser_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
        address = f"http://{browser_host}:{server.server_port}/"
        print(f"ORBIT is ready at {address}", flush=True)
        print("Keep this window open while using ORBIT. Press Ctrl+C to stop.", flush=True)
        if args.open:
            threading.Thread(target=webbrowser.open, args=(address,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
