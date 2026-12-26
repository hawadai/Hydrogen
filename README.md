# CyberSaathi

**Think before you click. Verify before you trust.**

A digital-safety web app for people in Nepal: check links, messages, emails, phone numbers,
QR codes and image metadata, report scams, and recover from them. English, नेपाली and
Romanized Nepali. No account and no paid API required.

## Run it locally

Needs Python 3.12+ and Node.js 22+. Run the two parts in two terminals, from this folder.

**Backend** (http://127.0.0.1:8000, Swagger docs at `/docs`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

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
synthetic-image and face-manipulation signals. Without it the page checks image file details
only. Use port 8001, because the main API uses 8000. Details: [detector/README.md](detector/README.md).

On macOS or Linux use `.venv/bin/python` in place of `.\.venv\Scripts\python`, and `cp`.

> Windows: if `python -m venv` or `npm install` fails inside a deeply nested folder, move the
> project somewhere with a short path such as `C:\dev\CyberSaathi`.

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
Image uploads are limited to 4 MB there.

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
- The detector has no sign-in or rate limit and does not run on the Vercel deployment. See
  [detector/README.md](detector/README.md) before hosting it.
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
