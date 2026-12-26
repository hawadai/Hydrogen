"""Run during setup or as a daily maintenance task. No API or user data required."""
import argparse
import csv
from datetime import date
import io
from html.parser import HTMLParser
import re
from http.client import HTTPException
from urllib.parse import urljoin
from urllib.request import build_opener, HTTPRedirectHandler, Request
from . import reputation

DOMAINS="https://raw.githubusercontent.com/phishdestroy/destroylist/main/rootlist/formats/primary_active/hosts.txt"
FTC="https://www.ftc.gov/policy-notices/open-government/data-sets/do-not-call-data"
REPORT=re.compile(r"https://www\.ftc\.gov/sites/default/files/DNC_Complaint_Numbers_(\d{4}-\d\d-\d\d)\.csv")
HOST=re.compile(r"(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")

class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        return None

def download(url, limit):
    if url not in (DOMAINS,FTC) and not REPORT.fullmatch(url):
        raise ValueError("Unexpected source")
    request=Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; ScannerKit data refresh)",
                                 "Accept":"text/html, text/csv, text/plain"})
    with build_opener(NoRedirects).open(request,timeout=60) as response:
        if response.status!=200:
            raise ValueError("Incomplete response")
        data=response.read(limit+1)
        if len(data)>limit or (response.headers.get("Content-Length") and int(response.headers["Content-Length"])!=len(data)):
            raise ValueError("Unexpected feed size")
        return data.decode("utf-8-sig")

class Index(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files={}
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            url=urljoin(FTC,dict(attrs).get("href") or "")
            match=REPORT.fullmatch(url)
            if match:
                day=match[1]
                date.fromisoformat(day)
                self.files[day]=url

def host_set(text):
    result=set()
    for line in text.splitlines():
        fields=line.split("#",1)[0].split()
        if len(fields)!=2 or fields[0] not in ("0.0.0.0","127.0.0.1"):
            continue
        host=fields[1].lower().rstrip(".")
        if HOST.fullmatch(host):
            result.add(host)
    return result

def phone_set(text):
    result=set()
    rows=csv.DictReader(io.StringIO(text,newline=""))
    if not rows.fieldnames or "Company_Phone_Number" not in rows.fieldnames:
        raise ValueError("Unexpected phone file")
    for row in rows:
        raw=(row.get("Company_Phone_Number") or "").strip()
        if not re.fullmatch(r"[+0-9() .-]{10,20}",raw):
            continue
        digits=re.sub(r"\D","",raw)
        if len(digits)==11 and digits[0]=="1":
            digits=digits[1:]
        if re.fullmatch(r"[2-9]\d{2}[2-9]\d{6}",digits):
            result.add("+1"+digits)
    return result

def refresh(kind):
    if kind=="domains":
        values=host_set(download(DOMAINS,32*1024**2))
        if len(values)<1000:
            raise ValueError("Insufficient valid hosts")
        reputation.save_index(kind,values)
    else:
        index=Index()
        index.feed(download(FTC,5*1024**2))
        dates=sorted(index.files,reverse=True)[:5]
        if len(dates)!=5:
            raise ValueError("Missing FTC dates")
        values=set()
        for day in dates:
            group=phone_set(download(index.files[day],12*1024**2))
            if len(group)<50:
                raise ValueError("Insufficient phone records")
            values.update(group)
        reputation.save_index(kind,values,dates)
    print(f"{kind}: {len(values):,} distinct entries saved",flush=True)

def main(argv=None):
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--only",choices=["domains","phones"])
    ap.add_argument("--if-needed",action="store_true",help="Keep current lists when already installed.")
    opts=ap.parse_args(argv)
    failed=False
    for key in ([opts.only] if opts.only else reputation.SOURCES):
        if opts.if_needed and reputation.lookup(key)["state"]=="ready":
            continue
        try:
            refresh(key)
        except (ValueError, OSError, csv.Error, HTTPException) as exc:
            print(f"{key}: refresh failed ({type(exc).__name__}). Previous local data retained.",flush=True)
            failed=True
    return int(failed)

if __name__=="__main__":
    raise SystemExit(main())
