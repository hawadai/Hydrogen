"""Downloads the free threat lists before the app starts (or while it is built): python prepare.py

Safe to run again. A source that is offline is reported and skipped; the app then says so on screen
instead of treating the missing list as "no problem". The detector's models are fetched separately by
detector/models.py, and the running app refreshes every list daily.
"""
import fetch_phishing_list
from app.scannerkit import reputation, update_lists


def main() -> None:
    reputation.ROOT = reputation.BUNDLED  # this copy ships with the app
    if update_lists.main(["--if-needed"]):
        print("Some lists could not be downloaded. Run python prepare.py again later.")
    for kind in reputation.SOURCES:
        info = reputation.lookup(kind)
        print(f"{info['source']}: {info['state']}, {info.get('entries', 0):,} entries")
    fetch_phishing_list.main()


if __name__ == "__main__":
    main()
