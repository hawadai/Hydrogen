"""The Premium safety report as a PDF. It is made from the person's own answers, sent back once and not kept."""
from datetime import timedelta
from pathlib import Path

from fpdf import FPDF

from ..data import safety_score
from ..data.emergency import CONTACTS
from .dashboard_stats import today

FONTS = Path(__file__).resolve().parent.parent / "data" / "fonts"
INK, SOFT, BLUE, LINE, FILL = (12, 30, 46), (84, 104, 120), (18, 92, 190), (214, 224, 232), (238, 244, 249)
BAND = {"critical": (185, 28, 28), "improve": (176, 84, 8), "good": (18, 92, 190), "strong": (6, 120, 84)}
WORDS = {
    "en": {
        "title": "Cyber safety report", "made": "Made on {date} by Cyber Sathi AI, CyberSaathi", "score": "Your score",
        "band": {"critical": "Critical", "improve": "Needs improvement", "good": "Good", "strong": "Strong"},
        "note": "This score comes only from your own answers. It is not a security audit and does not prove that an account or device is safe.",
        "areas": "How the score is made up", "next": "What to do next", "none": "Your answers show no open step. Check again in a month.",
        "week": "Your seven-day plan", "day": "Day {n}", "done": "Your checklist", "contacts": "Official contacts in Nepal",
        "forms": "Complaint forms", "foot": "Cyber Sathi AI is an independent assistant. It is not part of the police or the government.", "page": "Page",
    },
    "ne": {
        "title": "साइबर सुरक्षा रिपोर्ट", "made": "{date} मा साइबर साथी AI, CyberSaathi ले बनाएको", "score": "तपाईंको स्कोर",
        "band": {"critical": "गम्भीर", "improve": "सुधार आवश्यक", "good": "राम्रो", "strong": "बलियो"},
        "note": "यो स्कोर तपाईंको आफ्नै उत्तरबाट मात्र बनेको हो। यो पूर्ण सुरक्षा जाँच होइन र खाता वा यन्त्र सुरक्षित छ भन्ने प्रमाण पनि होइन।",
        "areas": "स्कोर कसरी बन्यो", "next": "अब के गर्ने", "none": "तपाईंको उत्तरमा बाँकी काम देखिएन। एक महिनापछि फेरि जाँच्नुहोस्।",
        "week": "तपाईंको सात दिने योजना", "day": "दिन {n}", "done": "तपाईंको सूची", "contacts": "नेपालका आधिकारिक सम्पर्क",
        "forms": "उजुरी फारम", "foot": "साइबर साथी AI स्वतन्त्र सहायक हो। यो प्रहरी वा सरकारको अंग होइन।", "page": "पृष्ठ",
    },
}
DIGITS = str.maketrans("0123456789", "०१२३४५६७८९")


class Page(FPDF):
    words: dict

    def footer(self) -> None:
        self.set_y(-14)
        self.set_font("Noto", size=8)
        self.set_text_color(*SOFT)
        self.cell(0, 5, f"{self.words['foot']}  {self.words['page']} {self.page_no()}", align="C")


