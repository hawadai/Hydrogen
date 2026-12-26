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

1. Push this folder to GitHub.
2. **API on Render**: New > Blueprint, using [render.yaml](render.yaml). Set `CORS_ORIGINS`
   to the frontend origin. Railway works too: root `backend`, start command
   `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, plus a volume for SQLite.
3. **Frontend on Vercel**: root directory `frontend`, preset Vite, set `VITE_API_URL` to the
   API origin. [vercel.json](frontend/vercel.json) handles routing and headers. Netlify uses
   `public/_redirects` and `public/_headers`.
4. After deploying, check which address the API sees for visitors (`TRUST_PROXY`), or all
   visitors may share one rate limit.

These deployment files have not been tried on a live host.

## Known limitations

- Detection is rule based. New wording and unfamiliar tricks will be missed, and a low score
  is not proof of safety.
- The official-domain list in `backend/app/data/brands.py` is maintained by hand and was not
  verified against each organisation. A missing domain causes a false warning.
- Submitted links are never fetched, so page content and redirect targets are unknown.
- Media analysis reads metadata only. It does not detect AI images from pixels and does not
  verify Content Credentials signatures.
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
