"""Recovery checklists and support contacts, in English and Nepali.

Contacts were read from the organisations' own pages on 2026-12-26. Re-check before launch.
"""

CHECKED_ON = "2026-12-26"

CONTACTS = {
    "police": {
        "name": ("Nepal Police Cyber Bureau", "नेपाल प्रहरी साइबर ब्यूरो"),
        "phones": ["01-5319044", "9851286770"], "email": "cyberbureau@nepalpolice.gov.np",
        "url": "https://cyberbureau.nepalpolice.gov.np/",
    },
    "police_control": {
        "name": ("Police emergency", "प्रहरी आपतकालीन"), "phones": ["100"], "email": None,
        "url": "https://www.nepalpolice.gov.np/",
    },
    "esewa": {
        "name": ("eSewa support", "eSewa सहायता"), "phones": ["1660-01-02121", "01-5970121"],
        "email": "csd@esewa.com.np", "url": "https://blog.esewa.com.np/terms-and-conditions",
    },
    "khalti": {
        "name": ("Khalti support (use the number shown in the app)", "Khalti सहायता (एपमा देखिएको नम्बर प्रयोग गर्नुहोस्)"),
        "phones": [], "email": None, "url": "https://khalti.com/",
    },
}

EVIDENCE = [
    ("Take screenshots of messages, profiles, numbers and payment records.", "सन्देश, प्रोफाइल, नम्बर र भुक्तानी अभिलेखको स्क्रिनसट लिनुहोस्।"),
    ("Note the date, time, amount and transaction ID.", "मिति, समय, रकम र कारोबार ID टिप्नुहोस्।"),
    ("Do not delete chats, emails or call logs.", "च्याट, इमेल वा कल लग नमेटाउनुहोस्।"),
    ("Never include your OTP, PIN or password in a complaint.", "उजुरीमा आफ्नो OTP, PIN वा पासवर्ड कहिल्यै नलेख्नुहोस्।"),
]

