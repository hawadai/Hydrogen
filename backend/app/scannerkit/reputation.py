"""Offline lookup only. No requests and no submitted values saved."""
from datetime import date, datetime, timezone
from functools import lru_cache
from hashlib import sha256
import json
import os
from pathlib import Path
import secrets
import tempfile
import time
from .common import flag

# A hosted filesystem is read-only apart from the temp folder.
_WRITABLE = (Path(tempfile.gettempdir()) / "cybersaathi" if os.getenv("VERCEL")
             else Path(__file__).resolve().parents[2] / "data")
ROOT = Path(os.getenv("SCANNER_DATA_DIR") or _WRITABLE / "lists")
BUNDLED = Path(__file__).resolve().parent.parent / "data" / "lists"
SOURCES = {"domains": "PhishDestroy Primary Live", "phones": "FTC Do Not Call reports"}
MAX_SIZE = 48 * 1024 * 1024

def digest(salt, value):
    return sha256(salt + value.encode("ascii")).digest()[:16]

def save_index(kind, values, dates=()):
    """Publish a complete validated index atomically. Retain no cleartext entries."""
    salt=secrets.token_bytes(16)
    records=sorted({digest(salt,v) for v in values})
    if not records or len(records)*16>MAX_SIZE:
        raise ValueError("Invalid dataset size")
    body=b"".join(records)
    now=datetime.now(timezone.utc)
    header={"version":1,"kind":kind,"source":SOURCES[kind],"downloaded":now.isoformat(),
            "dates":sorted(set(dates)),"count":len(records),"salt":salt.hex(),
            "checksum":sha256(body).hexdigest()}
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=ROOT,delete=False) as f:
        tmp=Path(f.name)
        try:
            f.write(json.dumps(header).encode("ascii")+b"\n"+body)
        except BaseException:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        tmp.replace(ROOT/(kind+".index"))
    finally:
        tmp.unlink(missing_ok=True)
    _read.cache_clear()

@lru_cache(maxsize=4)
def _read(path,kind,mtime_ns,size):
    if size>MAX_SIZE+4096:
        raise ValueError("Oversized dataset")
    with path.open("rb") as f:
        h=json.loads(f.readline(4096))
        body=f.read(MAX_SIZE+1)
    if (not isinstance(h,dict) or h["version"]!=1 or h["kind"]!=kind or h["source"]!=SOURCES[kind] or
        not body or len(body)!=16*h["count"] or sha256(body).hexdigest()!=h["checksum"]):
        raise ValueError("Invalid dataset")
    salt=bytes.fromhex(h["salt"])
    if len(salt)!=16 or not isinstance(h["dates"],list) or (kind=="phones" and not h["dates"]):
        raise ValueError("Bad metadata")
    for d in h["dates"]:
        date.fromisoformat(d)
    return h,salt,frozenset(body[i:i+16] for i in range(0,len(body),16))

def newest(kind):
    paths=[p for p in (ROOT/(kind+".index"),BUNDLED/(kind+".index")) if p.is_file()]
    return max(paths,key=lambda p:p.stat().st_mtime,default=ROOT/(kind+".index"))

def lookup(kind,value=None):
    path=newest(kind)
    try:
        st=path.stat()
        h,salt,entries=_read(path,kind,st.st_mtime_ns,st.st_size)
        age=time.time()-datetime.fromisoformat(h["downloaded"]).timestamp()
        stale=age>72*3600 or age < -3600
        if kind=="phones":
            days=(datetime.now(timezone.utc).date()-date.fromisoformat(max(h["dates"]))).days
            stale |= days>10 or days < -1
        info={"source":SOURCES[kind],"state":"stale" if stale else "ready",
              "downloaded":h["downloaded"],"entries":len(entries)}
        if kind=="phones":
            info["file_dates"]=h["dates"]
        if value is not None:
            info["match"]=digest(salt,value) in entries
        return info
    except (ValueError,TypeError,KeyError,OSError,OverflowError):
        return {"source":SOURCES[kind],"state":"unavailable","match":None}

def domain_check(r,host):
    data=lookup("domains",host)
    r["domain_list"]=data
    r["checks"]["domain_list"]={"ready":"completed","stale":"partial","unavailable":"unavailable"}[data["state"]]
    if data["match"]:
        flag(r,"listed_domain","Exact hostname match in the local PhishDestroy list. Review the list date.",
             "listed" if data["state"]=="ready" else "review")
    if data["state"]!="ready":
        r["limitations"].append("Phishing list missing or stale. Run python update_lists.py on the server.")
    r["limitations"].append("Exact host check only. Unlisted sites and compromised paths can be dangerous.")
