"""Shared evidence states for the five non-media scanners."""
from datetime import datetime, timezone
import os
from fastapi import HTTPException

def reject(detail):
    raise HTTPException(status_code=422, detail=detail)

def result(kind):
    return {"kind":kind,"checks":{},"evidence":[],"limitations":[],
            "scanned_at":datetime.now(timezone.utc).isoformat()}

def flag(r, code, text, severity="review"):
    item={"code":code,"reason":text,"severity":severity}
    if item not in r["evidence"]:
        r["evidence"].append(item)

def finish(r):
    levels={e["severity"] for e in r["evidence"]}
    if "listed" in levels:
        status="known_threat"
    elif "high" in levels:
        status="high_risk"
    elif "review" in levels:
        status="suspicious"
    elif "unavailable" in r["checks"].values() or "partial" in r["checks"].values():
        status="inconclusive"
    else:
        status="no_match"
    r["status"]=status
    r["recommended_action"]={
        "known_threat":"A hostname matched the local phishing list. Avoid the link and verify independently.",
        "high_risk":"Pause. Do not share codes, money or credentials. Verify independently.",
        "suspicious":"Check the sender and destination through a trusted channel.",
        "inconclusive":"Some checks were incomplete. Verify independently.",
        "no_match":"No warning in the completed checks. This does not establish safety."
    }[status]
    return r

def setting(key):
    return os.getenv(key,"").strip()