INCIDENTS: dict[str, dict] = {
    "money": {
        "title": ("I transferred money", "मैले पैसा पठाएँ"),
        "contacts": ["esewa", "khalti", "police", "police_control"],
        "steps": [
            ("Call your bank or wallet now. Ask them to hold or trace the transaction.", "तुरुन्त बैंक वा वालेटमा फोन गरी कारोबार रोक्न वा पत्ता लगाउन भन्नुहोस्।"),
            ("Write down the transaction ID, amount, time and receiver details.", "कारोबार ID, रकम, समय र पाउनेको विवरण लेख्नुहोस्।"),
            ("Do not pay anyone who promises to recover your money for a fee.", "शुल्क लिएर पैसा फिर्ता गराइदिने भन्नेलाई नतिर्नुहोस्।"),
            ("File a complaint with the Cyber Bureau or the nearest police office.", "साइबर ब्यूरो वा नजिकको प्रहरी कार्यालयमा उजुरी दिनुहोस्।"),
            ("Ask your bank for a written record of your report.", "बैंकसँग तपाईंको रिपोर्टको लिखित प्रमाण माग्नुहोस्।"),
        ],
    },
    "otp": {
        "title": ("I shared an OTP", "मैले OTP दिएँ"),
        "contacts": ["esewa", "khalti", "police"],
        "steps": [
            ("Open the official app and change your password and MPIN now.", "आधिकारिक एप खोलेर अहिले नै पासवर्ड र MPIN फेर्नुहोस्।"),
            ("Call the bank or wallet and ask them to freeze the account if needed.", "बैंक वा वालेटमा फोन गरी आवश्यक परे खाता रोक्का गर्न भन्नुहोस्।"),
            ("Log out all other devices and remove unknown ones.", "अन्य सबै यन्त्रबाट लगआउट गरी अपरिचित यन्त्र हटाउनुहोस्।"),
            ("Check recent transactions for anything you did not make.", "आफूले नगरेको कारोबार छ कि जाँच्नुहोस्।"),
            ("Report the number or message that asked for the code.", "कोड माग्ने नम्बर वा सन्देश रिपोर्ट गर्नुहोस्।"),
        ],
    },
    "password": {
        "title": ("I entered my password", "मैले पासवर्ड हालेँ"),
        "contacts": ["police"],
        "steps": [
            ("Change the password from the official site or app, on a device you trust.", "भरपर्दो यन्त्रबाट आधिकारिक साइट वा एपमा पासवर्ड फेर्नुहोस्।"),
            ("Change it everywhere else you used the same password.", "उही पासवर्ड प्रयोग भएका अन्य सबै ठाउँमा पनि फेर्नुहोस्।"),
            ("Turn on two-step verification.", "दुई-चरण प्रमाणीकरण खोल्नुहोस्।"),
            ("Sign out of all sessions and check recovery email and phone.", "सबै सेसनबाट बाहिरिएर रिकभरी इमेल र फोन जाँच्नुहोस्।"),
        ],
    },
    "malware": {
        "title": ("I downloaded suspicious software", "मैले संदिग्ध सफ्टवेयर डाउनलोड गरेँ"),
        "contacts": ["police"],
        "steps": [
            ("Disconnect the device from Wi-Fi and mobile data.", "यन्त्रको Wi-Fi र मोबाइल डाटा बन्द गर्नुहोस्।"),
            ("Uninstall the app. Remove its device-admin and accessibility permissions.", "एप हटाउनुहोस्; यसको device admin र accessibility अनुमति हटाउनुहोस्।"),
            ("Run a scan with a trusted security tool such as Play Protect.", "Play Protect जस्ता भरपर्दो उपकरणले स्क्यान गर्नुहोस्।"),
            ("From a different device, change banking, wallet and email passwords.", "अर्को यन्त्रबाट बैंक, वालेट र इमेलका पासवर्ड फेर्नुहोस्।"),
            ("If problems continue, back up personal files and reset the device.", "समस्या रहे निजी फाइल ब्याकअप गरी यन्त्र रिसेट गर्नुहोस्।"),
        ],
    },
    "account": {
        "title": ("Someone accessed my account", "कसैले मेरो खातामा पहुँच गर्‍यो"),
        "contacts": ["police", "esewa"],
        "steps": [
            ("Use the service's official account-recovery page.", "सेवाको आधिकारिक खाता रिकभरी पृष्ठ प्रयोग गर्नुहोस्।"),
            ("Once back in, change the password and sign out all devices.", "पहुँच पाएपछि पासवर्ड फेरी सबै यन्त्रबाट लगआउट गर्नुहोस्।"),
            ("Secure your email first, since it can reset other accounts.", "पहिले इमेल सुरक्षित गर्नुहोस्; यसले अन्य खाता रिसेट गर्न सक्छ।"),
            ("Warn contacts not to trust money requests from your account.", "तपाईंको खाताबाट आएका पैसा माग नपत्याउन सम्पर्कहरूलाई भन्नुहोस्।"),
            ("Report the takeover to the platform and the Cyber Bureau.", "प्लेटफर्म र साइबर ब्यूरोलाई रिपोर्ट गर्नुहोस्।"),
        ],
    },
    "impersonation": {
        "title": ("Someone is impersonating me", "कसैले मेरो नक्कल गर्दैछ"),
        "contacts": ["police"],
        "steps": [
            ("Screenshot the fake profile and copy its link before reporting it.", "रिपोर्ट गर्नुअघि नक्कली प्रोफाइलको स्क्रिनसट र लिंक राख्नुहोस्।"),
            ("Report the profile for impersonation on that platform.", "त्यस प्लेटफर्ममा नक्कल गरेको भनी रिपोर्ट गर्नुहोस्।"),
            ("Tell friends and family through a channel you control.", "आफ्नो नियन्त्रणको माध्यमबाट साथी र परिवारलाई जानकारी दिनुहोस्।"),
            ("Make your friends list and personal details private.", "साथीहरूको सूची र निजी विवरण गोप्य राख्नुहोस्।"),
            ("File a complaint with the Cyber Bureau.", "साइबर ब्यूरोमा उजुरी दिनुहोस्।"),
        ],
    },
    "blackmail": {
        "title": ("Someone is threatening to share my pictures or secrets", "कसैले मेरो तस्बिर वा गोप्य कुरा फैलाउने धम्की दिँदैछ"),
        "contacts": ["police", "police_control"],
        "steps": [
            ("You did nothing wrong and you are not alone. Tell one person you trust now.", "तपाईंको गल्ती होइन र तपाईं एक्लो हुनुहुन्न। अहिले नै विश्वास लागेको एक जनालाई भन्नुहोस्।"),
            ("Do not pay and do not send more pictures. Paying usually brings more demands.", "पैसा नदिनुहोस् र थप तस्बिर नपठाउनुहोस्। पैसा दिएपछि प्रायः थप माग आउँछ।"),
            ("Screenshot the threats, the profile and its link before you block the person.", "ब्लक गर्नुअघि धम्की, प्रोफाइल र त्यसको लिंकको स्क्रिनसट लिनुहोस्।"),
            ("Report the account inside the app, then block it. Make your friends list private.", "एपभित्रै खाता रिपोर्ट गरी ब्लक गर्नुहोस्। साथीहरूको सूची गोप्य राख्नुहोस्।"),
            ("Free services can stop private pictures being shared on many apps: StopNCII.org if you are 18 or older, takeitdown.ncmec.org if you were under 18 in the picture.",
             "निजी तस्बिर धेरै एपमा फैलिन नदिने निःशुल्क सेवा छन्: १८ वर्ष वा माथि भए StopNCII.org, तस्बिरमा १८ वर्षभन्दा कम भए takeitdown.ncmec.org।"),
            ("File a complaint with the Cyber Bureau. If you feel in danger, call 100.", "साइबर ब्यूरोमा उजुरी दिनुहोस्। खतरा महसुस भए १०० मा फोन गर्नुहोस्।"),
        ],
    },
}


def incident_view(incident_type: str, lang: str) -> dict:
    i = 1 if lang == "ne" else 0
    data = INCIDENTS[incident_type]
    contacts = [{**CONTACTS[key], "name": CONTACTS[key]["name"][i]} for key in data["contacts"]]
    return {
        "success": True, "incident_type": incident_type, "title": data["title"][i],
        "steps": [s[i] for s in data["steps"]], "evidence": [e[i] for e in EVIDENCE],
        "contacts": contacts, "contacts_checked_on": CHECKED_ON,
    }
