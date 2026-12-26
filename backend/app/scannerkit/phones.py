"""Numbering-plan checks plus limited, unverified US caller reports."""
import re
import phonenumbers as pn
from phonenumbers import carrier
from .common import flag, result, finish, reject
from .reputation import lookup

def scan_phone(number,region=None):
    region=region.upper() if region else None
    number=number.strip()
    if not re.fullmatch(r"\+?[\d\s().-]{3,48}",number):
        reject("Use a phone number without letters or extensions.")
    if not number.startswith("+") and region not in pn.SUPPORTED_REGIONS:
        reject("Provide a two-letter region or include the international + calling code.")
    r=result("phone")
    try:
        parsed=pn.parse(number,region)
    except pn.NumberParseException:
        reject("Unable to parse the supplied number.")
    valid=pn.is_valid_number(parsed)
    normalized=pn.format_number(parsed,pn.PhoneNumberFormat.E164)
    number_type=pn.number_type(parsed)
    r.update(valid_format=valid,possible=pn.is_possible_number(parsed),region=pn.region_code_for_number(parsed),
             number_type=pn.PhoneNumberType.to_string(number_type),
             country_code=parsed.country_code,original_carrier=carrier.name_for_number(parsed,"en") or None,
             masked="+"+str(parsed.country_code)+" … "+normalized[-2:])
    r["checks"].update(numbering_plan="completed",ftc_reports="skipped")
    r["limitations"].append("Caller ID can be spoofed. The numbering plan cannot confirm ownership, activity or current carrier.")
    if not valid:
        r["checks"]["numbering_plan"]="partial"
        flag(r,"invalid_format","Number is outside the recognized numbering plan.","info")
        return finish(r)
    if number_type==pn.PhoneNumberType.PREMIUM_RATE:
        flag(r,"premium_rate","This numbering range can carry premium charges. Check the rate before calling.")
    if r["region"]!="US":
        r["limitations"].append("Numbering plan only. No complaint coverage for this region.")
        return finish(r)
    data=lookup("phones",normalized)
    r["ftc_reports"]=data
    r["checks"]["ftc_reports"]={"ready":"completed","stale":"partial","unavailable":"unavailable"}[data["state"]]
    r["limitations"].append("Only the listed US complaint files are checked. Reports are unverified and may concern spoofed numbers.")
    if data["match"]:
        flag(r,"reported_call","This number appears in a US FTC unwanted-call report. This does not prove misconduct.")
    if data["state"]!="ready":
        r["limitations"].append("US complaint data missing or stale. Run python update_lists.py on the server.")
    return finish(r)
