"""The Cyber Safety Score: nine questions a person answers about themselves. Every point is explained and nothing is random.

An answer is worth 0, 1 or 2 out of 2. Each area has a weight, and the weights add up to 100.
"""

BANDS = [(80, "strong"), (60, "good"), (40, "improve"), (0, "critical")]

# area: weight, name, question, three answers (0, 1 and 2 points), what to do, the reason
AREAS: dict[str, dict] = {
    "password": {
        "weight": 15, "name": ("Password habits", "पासवर्ड बानी"),
        "ask": ("How do you use passwords?", "तपाईं पासवर्ड कसरी प्रयोग गर्नुहुन्छ?"),
        "answers": [("I use the same one in many places", "धेरै ठाउँमा एउटै पासवर्ड प्रयोग गर्छु"),
                    ("A few different ones", "केही फरक-फरक पासवर्ड छन्"),
                    ("A different, long one for every account", "हरेक खातामा फरक र लामो पासवर्ड छ")],
        "do": [("Give your email, bank and wallet each their own long password.", "इमेल, बैंक र वालेटमा छुट्टाछुट्टै लामो पासवर्ड राख्नुहोस्।"),
               ("Use a password manager, so you do not have to remember them all.", "सबै सम्झिनु नपरोस् भन्न पासवर्ड म्यानेजर प्रयोग गर्नुहोस्।")],
        "why": ("If one website leaks a reused password, every account with it is open.", "एउटै पासवर्ड एउटा साइटबाट चुहिए त्यही पासवर्ड भएका सबै खाता खुल्छन्।"),
    },
    "twofactor": {
        "weight": 15, "name": ("Two-step sign-in", "दुई-चरण प्रमाणीकरण"),
        "ask": ("Where is two-step sign-in (2FA) turned on?", "दुई-चरण प्रमाणीकरण (2FA) कहाँ खोल्नुभएको छ?"),
        "answers": [("Nowhere, or I do not know", "कतै छैन, वा थाहा छैन"), ("On some accounts", "केही खातामा"),
                    ("On email, social media and money apps", "इमेल, सामाजिक सञ्जाल र पैसाका एपमा")],
        "do": [("Turn on two-step sign-in for your main email first.", "पहिले मुख्य इमेलमा दुई-चरण प्रमाणीकरण खोल्नुहोस्।"),
               ("Then turn it on for Facebook, WhatsApp and your other accounts.", "त्यसपछि Facebook, WhatsApp र अन्य खातामा खोल्नुहोस्।")],
        "why": ("With it on, a stolen password alone is not enough to get in.", "यो खुला भए चोरिएको पासवर्डले मात्र खाता खुल्दैन।"),
    },
    "email": {
        "weight": 12, "name": ("Email security", "इमेल सुरक्षा"),
        "ask": ("Do you know who can get into your main email?", "तपाईंको मुख्य इमेलमा कसको पहुँच छ, थाहा छ?"),
        "answers": [("I have never checked", "कहिल्यै जाँचेको छैन"), ("My recovery phone or email may be old", "रिकभरी फोन वा इमेल पुरानो हुन सक्छ"),
                    ("Recovery details and signed-in devices are up to date", "रिकभरी विवरण र लगइन भएका यन्त्र जाँचेको छु")],
        "do": [("Check the recovery phone and email of your main email account.", "मुख्य इमेलको रिकभरी फोन र इमेल जाँच्नुहोस्।"),
               ("Look at the signed-in devices and remove any you do not know.", "लगइन भएका यन्त्र हेरेर नचिनेको हटाउनुहोस्।")],
        "why": ("Whoever controls your email can reset your other passwords.", "तपाईंको इमेल जसको हातमा छ, उसले अन्य पासवर्ड फेर्न सक्छ।"),
    },
    "social": {
        "weight": 10, "name": ("Social media privacy", "सामाजिक सञ्जाल गोपनीयता"),
        "ask": ("Who can see your posts and friends list?", "तपाईंका पोस्ट र साथीहरूको सूची कसले देख्छ?"),
        "answers": [("Everyone, or I do not know", "सबैले, वा थाहा छैन"), ("Some of it is public", "केही कुरा सार्वजनिक छन्"),
                    ("Only people I know", "मैले चिनेका मान्छेले मात्र")],
        "do": [("Set your posts and friends list to Friends only.", "पोस्ट र साथीहरूको सूची ‘Friends’ मात्र राख्नुहोस्।"),
               ("Remove your phone number and birthday from your public profile.", "सार्वजनिक प्रोफाइलबाट फोन नम्बर र जन्ममिति हटाउनुहोस्।")],
        "why": ("Public details help people copy your profile or guess your answers.", "सार्वजनिक विवरणले नक्कली प्रोफाइल बनाउन सजिलो हुन्छ।"),
    },
    "device": {
        "weight": 10, "name": ("Device protection", "यन्त्र सुरक्षा"),
        "ask": ("How is your phone protected?", "तपाईंको फोन कसरी सुरक्षित छ?"),
        "answers": [("No screen lock, or apps from links", "स्क्रिन लक छैन, वा लिंकबाट एप राख्छु"), ("Screen lock, but updates wait", "स्क्रिन लक छ, तर अपडेट ढिलो गर्छु"),
                    ("Screen lock, updates on, apps from the official store", "स्क्रिन लक, अपडेट र आधिकारिक स्टोरका एप मात्र")],
        "do": [("Set a screen lock and install the updates that are waiting.", "स्क्रिन लक राख्नुहोस् र बाँकी अपडेट गर्नुहोस्।"),
               ("Remove apps you did not get from the official store.", "आधिकारिक स्टोरबाट नल्याएका एप हटाउनुहोस्।")],
        "why": ("Apps sent by link or chat can read your messages and codes.", "लिंक वा च्याटबाट आएका एपले सन्देश र कोड पढ्न सक्छन्।"),
    },
    "wallet": {
        "weight": 14, "name": ("Digital wallet and bank", "डिजिटल वालेट र बैंक"),
        "ask": ("How do you protect your wallet and mobile banking?", "वालेट र मोबाइल बैंकिङ कसरी सुरक्षित राख्नुहुन्छ?"),
        "answers": [("Someone else knows my PIN, or I have shared a code", "अरूलाई PIN थाहा छ, वा कोड दिएको छु"), ("I keep it secret but do not look at the history", "गोप्य राख्छु, तर कारोबार हेर्दिनँ"),
                    ("PIN is mine alone, and I check payments often", "PIN मलाई मात्र थाहा छ, कारोबार नियमित हेर्छु")],
        "do": [("Change your MPIN if anyone else knows it.", "अरू कसैलाई थाहा भए MPIN फेर्नुहोस्।"),
               ("Turn on payment alerts and look at your statement every week.", "कारोबार सूचना खोल्नुहोस् र हरेक हप्ता विवरण हेर्नुहोस्।")],
        "why": ("Money a scammer has taken is hard to get back, so noticing it early matters.", "ठगले लगेको पैसा फिर्ता ल्याउन गाह्रो हुन्छ, त्यसैले चाँडै थाहा पाउनु जरुरी छ।"),
    },
    "scam": {
        "weight": 12, "name": ("Scam awareness", "ठगीको पहिचान"),
        "ask": ("A message says you won a prize and asks for a code. What do you do?", "‘पुरस्कार जित्नुभयो, कोड पठाउनुहोस्’ भन्ने सन्देश आए के गर्नुहुन्छ?"),
        "answers": [("Send the code or open the link", "कोड पठाउँछु वा लिंक खोल्छु"), ("Ask the sender if it is real", "पठाउनेलाई साँचो हो कि सोध्छु"),
                    ("Ignore it and check in the official app myself", "वास्ता गर्दिनँ, आधिकारिक एपमा आफैँ हेर्छु")],
        "do": [("Never give a code to anyone, even if they say they are from the bank.", "बैंकबाट हुँ भने पनि कसैलाई कोड नदिनुहोस्।"),
               ("Check every surprise offer in the official app, opened by you.", "अचानक आएको प्रस्ताव आफैँले खोलेको आधिकारिक एपमा जाँच्नुहोस्।")],
        "why": ("The person who sent a scam will always say it is real.", "ठगी सन्देश पठाउनेले सधैँ साँचो हो भन्छ।"),
    },
    "breach": {
        "weight": 6, "name": ("Breach preparedness", "डेटा लिकको तयारी"),
        "ask": ("Have you checked whether your email was in a data leak?", "तपाईंको इमेल डेटा लिकमा परेको छ कि जाँच्नुभएको छ?"),
        "answers": [("Never", "कहिल्यै छैन"), ("Once, but I changed nothing", "एक पटक, तर केही फेरिनँ"), ("Yes, and I changed the passwords", "छ, र पासवर्ड पनि फेरेँ")],
        "do": [("Check your email in Check data breach, then change any leaked password.", "‘डेटा लिक जाँच’ मा इमेल जाँच्नुहोस् र लिक भएको पासवर्ड फेर्नुहोस्।")],
        "why": ("Leaked passwords are tried on other websites.", "लिक भएका पासवर्ड अन्य वेबसाइटमा पनि प्रयोग गरेर हेरिन्छ।"),
    },
    "exposure": {
        "weight": 6, "name": ("Personal information online", "अनलाइनमा भएको व्यक्तिगत विवरण"),
        "ask": ("Can people find your phone number, address or ID photo online?", "तपाईंको फोन नम्बर, ठेगाना वा परिचयपत्रको फोटो अनलाइनमा भेटिन्छ?"),
        "answers": [("Yes", "भेटिन्छ"), ("I have not looked", "हेरेको छैन"), ("I looked and removed what I could", "हेरेर सकेको हटाएको छु")],
        "do": [("Search your own name and number, then ask for removal of what you find.", "आफ्नो नाम र नम्बर खोज्नुहोस्, भेटिएको विवरण हटाउन अनुरोध गर्नुहोस्।")],
        "why": ("Real details make a scam call sound true.", "साँचो विवरणले ठगी फोन पत्यारलाग्दो बनाउँछ।"),
    },
}
assert sum(area["weight"] for area in AREAS.values()) == 100

