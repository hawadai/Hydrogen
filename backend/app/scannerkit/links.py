"""URL inspection and local blocklist checks. Submitted destinations are never fetched."""
import ipaddress
import re
from urllib.parse import urlsplit, unquote
import idna
from .common import result, flag, finish, reject
from .reputation import domain_check

URL_RE=re.compile(r"""(?i)(?<![\w@.-])(?:(?:https?://|www\.)[^\s<>"']+|(?:[a-z0-9-]{1,63}\.){1,12}(?:com|org|net|edu|gov|co|uk|us|in|np|au|ca|de|fr|io|info|app|me|xyz|online|site|shop|top|live|click|link|vip|test|example)\b(?:[/?#][^\s<>"']*)?)""")
SHORT={"bit.ly","tinyurl.com","t.co","is.gd","ow.ly","rb.gy","goo.gl","buff.ly","cutt.ly","shorturl.at"}
BRANDS={"paypal":"paypal.com","apple":"apple.com","microsoft":"microsoft.com",
        "google":"google.com","amazon":"amazon.com","netflix":"netflix.com"}
LOOKALIKE=str.maketrans({"0":"o","1":"l","3":"e","5":"s","а":"a","е":"e","і":"i","р":"p","о":"o","с":"c","у":"y"})
def urls(text):
    return [m.group().rstrip(".,!;:)]}") for m in URL_RE.finditer(text)]

def parse_url(raw):
    raw=raw.strip()
    if not raw or len(raw)>4096 or "\\" in raw or any(ord(c)<33 or ord(c)==127 for c in raw):
        reject("Enter a complete HTTP(S) URL without spaces or backslashes.")
    if "://" not in raw:
        if re.match(r"^[\w+.-]+:",raw) and not re.match(r"^[^/:]+\.\w+:\d+(/|$)",raw):
            reject("Only HTTP(S) links are supported.")
        raw="https://"+raw
    try:
        p=urlsplit(raw)
        if p.scheme not in ("http","https") or not p.hostname or "%" in p.hostname:
            raise ValueError
        host=p.hostname.rstrip(".")
        port=p.port
        try:
            ip=ipaddress.ip_address(host)
            host=str(ip)
        except ValueError:
            ip=None
            host=idna.encode(host,uts46=True,std3_rules=True).decode("ascii").lower()
            if re.fullmatch(r"(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+))*",host):
                raise ValueError
            if "." not in host and host!="localhost":
                raise ValueError
        return p,host,port,ip
    except (ValueError,UnicodeError):
        reject("Enter a valid HTTP(S) address with a domain or IP address.")

def host_rules(r,host):
    if host.isascii() and any(label.startswith("xn--") for label in host.split(".")):
        flag(r,"idn","Internationalized hostname. Check the displayed ASCII domain carefully.","info")
    try:
        decoded=idna.decode(host)
    except (ValueError,UnicodeError):
        decoded=host
    parts=re.split("[.-]",decoded)
    for name,official in BRANDS.items():
        if host==official or host.endswith("."+official):
            continue
        if name in parts:
            flag(r,"brand_domain",f"Contains {name} outside {official}. May be an unrelated or regional domain.")
        elif any(s.translate(LOOKALIKE)==name for s in parts):
            flag(r,"lookalike",f"The hostname resembles {name} with substituted characters. Verify independently.")
    domain_check(r,host)

def scan_link(raw):
    p,host,port,ip=parse_url(raw)
    r=result("link")
    r.update(host=host,scheme=p.scheme,port=port)
    r["checks"]["url_rules"]="completed"
    if p.username is not None:
        flag(r,"userinfo","Text before @ can disguise the actual destination.","high")
    if p.scheme=="http":
        flag(r,"http","The link uses unencrypted HTTP.","info")
    if ip or host=="localhost":
        r["checks"]["domain_list"]="skipped"
        r["checks"]["destination"]="partial"
        flag(r,"non_domain","Local or numeric destination. No domain reputation coverage.","info")
    else:
        host_rules(r,host)
    if host.removeprefix("www.") in SHORT:
        r["limitations"].append("Shortened destination unresolved. No redirects followed.")
        r["checks"]["destination"]="partial"
    path=unquote(p.path)
    if re.search(r"(?i)\.(exe|msi|scr|bat|cmd|hta|lnk|vbs|ps1|apk|dmg|jar)$",path):
        flag(r,"download","This link appears to point directly to an installer or runnable file.")
    if re.search(r"(?i)(?:^|&)(?:redirect|redirect_uri|next|return|url|target)=https?://",unquote(p.query)):
        flag(r,"redirect_param","URL includes another potential destination. Its final target is unverified.","info")
        r["checks"]["destination"]="partial"
    return finish(r)

def add_links(r,values):
    from fastapi import HTTPException
    unique=list(dict.fromkeys(values))
    r["links"]=[]
    partial=len(unique)>5
    for value in unique[:5]:
        try:
            check=scan_link(value)
        except HTTPException:
            partial=True
            continue
        r["links"].append(check)
        if any(x in ("unavailable","partial") for x in check["checks"].values()):
            partial=True
        for item in check["evidence"]:
            if item not in r["evidence"]:
                r["evidence"].append(item)
    if partial:
        r["limitations"].append("Some destinations could not be fully checked. Limit is five unique URLs.")
    r["checks"]["links"]="partial" if partial else ("completed" if unique else "skipped")
