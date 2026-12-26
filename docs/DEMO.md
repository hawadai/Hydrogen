# Five-minute demo

All examples are fictional and run through the real detection code.

**Before you start:** run both servers, turn on history in Settings, and open the message
scanner once with a screenshot so the OCR files are cached. Test the venue Wi-Fi.

1. **Landing (20 s).** "A message arrives in Nepal in three languages. Can you tell it is a scam?"
2. **Message scanner (90 s).** Press **EN**, Scan: OTP request and reward are highlighted.
   Press **रो** (Romanized) and **ने** (Devanagari): same engine, same warnings. Switch the
   interface to नेपाली and scan again so the advice is in Nepali.
3. **Screenshot OCR (30 s).** Upload a screenshot of a scam message, review the text, scan.
4. **QR (30 s).** QR Scanner > Try Example: the code hides an imitation eSewa address. Nothing opens.
5. **Phone (30 s).** Phone Checker > Try Example > Scan: three demo reports, labelled fictional.
   Then type another number: "Unknown", because no reports does not mean safe.
6. **Report (30 s).** Report a number; show that it appears masked and marked unverified.
7. **Emergency (45 s).** "I shared an OTP": tick steps, download the incident summary.
8. **Academy (30 s).** Finish one challenge and earn a badge.

Also available: email phishing example, link scanner example, AI media example (a labelled
simulation carrying generation metadata), demo analytics under Scam Reports > Demo.

## Likely questions

- *Is it AI?* The warnings come from a transparent local rule engine, so it works offline from
  AI providers and can show its evidence. Gemini optionally explains; it never sets the score.
- *How accurate is it?* Not measured on a labelled dataset yet. Say so; that is the next step.
- *Can it tell if a photo is AI?* Only when the file records it. We do not guess from pixels.
