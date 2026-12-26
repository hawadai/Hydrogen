"""Saves a copy of the public Phishing.Database lists for the link check: python fetch_phishing_list.py

A failed download keeps the old copy, if any, and does not stop a build.
"""
import httpx

from app.services import phishing_list


def main() -> None:
    try:
        domains, links = phishing_list.refresh(phishing_list.PATH)
    except (httpx.HTTPError, ValueError) as exc:
        print(f"Phishing list not updated: {type(exc).__name__}: {exc}")
        return
    print(f"Saved {domains} domains and {links} links.")


if __name__ == "__main__":
    main()
