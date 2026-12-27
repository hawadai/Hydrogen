# How each tool works

What every tool checks, which outside services it asks, and what those services receive.

## Online link checks

The link, QR and screenshot checkers can also ask these services (`backend/app/services/link_reputation.py`). Only
Google Safe Browsing needs a key. The visitor can untick it, **only the website name is sent**, and the page is never opened.

| Service | What it is | Limits of use |
|---|---|---|
| Cloudflare Security, Quad9, CleanBrowsing, Control D | Security DNS filters | Public resolvers |
| PhishDestroy live, Sinking Yachts, FishFish | Scam and phishing databases | Free and rate limited; can be offline |
| [OpenPhish community feed](https://openphish.com/) | List downloaded hourly, nothing sent | Non-commercial use |
| [CERT Polska warning list](https://cert.pl/en/warning-list/) | List downloaded hourly, nothing sent | Free for any use; it does not endorse this site |
| Google Safe Browsing (v5) | Off until `SAFE_BROWSING_API_KEY` is set. Google gets only 4-byte hash prefixes | **Non-commercial use only.** A paid service must use Google Web Risk instead |
| [rdap.org](https://rdap.org/) | When the domain was registered | Many country endings, such as `.com.np`, do not say |

VirusTotal, URLhaus and PhishTank need account keys and are not used. Check each service's terms before commercial use.

## Screenshot checker

Upload a screenshot of a message, chat or payment. The words are read **in the browser** (Tesseract,
English and Nepali) and can be corrected before checking. The server applies the scam rules to them,
checks up to two website names with the services above, and reads the picture file for an editing
record. The picture is not kept.

- It **cannot tell whether a screenshot is real**, and says so. A missing editing record proves nothing.
- Payment screenshots always get the advice to check your own wallet or bank app.
- Optional, off by default: the redacted words are compared with [scamdb.dev](https://scamdb.dev/)
  (free, no key, 10 checks a day per visitor, data CC BY 4.0). Names are not redacted.

## Photo Privacy Scanner

`/photo-privacy` answers "what could someone learn from my photo before I share it?". It is adapted from PhotoTrace. Everything
runs **in the browser** unless a visitor presses one of the two online buttons. Nothing is saved or added to Scan History.

- **Limits**: JPEG, PNG, HEIC and WebP, 25 MB, 64 megapixels. The kind of file is read from its bytes, so a renamed SVG is refused.
  Chrome and Edge cannot show HEIC, so there only its hidden details are read and the AI is off.
- **Missing details** are often not a fault: chat apps and phones can remove them before the page gets the photo. The page says so.
- **Recorded GPS** (`services/photo/metadata.ts`) needs a valid range and a stated direction (N/S, E/W). The exifr parser fills in a
  coordinate even without a direction; that value is dropped. Compressed or unusual tags can be missed.
- **AI location estimate** (`ai.worker.ts`, `rank.ts`): CLIP ViT-B/32 compares the whole photo and its middle with 334 landmarks,
  1,248 places and 217 countries, using PhotoTrace's cut-offs for refusing to answer. Scores are cosine similarity, not
  probabilities, and accuracy has not been measured. The worker receives pixels and nothing else.
- **Words in the photo** (`words.ts`): two PaddleOCR models (Apache 2.0, from RapidOCR) read signs, and names in the place list or in
  `data/nepal-places.json` are shown. Only full names count. Nepali (Devanagari) writing is not read.
- **Show the address** (online, no key): sends the GPS coordinates through our server to OpenStreetMap's Nominatim. Its
  [usage policy](https://operations.osmfoundation.org/policies/nominatim/) allows one request a second for the whole site, wants
  OpenStreetMap credited and gives no guarantee, so it is only for small use. The server waits its turn and remembers recent answers,
  but only per running copy.
- **Search online with Google AI** (online, needs `GEMINI_API_KEY` on the server; hidden without it): sends a copy of up to 1600 pixels
  without hidden details to Gemini, then looks the answer up on the map. On the free plan Google may use the picture to improve its
  products, and the page says so. A small, quick Gemini model is asked first; `GEMINI_MODEL` and one more are tried if it cannot answer. No service can bring back GPS that was removed from a file; this is a guess from what is visible.
- **Downloads**: nothing until asked. The estimate needs about 120 MB, object recognition about 3 MB.
- **The model file** (89 MB) is not in Git. `npm run build` runs `scripts/photo-model.mjs`, which downloads a fixed version, checks its
  SHA-256 and splits it into 8 MB parts in `public/photo-ai/`. For `npm run dev`, run `node scripts/photo-model.mjs` once.
- **Tests**: `npm test` in `frontend` (Node 24 or newer).

Credits: [CLIP](https://github.com/openai/CLIP), [Xenova's ONNX export](https://huggingface.co/Xenova/clip-vit-base-patch32),
[Natural Earth](https://github.com/nvkelso/natural-earth-vector), [ONNX Runtime](https://github.com/microsoft/onnxruntime),
[exifr](https://github.com/MikeKovarik/exifr), [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [RapidOCR](https://github.com/RapidAI/RapidOCR) and [TensorFlow.js with MobileNet](https://github.com/tensorflow/tfjs-models). Licences are in
`frontend/public/photo-ai/licenses`.

## Data breach check

The Data Breach Check page asks several free services about an email address and groups the answers
by website. No API keys are needed. The page says which services receive the address before the
visitor presses Check; nothing is stored or logged.

| Service | How it is called | What it receives |
|---|---|---|
| [XposedOrNot](https://xposedornot.com/) | Visitor's browser | The address. Free limit: 25 an hour, 100 a day per visitor; credit required, no revenue |
| [LeakCheck](https://leakcheck.io/) | `POST /api/breach/leakcheck` | The first 24 characters of a hash of it |
| [Orelys](https://docs.orelys.io/data-breaches/breach-search) | `POST /api/breach/orelys` | The address |
| [ProjectDiscovery](https://docs.projectdiscovery.io/api-reference/leaks/get-email-stats) | `POST /api/breach/projectdiscovery` | The address. Only "flagged or not" is kept |
| [InfoSearch](https://infosearch.io/docs) | `POST /api/breach/infosearch` | The address, only if the service answers a sample one first |

The server side comes from the LeakLens widget (`backend/app/services/breach_sources.py`). Its four
services that need paid-account keys (Abstract, Encrata, IPQS, Enzoic) are not included. Check each
provider's terms and limits before real public use.

[Have I Been Pwned](https://haveibeenpwned.com/) supplies the list of breached websites (CC BY 4.0,
credited on the page), also used to describe matching sites.

## Privacy Cleanup

After a breach check: exposure severity, a security checklist, guided removal requests, a letter
generator and a request tracker. Nothing is sent to other companies, and removals are never reported as
verified. The live site needs a hosted database for progress to persist. Details, database migration and
settings: [docs/PRIVACY_CLEANUP.md](PRIVACY_CLEANUP.md).

## Cyber Sathi AI

The round button on every page opens an assistant in Nepali and English (Romanized Nepali is understood). It needs `GEMINI_API_KEY`;
without it, or offline, the emergency steps, official contacts and guides still work and the chat says it is off.

- **Free:** 6 finished answers a day, counted in the database and reset at midnight in Nepal. A failed answer is not counted, and a
  resent message keeps its id so it is not counted twice. **Standard:** no daily limit, voice in and out, screenshots, complaint drafts,
  request tracker, safety score, saved chats by consent. **Premium:** hands-free voice conversation, two more voices, PDF report, 7-day
  plan, score history. Every paid route checks the plan on the server (`FEATURES` in `backend/app/services/assistant.py`).
- There are no accounts, so free messages are tied to the browser name, the kind of device and the network. Two identical phones on one
  Wi-Fi can share the same six, and one person's phone and laptop are counted apart.
- Passwords, codes, numbers, emails and full links are taken out of text before it goes to Google. Phone numbers and links the AI writes
  are removed unless they are on the checked list. The AI alone can never say "critical", and never lowers the site's own warning.
- Nepali speech uses Google's text-to-speech, which supports Nepali. If it is unavailable, a Nepali voice on the device is used, never a
  Hindi one; otherwise the answer stays as text.
- Google's free tier has daily limits for the whole site and may use what is sent to improve its products.

## Plans

Free (10 checks a day), Standard (Rs 499 for 30 days, 50 checks a day) and Premium (Rs 1,099 for 30 days, no daily limit). On Free, a
breach check says that data leaked and what kinds, and the server leaves out the site names of the four sources it asks; Privacy Cleanup
is locked, but saved data can always be exported or deleted. XposedOrNot is asked by the browser, so its names are hidden there only.
A free breach check starts after an openly shown 5 second wait. A Premium owner can add 5 family members, each with their own key.
A plan belongs to a random key in the browser; only its hash is stored. Prices and rules: `backend/app/services/plans.py`.

Without `ESEWA_PRODUCT_CODE` the checkout is a labelled demo that takes no money. `EPAYTEST` uses eSewa's test site. For real payments set
`ESEWA_PRODUCT_CODE` and `ESEWA_SECRET_KEY` from an eSewa merchant account. Before charging anyone, check that every outside service below
allows paid use: XposedOrNot's free access does not.
