"""Quiz bank. Answers stay on the server until a choice is submitted."""

# (id, module, difficulty, xp, question(en,ne), choices[(en,ne)], answer_index, explanation(en,ne))
QUESTIONS = [
    ("scam-1", "scams", "easy", 10,
     ("A message says you won Rs. 50,000 in a draw you never entered. What should you do?", "तपाईं सहभागी नभएको चिट्ठामा रु ५०,००० परेको सन्देश आयो। के गर्ने?"),
     [("Reply to claim it", "पाउन जवाफ दिने"), ("Ignore it and report it", "बेवास्ता गरी रिपोर्ट गर्ने"), ("Pay the small fee", "सानो शुल्क तिर्ने")], 1,
     ("You cannot win a draw you did not enter. Prize messages are bait.", "सहभागी नभई चिट्ठा पर्दैन। यस्ता सन्देश पासो हुन्।")),
    ("scam-2", "scams", "medium", 20,
     ("A foreign job agent asks for money today to 'reserve your visa'. What is safest?", "वैदेशिक रोजगार एजेन्टले 'भिसा सुरक्षित गर्न' आजै पैसा माग्यो। सबैभन्दा सुरक्षित के हो?"),
     [("Send it before the seat is gone", "सिट जानुअघि पठाउने"), ("Send half", "आधा पठाउने"), ("Check the agency licence before paying anything", "केही तिर्नुअघि एजेन्सीको इजाजत जाँच्ने")], 2,
     ("Check licences with the Department of Foreign Employment. Urgency is a warning sign.", "वैदेशिक रोजगार विभागमा इजाजत जाँच्नुहोस्। हतार खतराको संकेत हो।")),
    ("otp-1", "otp", "easy", 10,
     ("A caller from 'wallet support' asks for your OTP. What do you do?", "'वालेट सहायता' बाट फोन गरेर OTP माग्यो। के गर्नुहुन्छ?"),
     [("Refuse and end the call", "नदिई फोन काट्ने"), ("Share it if they know your name", "नाम थाहा भए दिने"), ("Share only half", "आधा मात्र दिने")], 0,
     ("No genuine support agent needs your OTP.", "साँचो सहायता कर्मचारीलाई तपाईंको OTP चाहिँदैन।")),
    ("otp-2", "otp", "medium", 20,
     ("You receive an OTP you did not request. What does it likely mean?", "आफूले नमागेको OTP आयो। यसको अर्थ के हुन सक्छ?"),
     [("It is a free reward", "निःशुल्क पुरस्कार"), ("Someone may be trying to access your account", "कसैले तपाईंको खातामा पस्न खोज्दैछ"), ("Your phone is updating", "फोन अपडेट हुँदैछ")], 1,
     ("Do not share it, and change your password if it keeps happening.", "कसैलाई नदिनुहोस्; दोहोरिए पासवर्ड फेर्नुहोस्।")),
    ("phish-1", "phishing", "easy", 10,
     ("Which email sender is most suspicious?", "कुन प्रेषक सबैभन्दा शंकास्पद छ?"),
     [("support@esewa.com.np", "support@esewa.com.np"), ("esewa.support.team@gmail.com", "esewa.support.team@gmail.com"), ("A newsletter you signed up for", "तपाईंले सदस्यता लिएको न्युजलेटर")], 1,
     ("Companies do not handle account problems from free email addresses.", "कम्पनीले निःशुल्क इमेलबाट खाताको काम गर्दैनन्।")),
    ("phish-2", "phishing", "medium", 20,
     ("An attachment is named invoice.pdf.exe. What is it?", "invoice.pdf.exe नामको संलग्न फाइल के हो?"),
     [("A PDF", "PDF"), ("A program disguised as a PDF", "PDF को भेषमा प्रोग्राम"), ("A compressed PDF", "सानो पारिएको PDF")], 1,
     ("The last extension decides the file type. This one runs as a program.", "अन्तिम एक्सटेन्सनले फाइलको प्रकार तय गर्छ। यो प्रोग्राम हो।")),
    ("link-1", "links", "medium", 20,
     ("Where does https://esewa.com.np.verify-kyc.top/login actually go?", "https://esewa.com.np.verify-kyc.top/login वास्तवमा कहाँ जान्छ?"),
     [("eSewa", "eSewa"), ("verify-kyc.top", "verify-kyc.top"), ("The Nepal government", "नेपाल सरकार")], 1,
     ("Read the domain from the right, just before the first single slash.", "पहिलो एकल / अघिको भागलाई दायाँबाट पढ्नुहोस्।")),
    ("link-2", "links", "hard", 30,
     ("Does a padlock (HTTPS) prove a website is genuine?", "ताल्चा चिन्ह (HTTPS) ले वेबसाइट साँचो भएको प्रमाणित गर्छ?"),
     [("Yes", "गर्छ"), ("No, it only encrypts the connection", "गर्दैन, जडान मात्र इन्क्रिप्ट गर्छ"), ("Only on phones", "फोनमा मात्र")], 1,
     ("Scam sites can use HTTPS too. Check the domain.", "ठगी साइटले पनि HTTPS प्रयोग गर्छन्। डोमेन जाँच्नुहोस्।")),
    ("pay-1", "payments", "easy", 10,
     ("A customer shows a payment screenshot. When is it safe to hand over goods?", "ग्राहकले भुक्तानीको स्क्रिनसट देखायो। सामान कहिले दिने?"),
     [("Right away", "तुरुन्तै"), ("After the money appears in your own app", "आफ्नै एपमा पैसा देखिएपछि"), ("If the screenshot looks clear", "स्क्रिनसट स्पष्ट भए")], 1,
     ("Screenshots are easy to fake. Trust your own transaction history.", "स्क्रिनसट सजिलै नक्कली बन्छ। आफ्नै कारोबार विवरण हेर्नुहोस्।")),
    ("pay-2", "payments", "hard", 30,
     ("A buyer says: scan this QR to receive your payment. What is true?", "खरिदकर्ताले भन्यो: पैसा पाउन यो QR स्क्यान गर्नुहोस्। सत्य के हो?"),
     [("Scanning is how you receive money", "स्क्यान गरेर पैसा पाइन्छ"), ("Scanning to pay sends your money out", "स्क्यान गरेर तिर्दा तपाईंको पैसा जान्छ"), ("It is safe if the amount is small", "सानो रकम भए सुरक्षित")], 1,
     ("To receive, you show your own QR. You never scan theirs.", "पैसा पाउन आफ्नो QR देखाउनुहोस्, अरूको स्क्यान होइन।")),
]
BY_ID = {q[0]: q for q in QUESTIONS}


def question_view(lang: str) -> list[dict]:
    i = 1 if lang == "ne" else 0
    return [
        {"id": qid, "module": module, "difficulty": difficulty, "xp": xp, "question": question[i],
         "choices": [c[i] for c in choices]}
        for qid, module, difficulty, xp, question, choices, _, _ in QUESTIONS
    ]


def grade(answers: list[tuple[str, int]], lang: str) -> dict:
    i = 1 if lang == "ne" else 0
    results, xp = [], 0
    for qid, choice in dict(answers).items():
        if qid not in BY_ID:
            raise KeyError(qid)
        _, _, _, points, _, _, answer, explanation = BY_ID[qid]
        correct = choice == answer
        xp += points if correct else 0
        results.append({"id": qid, "correct": correct, "answer": answer, "explanation": explanation[i]})
    return {"success": True, "results": results, "correct_count": sum(r["correct"] for r in results), "xp": xp}
