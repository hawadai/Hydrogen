# CyberSaathi

**Think before you click. Verify before you trust.**

A digital-safety web app for people in Nepal: check links, messages, emails, phone numbers,
QR codes, images, videos and data breaches, report scams, and recover from them. English, नेपाली and
Romanized Nepali. No account and no paid API required.

> **Switched off for now:** the AI Media Detector, Email Scanner, Phone Checker and Message
> Scanner (replaced by the Screenshot Checker) are not on the website, and the `detector` service is not deployed. Their code is kept, so parts of this page that
> describe them apply only once they are restored.

## Demo in one click (Windows)

Install [Python 3.12](https://www.python.org/downloads/) and [Node.js 22+](https://nodejs.org/), then
double-click **`Start CyberSaathi Demo.cmd`**. The first start needs the internet and takes several
minutes; later starts are quick. The media page opens by itself, with 10 sample pictures and 6 sample
videos to click. Keep the window open, and close it to stop the demo.

## Run it locally

Needs Python 3.12+ and Node.js 22+. Run the two parts in two terminals, from this folder.

**Backend** (http://127.0.0.1:8000, Swagger docs at `/docs`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python prepare.py
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

`prepare.py` downloads the free threat lists the scanners compare against. No account or API key is
needed. A source that is offline is reported and skipped, and the app says on screen that it was not
checked.

| List | Used for | From |
|---|---|---|
| [PhishDestroy Primary Live](https://github.com/phishdestroy/destroylist) | Links, emails, messages, QR codes | GitHub |
| [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (MIT) | The same, as a second source | phish.co.za, about 15 MB, can be slow or refuse |
| [FTC unwanted-call complaints](https://www.ftc.gov/policy-notices/open-government/data-sets/do-not-call-data) | US phone numbers only; reports are unverified | ftc.gov, latest five daily files |

**Daily updates.** While the API is running it refreshes any list older than a day by itself (set
`LIST_AUTO_UPDATE=0` to switch this off). To refresh right away, or from your own scheduler, run
`python update_lists.py` in `backend`. Some checks come from ScannerKit Free 4.0, kept in
`backend/app/scannerkit` and translated into the app's wording by `backend/app/detectors/kit.py`.

**Frontend** (http://localhost:5173)

```powershell
cd frontend
npm install
npm run dev
```

**Image and video detector** (optional, http://127.0.0.1:8001, needs Python 3.11 or 3.12)

```powershell
cd detector
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python models.py
.\.venv\Scripts\python -m uvicorn app:app --host 127.0.0.1 --port 8001
```

`models.py` downloads about 286 MB of model files from Hugging Face and checks their hashes.
With the detector running, the AI Media Detector page also accepts video and shows watermark,
synthetic-image and face-manipulation signals, AI labels written on the picture, and file tags.
Without it the page checks image file details
only. Use port 8001, because the main API uses 8000. Details: [detector/README.md](detector/README.md).

On macOS or Linux use `.venv/bin/python` in place of `.\.venv\Scripts\python`, and `cp`.

> Windows: if `python -m venv` or `npm install` fails inside a deeply nested folder, move the
> project somewhere with a short path such as `C:\dev\CyberSaathi`.

## Android app

`mobile` wraps the live site as an Android app. On every push to `main`, `.github/workflows/build.yml` tests and builds the web app, then makes
a test APK: on GitHub open Actions, the newest run, then download `CyberSaathi-APK`. The app needs the internet and always shows the
published site. The APK is for testing only; a store release needs signing. "Save as file" buttons do not work inside the app.

## Plans

Free (10 checks a day), Standard (Rs 499 for 30 days, 50 checks a day) and Premium (Rs 1,099 for 30 days, no daily limit). On Free, a
breach check says that data leaked and what kinds, and the server leaves out the site names of the four sources it asks; Privacy Cleanup
is locked, but saved data can always be exported or deleted. XposedOrNot is asked by the browser, so its names are hidden there only.
A free breach check starts after an openly shown 5 second wait. A Premium owner can add 5 family members, each with their own key.
A plan belongs to a random key in the browser; only its hash is stored. Prices and rules: `backend/app/services/plans.py`.

Without `ESEWA_PRODUCT_CODE` the checkout is a labelled demo that takes no money. `EPAYTEST` uses eSewa's test site. For real payments set
`ESEWA_PRODUCT_CODE` and `ESEWA_SECRET_KEY` from an eSewa merchant account. Before charging anyone, check that every outside service below
allows paid use: XposedOrNot's free access does not.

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

## Privacy Cleanup

After a breach check: exposure severity, a security checklist, guided removal requests, a letter
generator and a request tracker. Nothing is sent to other companies, and removals are never reported as
verified. The live site needs a hosted database for progress to persist. Details, database migration and
settings: [docs/PRIVACY_CLEANUP.md](docs/PRIVACY_CLEANUP.md).

## Screenshot checker

Upload a screenshot of a message, chat or payment. The words are read **in the browser** (Tesseract,
English and Nepali) and can be corrected before checking. The server applies the scam rules to them,
checks up to two website names with the services below, and reads the picture file for an editing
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

## Test and build

```powershell
cd backend; .\.venv\Scripts\python -m pytest -q
```

```powershell
cd frontend; npm run build
```

`npm run preview` (port 4173) serves the build with the production security headers.

## Configuration

All settings are in [backend/.env.example](backend/.env.example) and
[frontend/.env.example](frontend/.env.example). Optional keys:

| Variable | Effect |
|---|---|
| `GEMINI_API_KEY` | Turns on Cyber Sathi AI. Adds AI explanations, second opinions on messages and the online checks in the Photo Privacy Scanner, each only when the visitor asks. Free key: [AI Studio](https://aistudio.google.com/apikey) |
| `FREE_DAILY_MESSAGES` | Cyber Sathi AI answers a day on the free plan (6) |
| `SAFE_BROWSING_API_KEY` | Adds Google Safe Browsing to the online link checks. Enable the Safe Browsing API in Google Cloud first |

Without them the local rule engine does all the analysis. **Neither integration has been
run against the live service yet**: they are covered only by mocked and failure-path tests,
so test with your own key before showing them.

## Deploy

### Vercel (one link, free plan)

The root [vercel.json](vercel.json) publishes the frontend and the API together using
Vercel Services (in beta). From this folder:

```powershell
npx vercel login
```

```powershell
npx vercel link
```

```powershell
npx vercel env add IDENTIFIER_HASH_KEY production
```

```powershell
npx vercel --prod
```

Use a long random string for `IDENTIFIER_HASH_KEY`. Set `DATABASE_URL` to a hosted Postgres
database: without it, reports are kept in temporary storage that is erased when the server restarts.
The Scam Dashboard needs two more settings, see [docs/SCAM_DASHBOARD.md](docs/SCAM_DASHBOARD.md).
Uploads are limited to 4 MB there.

The build also downloads the threat lists and, for the `detector` service, the model files. A
hosted copy starts from the lists saved at publish time; the running server tries to refresh them
daily, but a serverless host can pause that, so publish again now and then to be sure.

**Before publishing**, run `python prepare.py` in `backend`. ftc.gov refused downloads from Vercel
when this was tried, so the US phone complaint list on the live site is the copy from your computer.
It is marked out of date on screen once it ages, and only publishing again renews it.
The detector needs `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` set on the project, and on Vercel allows 30
scans a minute per visitor. It installs from `detector/pyproject.toml`, which swaps in the headless
OpenCV package because the server has no desktop graphics library.

The live copy is at https://cybersaathi-coral.vercel.app. It is not connected to GitHub, so a push
does not update it; run the deploy command again.

### Render (keeps reports, paid disk)

Use [render.yaml](render.yaml) (New > Blueprint) for the API and set `CORS_ORIGINS` to the
frontend address. Deploy `frontend` to Vercel or Netlify with `VITE_API_URL` set to the API
address. This route has not been tried on a live host.

## Known limitations

- Detection is rule based. New wording and unfamiliar tricks will be missed, and a low score
  is not proof of safety.
- The official-domain list in `backend/app/data/brands.py` is maintained by hand and was not
  verified against each organisation. A missing domain causes a false warning.
- Submitted links are never fetched, so page content and redirect targets are unknown.
- The main media check reads metadata only and does not verify Content Credentials signatures.
- The detector's scores are uncalibrated and its two models have not been tested for accuracy
  here. Do not treat a score as proof. Only two public watermark patterns are checked, and no
  audio or lip-sync analysis is done. Review the model licences before public use.
- The detector has no sign-in. See [detector/README.md](detector/README.md) before hosting it.
- The threat lists are only as new as the last download, and new scam sites are often missing
  from them. A missing address or number is not proof of safety. Phone complaint data covers the US
  only, and the extra message rules from ScannerKit are English only.
- Breach results depend on what the outside services know, and they can be unavailable or
  rate limited.
- OCR runs in the browser but downloads Tesseract and language files from a CDN on first use.
  Accuracy on Nepali screenshots has not been measured (only English was tried).
- Live camera QR scanning was not tested on a real device; image upload was.
- Community reports stay private until a moderator approves them at `/admin`, so someone has to
  check that screen regularly.
- Rate limiting is in memory and per process.
- Nepali wording should be reviewed by a native speaker before public release.
- Support contacts were checked on 2026-12-26. Khalti's site blocked the check, so no Khalti
  number is listed.

## Documentation

[API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Demo script](docs/DEMO.md) ·
[Design system](docs/DESIGN_SYSTEM.md) · [Scam Dashboard](docs/SCAM_DASHBOARD.md)
