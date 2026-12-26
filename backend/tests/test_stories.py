"""Common scam stories, and everyday messages that name the same things."""
import pytest

from app.detectors.message import analyse_message
from app.detectors.risk import level_of, score_of


def level(text):
    return level_of(score_of(analyse_message(text)[0]))


SCAMS = {
    "family_emergency": "Mum, my phone broke and this is my new number. I need Rs 15,000 urgently, please send it now",
    "blackmail": "I have your private video. Send Rs 20,000 or I post it to all your Facebook friends",
    "official_threat": "This is the CIB. A money laundering case is registered on your name. Stay on the video call and do not tell anyone",
    "service_cutoff": "तपाईंको बिजुली आज राति काटिनेछ, तुरुन्त यो नम्बरमा फोन गर्नुहोस्",
    "parcel_fee": "Your parcel is at customs. Pay the customs fee of Rs 2,500 to release it",
    "loan_fee": "Instant loan approved with no documents, pay the file charge first",
    "job_fee": "घरमै बसी काम गर्नुहोस्, सुरुमा दर्ता शुल्क १५०० पठाउनुहोस्",
    "task_job": "Like YouTube videos and earn Rs 3,000 every day",
    "fast_profit": "Paisa double garne ho? 5000 halnus 1 hapta ma 10000 paunuhuncha",
    "code_trick": "Maile galti le tapai ko number ma code pathaye, tyo code malai bhannus na",
    "card_details": "Bank bata bolya, card block hudai cha, card ko number ra pin bhannus",
    "refund_trick": "Sorry I sent Rs 3,000 to your wallet by mistake, please return it",
}
EVERYDAY = [
    "I changed my number, please save this one. See you at college",
    "Your parcel from the shop will arrive today between 2 and 5 PM. Please keep your phone on",
    "The police closed the road near Maitighar, take the ring road",
    "Your loan EMI of Rs 9,450 is due on 5 January. Please keep enough balance in your account",
    "Your login code is 552190. It expires in 5 minutes. Do not share it",
    "Please pay the college fee of Rs 12,000 at the accounts office before Friday",
    "विद्यालय शुल्क पुस १५ भित्र बुझाउनुहोला",
    "Scam alert: never pay a customs fee for a parcel you did not order",
    "Dad, I need 2000 for the college trip, can you give it to me when I come home this weekend?",
]


@pytest.mark.parametrize("code,text", SCAMS.items())
def test_known_stories_are_caught(code, text):
    assert code in {item.code for item in analyse_message(text)[0]} and level(text) != "low"


@pytest.mark.parametrize("text", EVERYDAY)
def test_everyday_messages_are_not(text):
    assert level(text) == "low"


def test_long_hostile_text_stays_quick():
    import time
    start = time.perf_counter()
    for piece in ("send 1,1,1,", "पठाउनु ", "your video ", "parcel fee charge ", "rs "):
        analyse_message((piece * 5000)[:5000])
    assert time.perf_counter() - start < 5
