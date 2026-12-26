"""Saves a copy of the public Phishing.Database lists for the link check: python fetch_phishing_list.py

Run when the app is built, and again whenever you want a newer list. A failed download keeps the old
copy, if any, and does not stop the build.
"""
import time
from datetime import date

import httpx

from app.services import phishing_list

SOURCE = "https://phish.co.za/latest/"  # fixed address
MAX_BYTES = 60 * 1024 * 1024
DEADLINE_SECONDS = 600


def download(name: str) -> list[str]:
    started, body = time.monotonic(), bytearray()
    with httpx.stream("GET", SOURCE + name, timeout=60, follow_redirects=True) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            body += chunk
            if len(body) > MAX_BYTES or time.monotonic() - started > DEADLINE_SECONDS:
                raise ValueError(f"{name} is too large or too slow")
    return body.decode("utf-8", "replace").splitlines()


def main() -> None:
    try:
        domains, links = download("phishing-domains-ACTIVE.txt"), download("phishing-links-ACTIVE.txt")
        if len(domains) < 1000 or len(links) < 1000:
            raise ValueError("the downloaded list is unexpectedly short")
    except (httpx.HTTPError, ValueError) as exc:
        print(f"Phishing list not updated: {type(exc).__name__}: {exc}")
        return
    phishing_list.save(domains, links, date.today().isoformat())
    print(f"Saved {len(domains)} domains and {len(links)} links.")


if __name__ == "__main__":
    main()
