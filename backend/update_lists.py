"""Refreshes the threat lists right now: python update_lists.py [--only domains|phones]

The running app already does this by itself once a day. Use this for a scheduled task on a server.
"""
from app.scannerkit.update_lists import main

if __name__ == "__main__":
    raise SystemExit(main())