LESSONS = [  # fills the seven-day plan when fewer than seven things are left to do
    ("Read today's scam news on this site with one family member.", "परिवारको एक जनासँग यस साइटको आजको ठगी समाचार पढ्नुहोस्।"),
    ("Save the Cyber Bureau's number, 01-5319044, in your phone.", "साइबर ब्यूरोको नम्बर 01-5319044 फोनमा सुरक्षित राख्नुहोस्।"),
    ("Practise with the safety quiz.", "सुरक्षा क्विजमा अभ्यास गर्नुहोस्।"),
    ("Show an older relative how to refuse a request for a code.", "घरका ज्येष्ठ सदस्यलाई कोड माग्दा कसरी नाइँ भन्ने सिकाउनुहोस्।"),
    ("Check the apps on your phone and remove the ones you do not use.", "फोनका एप हेरेर नचाहिने हटाउनुहोस्।"),
    ("Back up your photos and papers in a second place.", "फोटो र कागजात अर्को ठाउँमा पनि सुरक्षित राख्नुहोस्।"),
    ("Answer these questions again and see what changed.", "यी प्रश्नको फेरि उत्तर दिनुहोस् र के फेरियो हेर्नुहोस्।"),
]


def questions(lang: str) -> list[dict]:
    i = 1 if lang == "ne" else 0
    return [{"id": key, "name": area["name"][i], "ask": area["ask"][i], "answers": [a[i] for a in area["answers"]], "weight": area["weight"]}
            for key, area in AREAS.items()]


def grade(answers: dict[str, int], lang: str) -> dict:
    """The score, how it is made up, and what to do next: the areas that lost most points come first."""
    i = 1 if lang == "ne" else 0
    areas = [{"id": key, "name": area["name"][i], "points": round(area["weight"] * answers[key] / 2, 1), "of": area["weight"]}
             for key, area in AREAS.items()]
    score = round(sum(area["points"] for area in areas))
    weakest = sorted((area for area in areas if answers[area["id"]] < 2), key=lambda area: area["points"] - area["of"])
    return {"score": score, "band": next(name for floor, name in BANDS if score >= floor), "areas": areas,
            "advice": [{"id": f"{area['id']}.{n}", "area": area["name"], "text": text[i], "why": AREAS[area["id"]]["why"][i]}
                       for area in weakest for n, text in enumerate(AREAS[area["id"]]["do"])]}


def week(answers: dict[str, int], lang: str) -> list[str]:
    """Seven days: the most useful steps first, then general practice."""
    i = 1 if lang == "ne" else 0
    steps = [item["text"] for item in grade(answers, lang)["advice"]][:6]
    return [*steps, *[lesson[i] for lesson in LESSONS[:6 - len(steps)]], LESSONS[-1][i]]