def build(answers: dict[str, int], checklist: list[tuple[str, bool]], lang: str) -> bytes:
    words = WORDS[lang]
    number = (lambda value: str(value).translate(DIGITS)) if lang == "ne" else str
    result = safety_score.grade(answers, lang)

    pdf = Page(format="A4")
    pdf.words = words
    pdf.set_margins(18, 16, 18)
    pdf.set_auto_page_break(True, 20)
    pdf.add_font("Noto", "", FONTS / "NotoSansDevanagari-Regular.ttf")
    pdf.add_font("Noto", "B", FONTS / "NotoSansDevanagari-Bold.ttf")
    pdf.set_text_shaping(True)  # joins Nepali letters correctly
    pdf.set_title(words["title"])
    pdf.set_creator("CyberSaathi")
    pdf.add_page()

    def text(value: str, size: float = 10.5, bold: bool = False, colour: tuple = INK, gap: float = 1.5, indent: float = 0) -> None:
        pdf.set_font("Noto", "B" if bold else "", size)
        pdf.set_text_color(*colour)
        pdf.set_x(pdf.l_margin + indent)
        pdf.multi_cell(pdf.epw - indent, size * 0.56, value, align="L", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(gap)

    def heading(value: str) -> None:
        pdf.ln(3)
        if pdf.will_page_break(26):
            pdf.add_page()
        text(value, 13.5, True, BLUE, 1)

    text(words["title"], 21, True, gap=0.5)
    text(words["made"].format(date=number(f"{today():%Y-%m-%d}")), 9.5, colour=SOFT, gap=4)

    top, colour = pdf.get_y(), BAND[result["band"]]
    pdf.set_fill_color(*FILL)
    pdf.rect(pdf.l_margin, top, pdf.epw, 34, style="F", round_corners=True, corner_radius=4)
    pdf.set_xy(pdf.l_margin + 7, top + 5)
    pdf.set_font("Noto", "B", 30)
    pdf.set_text_color(*colour)
    pdf.cell(44, 14, number(f"{result['score']}/100"))
    pdf.set_font("Noto", "B", 13)
    pdf.cell(0, 14, words["band"][result["band"]])
    pdf.set_xy(pdf.l_margin + 7, top + 20)
    pdf.set_font("Noto", "", 8.5)
    pdf.set_text_color(*SOFT)
    pdf.multi_cell(pdf.epw - 14, 4.8, words["note"], align="L")
    pdf.set_y(top + 36)

    heading(words["areas"])
    for area in result["areas"]:
        y, wide = pdf.get_y(), 62
        pdf.set_font("Noto", "", 10)
        pdf.set_text_color(*INK)
        pdf.cell(80, 7, area["name"])
        pdf.set_fill_color(*LINE)
        pdf.rect(pdf.l_margin + 84, y + 2.3, wide, 2.4, style="F", round_corners=True, corner_radius=1.2)
        if area["points"]:
            pdf.set_fill_color(*BLUE)
            pdf.rect(pdf.l_margin + 84, y + 2.3, max(2.4, wide * area["points"] / area["of"]), 2.4, style="F", round_corners=True, corner_radius=1.2)
        pdf.set_xy(pdf.l_margin + 150, y)
        pdf.cell(0, 7, number(f"{area['points']:g}/{area['of']}"), align="R", new_x="LMARGIN", new_y="NEXT")

    heading(words["next"])
    for n, item in enumerate(result["advice"], 1):
        text(f"{number(n)}. {item['text']}", bold=True, gap=0)
        text(item["why"], 9.5, colour=SOFT, indent=6)
    if not result["advice"]:
        text(words["none"])

    heading(words["week"])
    for n, step in enumerate(safety_score.week(answers, lang)):
        date = number(f"{today() + timedelta(days=n):%Y-%m-%d}")
        text(f"{words['day'].format(n=number(n + 1))}, {date}: {step}")

    if checklist:
        heading(words["done"])
        for item, ticked in checklist:
            y = pdf.get_y()
            pdf.set_draw_color(*(BLUE if ticked else SOFT))
            pdf.set_fill_color(*BLUE)
            pdf.rect(pdf.l_margin, y + 1.2, 3.4, 3.4, style="DF" if ticked else "D")
            text(item, indent=7)

    heading(words["contacts"])
    i = 1 if lang == "ne" else 0
    for key in ("police", "police_control", "esewa"):
        contact = CONTACTS[key]
        text(contact["name"][i], bold=True, gap=0)
        text(", ".join(filter(None, [*contact["phones"], contact["email"]])), colour=SOFT)
    text(f"{words['forms']}: https://cyberbureau.nepalpolice.gov.np/report-cyber-crime/", 9.5, colour=SOFT)
    return bytes(pdf.output())
