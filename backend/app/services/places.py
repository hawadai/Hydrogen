"""Which provinces a news story names, from district and city names in English and Nepali.

A named place says where the story is set or where someone was arrested. It is not a measure of how much fraud happens
there, and a story that names no place is simply left off the map."""
import re

# province: (English names, Nepali names). Names that are also everyday words or surnames are left out.
PLACES = {
    "koshi": ("koshi province|taplejung|panchthar|ilam|jhapa|morang|sunsari|dhankuta|terhathum|sankhuwasabha|solukhumbu"
              "|okhaldhunga|khotang|udayapur|biratnagar|dharan|itahari|birtamod|damak",
              "कोशी प्रदेश|ताप्लेजुङ|पाँचथर|इलाम|झापा|मोरङ|सुनसरी|धनकुटा|तेह्रथुम|संखुवासभा|सोलुखुम्बु|ओखलढुंगा|खोटाङ|उदयपुर"
              "|विराटनगर|धरान|इटहरी|बिर्तामोड|दमक"),
    "madhesh": ("madhesh?|saptari|siraha|dhanusha|mahottari|sarlahi|rautahat|bara|parsa|janakpur|birgunj|lahan",
                "मधेश|मधेस|सप्तरी|सिरहा|धनुषा|महोत्तरी|सर्लाही|रौतहट|बारा|पर्सा|जनकपुर|वीरगञ्ज|वीरगंज|बीरगन्ज|लहान"),
    "bagmati": ("bagmati province|kathmandu|lalitpur|bhaktapur|kavre(?:palanchok)?|sindhupalchok|dolakha|ramechhap|sindhuli"
                "|makwanpur|chitwan|dhading|nuwakot|rasuwa|hetauda|bharatpur|nagarjun|kirtipur|budhanilkantha|thamel",
                "बागमती प्रदेश|काठमाडौं|काठमाडौँ|काठमाण्डौ|ललितपुर|भक्तपुर|काभ्रे|काभ्रेपलाञ्चोक|सिन्धुपाल्चोक|दोलखा|रामेछाप|सिन्धुली"
                "|मकवानपुर|चितवन|धादिङ|नुवाकोट|रसुवा|हेटौंडा|हेटौँडा|भरतपुर|नागार्जुन|कीर्तिपुर|बूढानीलकण्ठ|ठमेल"),
    "gandaki": ("gandaki province|pokhara|kaski|gorkha|lamjung|tanahun|syangja|manang|mustang|myagdi|baglung|nawalpur",
                "गण्डकी प्रदेश|पोखरा|कास्की|गोरखा|लमजुङ|तनहुँ|स्याङ्जा|मनाङ|मुस्ताङ|म्याग्दी|बागलुङ|नवलपुर"),
    "lumbini": ("lumbini|butwal|bhairahawa|rupandehi|kapilvastu|arghakhanchi|palpa|gulmi|parasi|dang|banke|bardiya|pyuthan"
                "|rolpa|nepalgunj|ghorahi|tulsipur",
                "लुम्बिनी|बुटवल|भैरहवा|रुपन्देही|कपिलवस्तु|अर्घाखाँची|पाल्पा|गुल्मी|परासी|दाङ|बाँके|बर्दिया|प्युठान|रोल्पा|नेपालगञ्ज"
                "|नेपालगंज|घोराही|तुलसीपुर|रुकुम पूर्व"),
    "karnali": ("karnali province|surkhet|birendranagar|dailekh|jajarkot|salyan|dolpa|humla|jumla|kalikot|mugu",
                "कर्णाली प्रदेश|सुर्खेत|वीरेन्द्रनगर|दैलेख|जाजरकोट|सल्यान|डोल्पा|हुम्ला|जुम्ला|कालिकोट|मुगु|रुकुम पश्चिम"),
    "sudurpashchim": ("sudurpash?chim|far[- ]west(?:ern)?|kailali|kanchanpur|dadeldhura|baitadi|darchula|bajhang|bajura|achham"
                      "|doti|dhangadhi|mahendranagar",
                      "सुदूरपश्चिम|कैलाली|कञ्चनपुर|डडेल्धुरा|बैतडी|दार्चुला|बझाङ|बाजुरा|अछाम|डोटी|धनगढी|महेन्द्रनगर"),
}
# Python's word boundary breaks on Nepali vowel signs, so the edges are spelt out; Nepali also joins "in" and "of" on.
RULES = {
    province: re.compile(rf"\b(?:{english})\b|(?<![\u0900-\u097f])(?:{nepali})(?:मा|को|का|की|बाट|स्थित|का लागि)?(?![\u0900-\u097f])",
                         re.IGNORECASE)
    for province, (english, nepali) in PLACES.items()
}
# "काठमाडौं ।", "Kathmandu, November 4" or "7th November 2026, Kathmandu" at the start says where the newsroom is,
# not where the story happened.
DATELINE = re.compile(
    r"^\s*(?:[^।\n]{0,40}।"
    r"|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4},\s*[A-Za-z]+[\s:.—–-]*"
    r"|[A-Za-z]+,\s*[A-Za-z]+\.?\s+\d{1,2}(?:st|nd|rd|th)?[\s:,.—–-]+"
    r"|[A-Za-z]+\s*(?::|—|–|\s-\s))")

def provinces_in(title: str, excerpt: str = "") -> list[str]:
    """The headline decides; the summary is only read when the headline names no place."""
    for text in (title, DATELINE.sub("", excerpt or "")):
        found = [province for province, rule in RULES.items() if rule.search(text)]
        if found:
            return found
    return []
