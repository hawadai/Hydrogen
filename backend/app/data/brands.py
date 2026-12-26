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
    "Daraz": (("daraz",), ("daraz.com.np", "daraz.com", "daraz.pk", "daraz.lk", "daraz.com.bd")),
    "Nabil Bank": (("nabilbank", "nabil"), ("nabilbank.com",)),
    "NIC Asia Bank": (("nicasia",), ("nicasiabank.com",)),
    "Global IME Bank": (("globalime",), ("globalimebank.com", "gibl.com.np")),
    "Nepal Investment Mega Bank": (("nimb",), ("nimb.com.np",)),
    "Himalayan Bank": (("himalayanbank",), ("himalayanbank.com",)),
    "Everest Bank": (("everestbank",), ("everestbankltd.com",)),
    "Rastriya Banijya Bank": (("rastriyabanijya", "rbb"), ("rbb.com.np",)),
    "Nepal Bank": (("nepalbank",), ("nepalbank.com.np",)),
    "Nepal Rastra Bank": (("nepalrastrabank", "nrb"), ("nrb.org.np",)),
    "connectIPS": (("connectips",), ("connectips.com",)),
    "NMB Bank": (("nmbbank",), ("nmb.com.np", "nmbbanknepal.com", "nmbbank.co.tz")),
    "Siddhartha Bank": (("siddharthabank",), ("siddharthabank.com",)),
    "Sanima Bank": (("sanimabank",), ("sanimabank.com",)),
    "Laxmi Sunrise Bank": (("laxmisunrise",), ("laxmisunrise.com",)),
    "Machhapuchchhre Bank": (("machbank",), ("machbank.com", "machbank.cl")),
    "Prabhu Bank": (("prabhubank",), ("prabhubank.com",)),
    "Nepal Police": (("nepalpolice",), ("nepalpolice.gov.np",)),
    "Nagarik App": (("nagarikapp",), ("nagarikapp.gov.np",)),
    "WorldLink": (("worldlinknepal",), ("worldlink.com.np",)),
    "Hamrobazar": (("hamrobazar", "hamrobazaar"), ("hamrobazar.com", "hamrobazaar.com")),
    "PayPal": (("paypal",), ("paypal.com", "paypalobjects.com", "paypal-corp.com", "paypalbenefits.com")),
    "Netflix": (("netflix",), ("netflix.com", "netflix.net", "netflixinvestor.com", "netflixstudios.com")),
    "Microsoft": (("microsoft", "office365"), ("microsoft.com", "microsoftonline.com", "office365.com", "microsoft365.com",
                  "microsoftstream.com", "microsoftedge.com", "microsoftpersonalcontent.com", "microsoftedgeinsider.com")),
    "Apple": (("apple", "icloud"), ("apple.com", "icloud.com", "apple.news", "icloud-content.com", "apple-dns.net")),
    "Amazon": (("amazon",), ("amazon.com", "amazonaws.com", "amazontrust.com", "amazonses.com", "amazonvideo.com", "amazonalexa.com",
                             "amazon-adsystem.com", "amazoncognito.com", "amazonpay.com", "amazonmusic.com")),
    "Binance": (("binance",), ("binance.com", "poolbinance.com", "binancezh.com", "binancecnt.com")),
    "MetaMask": (("metamask",), ("metamask.io", "metamask.com")),
    "Telegram": (("telegram",), ("telegram.org", "telegram.me", "telegram-cdn.org")),
    "TikTok": (("tiktok",), ("tiktok.com", "tiktokv.com", "tiktokcdn.com", "tiktokshop.com", "tiktokglobalshop.com")),
    "DHL": (("dhl",), ("dhl.com", "dhl.de")),
}
# Brands that own their name in many countries (amazon.de). Such a name counts as theirs unless the ending is a throwaway one.
WORLDWIDE = {"paypal", "netflix", "microsoft", "apple", "icloud", "amazon", "binance", "metamask", "telegram", "tiktok", "dhl", "google", "facebook"}
# Tokens that turn up inside unrelated names (hicloudcam, primepay): these must start a part of the name.
STARTS_ONLY = {"icloud"}
# Anyone can open an address under these for free, so the name says nothing about who made the page.
FREE_HOSTS = {
    "vercel.app", "netlify.app", "pages.dev", "workers.dev", "github.io", "gitlab.io", "web.app", "firebaseapp.com", "weebly.com",
    "weeblysite.com", "wixsite.com", "wixstudio.com", "webflow.io", "framer.app", "framer.website", "blogspot.com", "godaddysites.com",
    "square.site", "glitch.me", "replit.app", "onrender.com", "herokuapp.com", "surge.sh", "000webhostapp.com", "carrd.co", "gitbook.io",
    "ngrok-free.app", "ngrok.io", "trycloudflare.com", "duckdns.org", "wordpress.com", "webcindario.com", "lovable.app", "typedream.app",
}

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "cutt.ly", "rb.gy", "shorturl.at",
    "tiny.cc", "buff.ly", "rebrand.ly", "s.id", "lnkd.in", "t.ly", "bit.do", "v.gd",
}
RISKY_TLDS = {"xyz", "top", "tk", "ml", "ga", "cf", "gq", "icu", "buzz", "click", "link", "work", "rest", "cam", "zip", "mov",
              "cfd", "sbs", "cyou", "bond", "quest", "monster", "lat", "xin", "lol"}
