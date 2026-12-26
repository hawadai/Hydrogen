"""Known brands and their official registrable domains.

Maintained by hand. Check each domain against the organisation's own material before
relying on this in production; a missing official domain causes a false warning.
"""

# brand name -> (tokens to look for, official registrable domains)
BRANDS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "eSewa": (("esewa",), ("esewa.com.np",)),
    "Khalti": (("khalti",), ("khalti.com", "khalti.com.np")),
    "Fonepay": (("fonepay",), ("fonepay.com",)),
    "Nepal Telecom": (("nepaltelecom", "ntc"), ("ntc.net.np",)),
    "Ncell": (("ncell",), ("ncell.com.np", "ncell.axiata.com", "axiata.com")),
    "Facebook": (("facebook",), ("facebook.com", "fb.com", "facebook.net")),
    "Instagram": (("instagram",), ("instagram.com",)),
    "Google": (("google", "gmail"), ("google.com", "google.com.np", "gmail.com", "google.dev")),
    "WhatsApp": (("whatsapp",), ("whatsapp.com", "whatsapp.net")),
    "Daraz": (("daraz",), ("daraz.com.np",)),
    "Nabil Bank": (("nabilbank", "nabil"), ("nabilbank.com",)),
    "NIC Asia Bank": (("nicasia",), ("nicasiabank.com",)),
    "Global IME Bank": (("globalime",), ("globalimebank.com", "gibl.com.np")),
    "Nepal Investment Mega Bank": (("nimb",), ("nimb.com.np",)),
    "Himalayan Bank": (("himalayanbank",), ("himalayanbank.com",)),
    "Everest Bank": (("everestbank",), ("everestbankltd.com",)),
    "Rastriya Banijya Bank": (("rastriyabanijya", "rbb"), ("rbb.com.np",)),
    "Nepal Bank": (("nepalbank",), ("nepalbank.com.np",)),
    "Nepal Rastra Bank": (("nepalrastrabank", "nrb"), ("nrb.org.np",)),
}

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "cutt.ly", "rb.gy", "shorturl.at",
    "tiny.cc", "buff.ly", "rebrand.ly", "s.id", "lnkd.in", "t.ly", "bit.do", "v.gd",
}
RISKY_TLDS = {"xyz", "top", "tk", "ml", "ga", "cf", "gq", "icu", "buzz", "click", "link", "work", "rest", "cam", "zip", "mov"}
KEYWORDS = (
    "login", "signin", "verify", "verification", "secure", "update", "confirm", "reward", "bonus", "cashback",
    "free", "gift", "prize", "winner", "lottery", "claim", "kyc", "otp", "unlock", "suspend", "wallet", "bank",
)
TWO_LEVEL_SUFFIXES = {"com.np", "org.np", "net.np", "edu.np", "gov.np", "co.in", "co.uk", "com.au", "co.jp", "com.cn"}
FREE_MAIL = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "proton.me", "protonmail.com", "icloud.com", "aol.com"}
