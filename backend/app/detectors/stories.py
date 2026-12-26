"""Scam stories: several clues that are harmless alone and a known scam together, in English, Nepali and Romanised Nepali.

A story counts only when every one of its clues is in the message, which keeps everyday messages about parcels, loans,
new numbers and police from being flagged.
"""
import re

FLAGS = re.IGNORECASE
MONEY = (r"(?:\brs\.?|\bnpr|रु\.?|रू\.?|रुपैयाँ|\$)\s?[\d०-९][\d०-९,.]*|\b\d[\d,]{2,}\b(?!\s?(?:gb|mb|km|am|pm))|[०-९][०-९,]{2,}|हजार|लाख|\bhajar\b|\blakhs?\b"
         r"|\bmoney\b|\bpaisa\b|पैसा|रकम|\bcash\b")
# Asking the reader to pay. "I sent" and "was paid" do not match.
PAY = (r"\b(?:pay|send|transfer|deposit|clear)\b(?!\s+(?:was|is|has|at any)\b)|\badvance\b|\bneed\b|\bhelp me with\b|\bpath?ai?\s?d[ie]\w*|\bpathau\w*|\btir(?:nu|na|nus)\b\w*"
       r"|\bhal(?:nu|nus|idinu)\w*|\besewa gar(?:nus|nu|dinu)\w*|\bchahiyo\b|\blag(?:cha|chha)\b|\bparcha\b"
       r"|पठाउनु[\u0900-\u0963]*|पठाइदि[\u0900-\u0963]*|तिर्नु[\u0900-\u0963]*|तिरे(?:पछि|र)|बुझाउनु[\u0900-\u0963]*|चाहियो|लाग्छ")
FEE = (r"\b(?:registration|processing|training|insurance|file|security|customs?|clearance|activation|membership|kit|medical|visa|tax)\b[^.!?।\n]{0,16}"
       r"\b(?:fees?|charges?|deposit|kit|duty|tax|shulka)\b|\b(?:fee|charge|shulka)\b[^.!?।\n]{0,20}\b(?:advance|first|pahila)\b|\bcharge of\b"
       r"|(?:दर्ता|तालिम|बीमा|भन्सार|कर|प्रशोधन|फाइल|सेक्युरिटी)\s?(?:शुल्क|दस्तुर|रकम)|\bfile charge\b|\btraining kit\b")
NEW_NUMBER = (r"\b(?:new|different|friend'?s) (?:number|phone|sim)\b|\b(?:lost|broke|broken|dropped)\b[^.!?\n]{0,12}\bphone\b|\bphone\b[^.!?\n]{0,14}\b(?:fell|broke|lost|stolen|broken)\b"
              r"|\bnaya (?:number|no|ho|sim)\b|\bnumber (?:change|naya)\b|नयाँ नम्बर|नम्बर (?:फेरि|परिवर्तन)[\u0900-\u0963]*")
CODE = r"\b(?:\d|six|four|५|६)[- ]?(?:digit|anka?)\b[^.!?\n]{0,12}\b(?:code|number|otp)\b|\bcode\b|\botp\b|अंकको कोड|कोड|ओटीपी"

