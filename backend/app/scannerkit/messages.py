import logging
from functools import lru_cache
from threading import Lock
import re
import unicodedata
from .common import flag, result, finish, reject, setting
from .links import urls, add_links

RULES=[
    ("code_request",r"\b(?:send|share|tell|give|forward|read|reply with|provide|enter|confirm)\b.{0,55}\b(?:otp|verification code|one[ -]time (?:code|password|pin)|security code|passcode|2fa code|login code|code)\b","Request for a code. Never give sign-in codes to another person.","high"),
    ("credential_request",r"\b(?:send|share|provide|confirm|verify|reply with|enter|give)\b.{0,48}\b(?:password|bank details|card number|cvv|seed phrase|recovery phrase|pin)\b","Request for sensitive credentials or payment details.","high"),
    ("gift_cards",r"\b(?:pay|buy|purchase|send|redeem)\b.{0,48}\bgift ?cards?\b","Request to buy or transfer gift cards.","high"),
    ("remote_access",r"\b(?:install|download|open|run)\b.{0,36}\b(?:anydesk|teamviewer|remote desktop|quick assist)\b","Request to run remote access software.","review"),
    ("job_fee",r"\b(?:job offer|hiring|recruiter|work from home|job application)\b.{0,110}\b(?:pay|deposit|fee|buy equipment)\b","Job opportunity paired with a possible upfront charge.","review"),
    ("romance_money",r"\b(?:my love|darling|sweetheart|my darling)\b.{0,120}\b(?:send money|wire money|gift cards?|pay for my flight|bitcoin)\b","Personal appeal combined with a financial request.","review"),
    ("investment",r"\b(?:guaranteed (?:profits?|returns?)|double your money|risk[- ]free investment)\b","Promises guaranteed investment returns.","review"),
    ("advance_fee",r"\b(?:deposit|pay|send|transfer)\b.{0,48}\b(?:processing fee|release fee|delivery fee|training fee|refundable deposit|upfront fee|redelivery fee)\b","Request for an advance payment or fee.","review"),
    ("suspension",r"\b(?:account|card|parcel|package|shipment)\b.{0,35}\b(?:blocked|suspended|locked|on hold|undeliverable)\b","Account or delivery problem used to prompt action.","review"),
    ("prize",r"\b(?:you(?:'ve| have)? won|claim your (?:prize|reward)|lottery winner)\b","Unexpected prize or reward claim.","review"),
    ("secrecy",r"\b(?:keep (?:this|it) (?:a secret|between us)|don't tell anyone|do not tell anyone)\b","Pressure to keep the request secret.","review"),
    ("urgency",r"\b(?:immediately|urgent(?:ly)?|act now|within \d+ (?:hours?|minutes?)|right now|final warning)\b","Urgent wording. Consider the surrounding context.","info"),
    ("payment",r"\b(?:wire|transfer|send|pay)\b.{0,32}(?:[$€£₹]\s?\d+|\b(?:money|bitcoin|crypto|usdt|funds)\b)","Payment request.","info"),
]
NEGATION=re.compile(r"\b(?:never|do not|don't|cannot|shouldn't|must not|avoid|won't|will not)\b(?:\s+\w+){0,4}\s*$")
LOCK=Lock()
LABELS=["credential phishing","payment or investment scam","job or prize scam","romance scam","ordinary communication"]

@lru_cache(maxsize=1)
def classifier():
    from transformers import AutoModelForSequenceClassification,AutoTokenizer,pipeline
    path=setting("MESSAGE_MODEL_DIR")
    tok=AutoTokenizer.from_pretrained(path,local_files_only=True,trust_remote_code=False)
    model=AutoModelForSequenceClassification.from_pretrained(path,local_files_only=True,
              trust_remote_code=False,use_safetensors=True)
    return pipeline("zero-shot-classification",model=model,tokenizer=tok,device=-1)

def inspect_text(r,text,use_model=False):
    flat=unicodedata.normalize("NFKC",text).lower().replace("’","'")
    flat=re.sub(r"[\u200b-\u200f\ufeff]","",flat)
    flat=re.sub(r"\s+"," ",flat)
    for code,pattern,reason,level in RULES:
        for m in re.finditer(pattern,flat):
            if code!="secrecy" and NEGATION.search(flat[max(0,m.start()-55):m.start()]):
                continue
            flag(r,code,reason,level)
            break
    codes={e["code"] for e in r["evidence"]}
    if "payment" in codes and codes.intersection({"urgency","secrecy","investment","prize"}):
        flag(r,"pressured_payment","Payment request combined with pressure or an incentive.","high")
    r["checks"].update(english_rules="completed",message_model="skipped")
    r["limitations"].append("English rule matches can miss context, other languages and new scams.")
    if use_model:
        r["checks"]["message_model"]="unavailable"
        if setting("MESSAGE_MODEL_DIR"):
            try:
                with LOCK:
                    out=classifier()(text[:1600],candidate_labels=LABELS,multi_label=False)
                r["model_suggestion"]={"category":out["labels"][0],"relative_score":round(float(out["scores"][0]),4)}
                r["checks"]["message_model"]="completed"
                r["limitations"].append("Optional model only suggests a category on the opening text. It cannot verify fraud.")
            except Exception:
                logging.warning("Local message classifier unavailable.")

def scan_message(text,use_model=False):
    if not text.strip():
        reject("Enter message text.")
    r=result("message")
    inspect_text(r,text,use_model)
    add_links(r,urls(text))
    return finish(r)

