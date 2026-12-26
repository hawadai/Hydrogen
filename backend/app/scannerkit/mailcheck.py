"""Address, pasted message and raw RFC 5322 analysis. Never open attachments."""
from email import policy
from email.parser import BytesParser
from email.utils import getaddresses
import re
import subprocess
from pathlib import Path
from bs4 import BeautifulSoup
from email_validator import validate_email, EmailNotValidError, EmailUndeliverableError
from fastapi import HTTPException
from .common import result, flag, finish, reject, setting
from .messages import inspect_text
from .links import urls, add_links, parse_url, host_rules

def address_check(r,address,check_dns):
    try:
        addr=validate_email(address,check_deliverability=False)
    except EmailNotValidError:
        r["checks"]["syntax"]="partial"
        r["valid_format"]=False
        flag(r,"invalid_address","Invalid or unsupported email address format.","info")
        return
    r.update(valid_format=True,domain=addr.ascii_domain)
    r["checks"]["syntax"]="completed"
    host_rules(r,addr.ascii_domain)
    r["checks"]["mail_dns"]="skipped"
    if check_dns:
        try:
            record=validate_email(address,check_deliverability=True,timeout=3)
            r["checks"]["mail_dns"]="completed" if getattr(record,"mx",None) else "unavailable"
        except EmailUndeliverableError:
            flag(r,"mail_dns","Domain did not pass mail delivery checks.")
            r["checks"]["mail_dns"]="completed"
        except Exception:
            r["checks"]["mail_dns"]="unavailable"

def scan_email(address,text,check_dns=False,use_model=False):
    if not address.strip() and not text.strip():
        reject("Enter an address, pasted text or upload an .eml.")
    r=result("email")
    if address.strip():
        address_check(r,address.strip(),check_dns)
    if text.strip():
        inspect_text(r,text,use_model)
        add_links(r,urls(text))
    r["limitations"].append("Format and DNS do not verify a sender or mailbox. Pasted text has no trusted headers.")
    return finish(r)

def spamassassin(r,raw):
    # Only a trusted executable configured by the operator. Do not invoke a shell.
    tool=setting("SPAMASSASSIN_PATH")
    r["checks"]["spamassassin"]="skipped"
    if not tool:
        return
    r["checks"]["spamassassin"]="unavailable"
    if not Path(tool).is_absolute() or not Path(tool).is_file():
        return
    try:
        run=subprocess.run([tool,"-L"],input=raw,stdout=subprocess.PIPE,
                           stderr=subprocess.DEVNULL,timeout=12,check=False)
        if run.returncode==0:
            tagged=BytesParser(policy=policy.default).parsebytes(run.stdout,headersonly=True)
            status=str(tagged.get("X-Spam-Status","")).lower()
            if status.startswith(("yes,","no,")):
                r["checks"]["spamassassin"]="completed"
                if status.startswith("yes,"):
                    flag(r,"spam_filter","Local spam filter marked this message for review.")
    except (OSError,subprocess.TimeoutExpired,ValueError):
        pass

def scan_eml(raw,check_dns=False,use_model=False):
    if not raw.strip():
        reject("Empty email.")
    try:
        msg=BytesParser(policy=policy.default).parsebytes(raw)
        if not any(msg.get(k) for k in ("From","Subject","To","Date","Message-ID")):
            reject("Expected a raw .eml file with email headers.")
        r=result("email")
        r["checks"]["headers"]="completed"
        r["limitations"].append("Uploaded authentication headers are untrusted. SPF, DKIM and DMARC are not independently verified.")
        auth=str(msg.get("Authentication-Results",""))[:4096]
        r["reported_authentication"]={a.lower():b.lower() for a,b in re.findall(
            r"\b(spf|dkim|dmarc)=(pass|fail|softfail|neutral|none|temperror|permerror)\b",auth,re.I)}
        def addresses(header):
            return [a for _,a in getaddresses([str(x) for x in msg.get_all(header,[])]) if a]
        senders=addresses("From")
        replies=addresses("Reply-To")
        if len(senders)==1:
            address_check(r,senders[0],check_dns)
            if any(a.rsplit("@",1)[-1].lower()!=senders[0].rsplit("@",1)[-1].lower() for a in replies):
                flag(r,"reply_domain","Reply-To domain differs from From. This can also occur in legitimate mail.")
        else:
            r["checks"]["headers"]="partial"
            flag(r,"sender_count","No single unambiguous sender address.")
        texts=[str(msg.get("Subject",""))[:2000]]
        links=[]
        remaining=100000
        r["attachments"]=0
        names=[]
        stack=[msg]
        count=0
        while stack and count<64:
            part=stack.pop()
            count+=1
            name=part.get_filename() or ""
            if name or part.get_content_disposition()=="attachment" or part.get_content_maintype()=="message":
                r["attachments"]+=1
                if name:
                    names.append(name[:200])
                if re.search(r"\.(exe|msi|scr|cmd|bat|js|vbs|ps1|lnk|hta|iso|docm|xlsm|jar)\s*$",name,re.I):
                    flag(r,"active_attachment","Executable, script or macro-enabled attachment. Do not open unexpectedly.")
                continue
            if part.is_multipart():
                stack.extend(part.iter_parts())
                continue
            if part.get_content_type() not in ("text/plain","text/html"):
                continue
            data=part.get_content(errors="replace")
            if len(data)>remaining:
                r["checks"]["body"]="partial"
            data=data[:remaining]
            remaining-=len(data)
            if part.get_content_type()=="text/html":
                soup=BeautifulSoup(data,"html.parser")
                for a in soup.find_all("a",href=True,limit=64):
                    href=a["href"].strip()
                    if href.startswith("//"):
                        href="https:"+href
                    if not href.lower().startswith(("https://","http://")):
                        continue
                    links.append(href)
                    label=a.get_text(" ",strip=True)
                    if label.lower().startswith(("http://","https://","www.")):
                        try:
                            if parse_url(label)[1]!=parse_url(href)[1]:
                                flag(r,"misleading_anchor","Visible link and target use different hosts.")
                        except HTTPException:
                            pass
                data=soup.get_text(" ",strip=True)
            texts.append(data)
        if stack:
            r["checks"]["body"]="partial"
        r["checks"].setdefault("body","completed")
        if r["attachments"]:
            r["limitations"].append("Only attachment names and types checked. No malware scan.")
        text="\n".join(texts)
        if text.strip():
            inspect_text(r,text,use_model)
        else:
            r["checks"]["body"]="partial"
        add_links(r,links+urls(text))
        r["parsed"]={"sender":str(msg.get("From",""))[:320],"subject":str(msg.get("Subject",""))[:300],
                     "body":"\n".join(texts[1:])[:20000],"links":links[:5],"attachment_names":names[:20]}
        spamassassin(r,raw)
        return finish(r)
    except HTTPException:
        raise
    except (ValueError,TypeError,RecursionError,LookupError,UnicodeError,IndexError,AttributeError):
        reject("Could not parse this email. Try pasting its text instead.")