KEYWORDS = (
    "login", "signin", "verify", "verification", "secure", "update", "confirm", "reward", "bonus", "cashback",
    "free", "gift", "prize", "winner", "lottery", "claim", "kyc", "otp", "unlock", "suspend", "wallet", "bank",
    "password", "recover", "airdrop", "appeal", "redeem", "giveaway", "customs", "refund",
)
# Words that make a brand name in a link's path suspicious.
ASKING = ("login", "signin", "verify", "otp", "kyc", "claim", "reward", "cashback", "unlock", "confirm", "gift", "prize")
# Large sites whose pages are often about these brands. This only excuses a brand name in the path.
WELL_KNOWN = {
    "apple.com", "wikipedia.org", "youtube.com", "linkedin.com", "github.com", "x.com", "twitter.com", "tiktok.com", "reddit.com",
    "ekantipur.com", "onlinekhabar.com", "setopati.com", "ratopati.com", "kathmandupost.com", "myrepublica.com",
    "nagariknews.com", "techpana.com", "gadgetbytenepal.com", "thehimalayantimes.com", "nepalitimes.com",
}
NAMES = {"nabin", "finance", "telegraph", "telegraaf", "telegraf", "telegra", "paypay", "cell", "mailbank", "mbbank", "globaltimes", "ficbook"}  # ordinary names one letter away from a brand
# Real websites with a brand word in their name: the brand's own support sites, and others such as newspapers.
# Found by running the rules over the most visited websites in the Tranco list of December 2026.
REAL_NAMES = {
    "ntc.net.pk",
    "googleapis.com", "googlevideo.com", "googletagmanager.com", "googlesyndication.com", "googleusercontent.com",
    "googledomains.com", "cdninstagram.com", "googletagservices.com", "google-analytics.com", "googleblog.com",
    "cdn-apple.com", "tiktokcdn-us.com", "media-amazon.com", "googleadservices.com", "withgoogle.com", "tiktokv.us",
    "tiktokcdn-eu.com", "tiktokv.eu", "tiktokpangle.us", "googlezip.net", "tiktokw.us", "office365.us", "apple-cloudkit.com",
    "onmicrosoft.com", "googleapis.cn", "apple-dns.cn", "microsoftazuread-sso.com", "googlesource.com", "s-microsoft.com",
    "googlehosted.com", "microsoftapp.net", "aboutamazon.com", "amazonsilk.com", "microsoftcasualgames.com",
    "thinkwithgoogle.com", "letelegramme.fr", "googlepages.com", "googlemail.com", "apple-mapkit.com", "googlecode.com",
    "irancell.ir", "mtnirancell.ir", "9to5google.com", "microsoftonline.us", "images-amazon.com", "microsoftonline-p.com",
    "microsoftonline-p.net", "googleoptimize.com", "microsoftonline.cn", "paypalinc.com", "amazonaws.eu", "microsoft-int.com",
    "amazonworkspaces.com", "whatsappbusiness.com", "amazoncrl.com", "amazonlightsail.com", "star-telegram.com",
    "paypal-ads.com", "payments-amazon.com", "instagr.am", "rbb-online.de", "assoc-amazon.com", "microsofttranslator.com",
    "amazonaws.cn", "googlebot.com", "googledrive.com", "googlegroups.com", "amazonappstream.com", "microsoftcrmportals.com",
    "doubleclickbygoogle.com", "sustainability-directory.com", "netflixtechblog.com", "microsoftstore.com", "thefacebook.com",
    "amazonworkdocs.com", "presstelegram.com", "googleapps.com", "amazongames.com", "whats-on-netflix.com",
    "ssl-images-amazon.com", "amazon-ads-attestation.com", "global-e.com", "telerama.fr", "ucell.uz", "kcell.kz", "tcell.tj",
    "metabase.com", "connection.com", "globelife.com", "telegrafi.com", "onepay.com", "opaltelecom.net",
    "microsoftusercontent.com", "icloud-content.com.cn", "amazonaws.com.cn",
}
TWO_LEVEL_SUFFIXES = {"com.np", "org.np", "net.np", "edu.np", "gov.np", "co.in", "co.uk", "com.au", "co.jp", "com.cn"}
FREE_MAIL = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "proton.me", "protonmail.com", "icloud.com", "aol.com"}
