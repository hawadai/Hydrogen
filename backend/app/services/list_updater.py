"""Keeps the threat lists current: refreshes any list older than a day, in the background.

Nothing a visitor submits is sent anywhere. The sources are fixed public files.
"""
import logging
import os
import threading
import time
from datetime import datetime, timezone

from ..scannerkit import reputation, update_lists
from . import phishing_list

log = logging.getLogger("cybersaathi")
DAY = 24 * 3600
RETRY = 3600  # how long to wait after a failed download
_lock = threading.Lock()
_started = False


def is_old(kind: str) -> bool:
    info = reputation.lookup(kind)
    if info["state"] == "unavailable":
        return True
    age = datetime.now(timezone.utc) - datetime.fromisoformat(info["downloaded"])
    return age.total_seconds() >= DAY


def refresh_old_lists() -> bool:
    """Refreshes what is out of date. Returns False if any source failed; its old copy stays."""
    ok = True
    with _lock:
        for kind in reputation.SOURCES:
            if is_old(kind) and update_lists.main(["--only", kind]):
                ok = False
        saved = phishing_list.snapshot()[0]
        if saved != datetime.now(timezone.utc).date().isoformat():
            try:
                phishing_list.refresh()
            except Exception as exc:  # a failed download must never stop the API
                log.warning("Phishing list not updated: %s", type(exc).__name__)
                ok = False
    return ok


def _run() -> None:
    while True:
        try:
            ok = refresh_old_lists()
        except Exception as exc:
            log.warning("List update failed: %s", type(exc).__name__)
            ok = False
        time.sleep(RETRY if ok is False else RETRY * 6)


def start() -> None:
    global _started
    if _started or os.getenv("LIST_AUTO_UPDATE", "1") != "1":
        return
    _started = True
    threading.Thread(target=_run, name="list-updater", daemon=True).start()
