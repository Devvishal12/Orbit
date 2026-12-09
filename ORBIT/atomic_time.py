"""Estimate UTC from the public NIST time.gov timestamp feed."""

import math
import threading
from time import monotonic, time_ns
from urllib.request import Request, urlopen
from xml.etree import ElementTree

# Timestamp route used by the official time.gov browser clock.
NIST_TIMESTAMP = "https://www.time.gov/zzz__a488368fede6a4f6af987757331e9d095b79c293.cgi"
CACHE_SECONDS = 60
RETRY_SECONDS = 10
_lock = threading.Lock()
_sample = None
_retry_after = 0.0


def _fetch_sample():
    request = Request(
        f"{NIST_TIMESTAMP}?disablecache={time_ns() // 1_000_000}",
        headers={"Cache-Control": "no-cache", "User-Agent": "ORBIT-Time/1.0"},
    )
    start = monotonic()
    with urlopen(request, timeout=4) as response:
        payload = response.read(1024)
    end = monotonic()

    node = ElementTree.fromstring(payload)
    received = int(node.attrib["time2"])
    sent = int(node.attrib["time3"])
    processing = (sent - received) / 1_000_000
    elapsed = end - start
    utc_seconds = sent / 1_000_000
    if node.tag != "timestamp" or not (0 <= processing <= elapsed) or not (946684800 <= utc_seconds < 253402300800):
        raise ValueError("The NIST timestamp is invalid.")
    network_half = (elapsed - processing) / 2
    return end, (utc_seconds + network_half) * 1000, math.ceil(network_half * 1000)


def utc_sample():
    """Return estimated current UTC and time spent preparing this response."""
    global _sample, _retry_after
    start = monotonic()
    with _lock:
        now = monotonic()
        if _sample is None or now - _sample[0] >= CACHE_SECONDS:
            if now < _retry_after:
                return None
            try:
                _sample = _fetch_sample()
            except (OSError, ValueError, KeyError, OverflowError, ElementTree.ParseError):
                _retry_after = monotonic() + RETRY_SECONDS
                return None
        anchor, utc_ms, uncertainty = _sample

    now = monotonic()
    return {
        "source": "nist",
        "utcMs": utc_ms + (now - anchor) * 1000,
        "uncertaintyMs": uncertainty,
        "serverWorkMs": (now - start) * 1000,
    }