# code -> lists of clues; a message fits a list when each clue is found somewhere in it
STORIES: dict[str, list[tuple[str, ...]]] = {
    "family_emergency": [
        (NEW_NUMBER, PAY, MONEY, r"\b(?:urgent\w*|quick\w*|emergency|asap|now|soon|explain later|return|tomorrow|please|chito|aile|ahile|bholi|firta)\b|तुरुन्त|चाँडो|फिर्ता|भोलि"),
        (r"\b(?:accident|hospital|arrested|kidnap\w*|police station)\b|समातिए|पक्राउ|दुर्घटना|अस्पताल", r"\b(?:son|daughter|brother|sister|husband|mother|father|chora|chori)\b|छोरा|छोरी|भाइ|बहिनी|श्रीमान",
         PAY, r"\b(?:urgent\w*|immediately|quick\w*|now|turunta?i?|chito)\b|तुरुन्त|छुटाउ|तत्काल"),
    ],
    "blackmail": [
        (r"\b(?:private|nude|naked|intimate|sex\w*|your)\b[^.!?\n]{0,16}\b(?:videos?|photos?|pictures?|recording|video call)\b|\b(?:video|photo) call\b[^.!?\n]{0,20}\brecorded\b|(?:निजी|नाङ्गो|अश्लील)[^.!?।\n]{0,16}(?:भिडियो|फोटो|तस्बिर)|\b(?:timro|hajur ko|tero)\b[^.!?\n]{0,16}\b(?:video|photo)\b",
         PAY, r"\b(?:or|otherwise|else|natra)\b|नत्र|\bviral\b|भाइरल", r"\b(?:friends|family|facebook|everyone|contacts|viral|public|internet|post|leak|sathi)\b|साथी|परिवार|भाइरल|फेसबुक"),
    ],
    "official_threat": [
        (r"\b(?:police|cib|cyber bureau|court|customs|officer|cbi|interpol|tax office|prahari)\b|प्रहरी|सीआईबी|अदालत|साइबर ब्यूरो",
         r"\b(?:case|crime|money laundering|arrest\w*|warrant|illegal|drugs?|registered on your|used in)\b|मुद्दा|पक्राउ|अपराध|गैरकानुनी",
         r"\b(?:stay on|do not (?:disconnect|tell|hang|inform)|don'?t (?:disconnect|tell|hang)|video call|safe account|transfer|pay|settle|verify your (?:account|identity))\b|कसैलाई नभन्नु|फोन नकाट्नु|पठाउनु|तिर्नु"),
    ],
    "service_cutoff": [
        (r"\b(?:electricity|power|nea|water|internet|line|sim|connection|batti|bijuli)\b|बिजुली|लाइन|बत्ती|सिम|खानेपानी",
         r"\b(?:will be|be|going to be|huda?i cha|huncha)\s*(?:disconnected|cut|blocked|closed|stopped|banda)?\b[^.!?\n]{0,12}|\bbanda hud\w*|काटिने[\u0900-\u0963]*|बन्द हुने[\u0900-\u0963]*|बन्द हुँदै[\u0900-\u0963]*",
         r"\b(?:disconnected|cut off|cut in|be cut|blocked|banda)\b|काटिने|बन्द हु",
         r"\b(?:tonight|today|within|in \d+ hours?|in one hour|immediately|now|aaja|aja)\b|आज|तुरुन्त",
         r"\b(?:call|contact|click|link|dial)\b|फोन गर्नु|सम्पर्क|लिंक|क्लिक"),
    ],
    "parcel_fee": [
        (r"\b(?:parcels?|package|courier|shipment|gift box)\b|पार्सल|कुरियर", rf"{FEE}|\bcustoms?\b[^.!?\n]{{0,12}}\d|भन्सार[^.!?।\n]{{0,12}}(?:शुल्क|महसुल)", PAY),
        (r"\b(?:parcels?|package|courier|shipment)\b|पार्सल", r"\b(?:held|on hold|release|redeliver\w*|waiting|undeliver\w*)\b|रोकिएको", PAY, MONEY),
    ],
    "loan_fee": [
        (r"\bloans?\b|\brin\b|लोन|ऋण|कर्जा", r"\b(?:no (?:documents?|collateral|guarantor)|without (?:documents?|collateral)|instant|approved|in \d+ min\w*|kagaj\w* (?:chahi\w*|bina))\b|कागजात चाहिँदैन|बिना धितो|मिनेटमा|स्वीकृत",
         rf"{FEE}|\badvance\b|\bfirst\b|\bpahila\b|पहिले"),
    ],
    "job_fee": [
        (r"\b(?:job|hiring|vacancy|selected|shortlisted|work visa|data entry|kaam|kam|kamau\w*|earn|visa)\b|जागिर|काम|कमाउ|रोजगारी|भिसा", rf"{FEE}|\badvance\b[^.!?\n]{{0,20}}\b(?:seat|book|visa|pay)\b|\bdeposit\b[^.!?\n]{{0,16}}\d", PAY,
         r"\b(?:from home|per month|per day|daily|monthly|guaranteed?|no interview|no ielts|seat|confirm(?:ed)?|shortlisted|mahina|ghar(?: mai)?|start|suru)\b|घरमै|घर बसी|दैनिक|मासिक|सुरुमा|पक्का"),
        (r"\b(?:visa|poland|romania|croatia|japan|korea|dubai|canada|australia|europe|malta)\b|भिसा", r"\b(?:no interview|no ielts|100 ?%|guarante\w*|ready in)\b|ग्यारेन्टी|पक्का", r"\b(?:advance|deposit|send|pay)\b|अग्रिम|पठाउनु", MONEY),
    ],
    "task_job": [
        (r"\b(?:like|subscribe|rate|review|follow)\w*\b[^.!?\n]{0,24}\b(?:videos?|youtube|channels?|posts?|products?|hotels?|google maps?|tiktok)\b|\bsimple tasks?\b", r"\bearn\w*\b|\bkamau\w*|\bpaid\b|कमाउ", MONEY),
    ],
    "fast_profit": [
        (r"\b(?:invest\w*|deposit|put|halnu\w*|trading|crypto|bitcoin|usdt|forex|vip|bot)\b|लगानी|ट्रेडिङ", r"\b\d+(?:\.\d+)? ?% (?:profit|return|daily|per day|a day)|\bget \d[\d,]+ in \d+ (?:days?|weeks?|hours?)|\bevery day\b[^.!?\n]{0,20}\bprofit\b|\bdaily (?:profit|withdraw\w*|return)|\bin (?:one|1|a) week\b|\b(?:1|ek) (?:hapta|din|mahina)\b|एक हप्तामा|दैनिक नाफा|दोब्बर",
         r"\b(?:profit|return|double|triple|get|withdraw\w*|earned|paun\w*)\b|नाफा|दोब्बर|पाउनु"),
        (r"\b(?:paisa|money)\b[^.!?\n]{0,16}\bdouble\b|\bdouble\b[^.!?\n]{0,16}\b(?:paisa|money)\b|पैसा[^.!?।\n]{0,16}दोब्बर",),
    ],
    "code_trick": [
        (CODE, r"\bby mistake\b|\bwrongly\b|\bgalti\b|गल्ती", r"\b(?:send|tell|give|share|forward|bhann?u\w*|pathau\w*|dinu\w*)\b|भन्नु|पठाउ|दिनु"),
        (r"\bwhatsapp\b|\bfacebook\b|\binstagram\b", r"\b(?:reply|send|tell|share)\b[^.!?\n]{0,24}\bcode\b", r"\b(?:registered|suspicious|keep your account|verify|support|vote)\b"),
        (r"\bvote\b|\bvoting\b|भोट", r"\b(?:code|number and code|log ?in)\b|कोड", r"\blink\b|\bclick\b|bit\.ly|https?:|\benter\b|लिंक"),
        (r"\b(?:enter|type|put|hal\w*)\b[^.!?\n]{0,16}\b(?:m?pin)\b", r"\b(?:receive|get|accept)\b[^.!?\n]{0,16}|\bpaun\w*", r"\bqr\b|\bscan\b|\bpayment\b"),
    ],
    "card_details": [
        (r"\b(?:atm|card|bank)\b|एटीएम|कार्ड|बैंक", r"\bcard (?:ko )?number\b|\bcvv\b|कार्डको नम्बर", r"\bpin\b|\bcvv\b|\bexpiry\b|पिन", r"\b(?:tell|send|give|share|provide|bhann?u\w*|dinu\w*|pathau\w*)\b|भन्नु|दिनु|पठाउ"),
    ],
    "refund_trick": [
        (r"\b(?:by mistake|mistakenly|wrongly|galti(?: le)?)\b|गल्तीले", r"\b(?:sent|transferred|gayo|pathaye\w*|deposited)\b|गयो|पठाएँ|पठाए", r"\b(?:return|refund|send (?:it )?back|firta)\b|फिर्ता"),
    ],
    "romance_story": [
        (r"\b(?:dear|my love|darling|honey|i love you)\b", r"\b(?:army|captain|soldier|doctor|engineer|syria|abroad|visit you|my card|box of|dollars|widow|inheritance)\b", r"\b(?:help|need|send|ticket|receive|pay)\b", rf"{MONEY}|\bdollars\b|\bbox\b"),
    ],
    "prepaid_only": [
        (r"\b(?:full (?:advance )?payment|advance payment|pay (?:first|in advance))\b|पूरा अग्रिम", r"\bno (?:cash on delivery|cod)\b|\bonly today\b|\btoday only\b|\blimited\b|आज मात्र"),
        (r"\b(?:iphones?|laptops?|bikes?|ps5|macbook)\b", r"\badvance\b", r"\b(?:only today|offer|discount|no cash on delivery)\b"),
    ],
    "page_threat": [
        (r"\b(?:facebook|instagram|meta|tiktok|youtube|your page)\b|फेसबुक", r"\b(?:disabled|deleted|removed|suspended|unpublished|copyright|community standards)\b", r"\b(?:appeal|confirm|verify|review)\b[^.!?\n]{0,20}(?:here|link|:|\w+\.\w+)"),
    ],
}
COMPILED = {code: [tuple(re.compile(clue, FLAGS) for clue in story) for story in stories] for code, stories in STORIES.items()}
# Advice and news about scams name the same things.
WARNING = re.compile(r"\b(?:beware|be careful of|scam alert|warns?|awareness)\b|सावधान", FLAGS)


def match(text: str) -> list[tuple[str, str]]:
    """(code, evidence) for every story that fits. The evidence is an exact piece of the text."""
    if WARNING.search(text):
        return []
    found = []
    for code, stories in COMPILED.items():
        for story in stories:
            hits = [clue.search(text) for clue in story]
            if all(hits):
                found.append((code, hits[0].group(0).strip()))
                break
    return found
