# CyberSaathi

**Think before you click. Verify before you trust.**

A digital-safety web app for people in Nepal: check links, messages, emails, phone numbers,
QR codes, images, videos and data breaches, report scams, and recover from them. English, नेपाली and
Romanized Nepali. No account and no paid API required.

## Run it locally

Needs Python 3.12+ and Node.js 22+. Run the two parts in two terminals, from this folder.

**Backend** (http://127.0.0.1:8000, Swagger docs at `/docs`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python fetch_phishing_list.py
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

`fetch_phishing_list.py` saves a copy of the public
[Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) list (MIT) for the link
check. It is about 15 MB and can take several minutes. Without it the app still runs and says the
list was not checked. Run it again for a newer copy, then restart the backend.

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

## Data breach check

The Data Breach Check page calls two free services straight from the visitor's browser, so this
app never receives what is typed:

- [XposedOrNot](https://xposedornot.com/) looks up an email address. Its terms require credit and
  no revenue, and its free limits are 25 lookups an hour and 100 a day per visitor address.
- [Have I Been Pwned](https://haveibeenpwned.com/) supplies the list of breached websites
  (CC BY 4.0, credited on the page).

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
| `GEMINI_API_KEY` | Adds plain-language AI explanations (only when the user ticks consent) |
| `SAFE_BROWSING_API_KEY` | Adds Google Safe Browsing reputation for links (same consent) |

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

Use a long random string for `IDENTIFIER_HASH_KEY`. On Vercel, **community reports and report
lookups are temporary**: the database lives in temporary storage that is erased when the server
restarts, and two visitors may be served by different copies. Demo data is recreated each time.
Uploads are limited to 4 MB there.

The build also saves the phishing list and, for the `detector` service, downloads the model files.
The detector needs `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` set on the project, and on Vercel allows 6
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
- The phishing list is only as new as the last build or download, and new scam sites are often
  missing from it. A missing address is not proof of safety.
- Breach results depend on what the two outside services know, and they can be unavailable or
  rate limited.
- OCR runs in the browser but downloads Tesseract and language files from a CDN on first use.
  Accuracy on Nepali screenshots has not been measured (only English was tried).
- Live camera QR scanning was not tested on a real device; image upload was.
- Community reports are unverified and there is no moderation screen. To hide an abusive
  report set its `verification_status` to `rejected` in the database.
- Rate limiting is in memory and per process.
- Nepali wording should be reviewed by a native speaker before public release.
- Support contacts were checked on 2026-12-26. Khalti's site blocked the check, so no Khalti
  number is listed.

## Documentation

[API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Demo script](docs/DEMO.md) ·
[Design system](docs/DESIGN_SYSTEM.md)
