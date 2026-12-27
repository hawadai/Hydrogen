# Architecture

```mermaid
flowchart TB
  subgraph Browser["Browser (React + Vite)"]
    UI["Pages, themes, two languages"]
    Local["Reads words, QR codes and photo details<br>on the device"]
  end
  subgraph Server["Backend (FastAPI)"]
    Guard["Size limits, rate limits, security headers"]
    Rules["Detectors and risk engine"]
    Assist["Cyber Sathi AI: plan check, redaction, safety rules"]
    Jobs["Scheduled news and list updates"]
  end
  UI --> Guard
  Local --> Guard
  Guard --> Rules
  Guard --> Assist
  Rules --> Lists["Saved threat lists and<br>security services"]
  Assist --> Google["Google AI"]
  Guard --> DB[("SQLite or Postgres")]
  Jobs --> DB
```

- **Website** (`frontend/`): visitors download one language and the code of the page they open. `vite.config.ts` lists what each page needs
  so that it is asked for at once, and pointing at a link fetches its page early (`src/routes/pages.tsx`). Scan history and settings stay in the browser.
- **Backend** (`backend/`): required. It keeps the secret keys, checks plans and limits, and stores reports.
- **Database**: SQLite on your computer, hosted Postgres (Neon) on the live site.
- **Android app** (`mobile/`): shows the live site, so it needs no separate backend.

## Detector service (switched off)

`detector/` is a separate FastAPI process for image and video signals, kept apart because it
needs large model files. In development Vite forwards `/api/media/*` to port 8001. The page
shows its five signals next to the metadata result and never combines them into a verdict.
Files are written to a temporary folder and deleted after each request.

It is not published at the moment. For Vercel, `detector/hosted.py` wraps it with a 4 MB limit and a per-visitor rate limit, and loads
the models once at startup.

## Outside sources

- Link checks compare the address with saved threat lists on the server. Unless the visitor unticks it, the website
  name (never the full link) is also sent to free security services.
- The breach page asks XposedOrNot from the browser and four more services through the server, after the page
  names them. Which service gets what is listed in [TOOLS.md](TOOLS.md#data-breach-check).
- Scam news is fetched by the server every 30 minutes, see [SCAM_DASHBOARD.md](SCAM_DASHBOARD.md).

## Ownership (three workstreams)

| Owner | Paths |
|---|---|
| Frontend | `frontend/src/{pages,routes,services,hooks,context,types,utils,locales}`, `App.tsx`, `main.tsx` |
| Backend, AI, security | `backend/`, `docs/API.md` |
| UI/UX | `frontend/src/{components,styles,animations}`, `frontend/public/` |

Change the contract in `docs/API.md`, `backend/app/schemas` and `frontend/src/types/api.ts`
together.

## Privacy and security decisions

- Scans are processed in memory. Nothing scanned is stored or logged.
- Submitted URLs are parsed as text and never opened.
- Reports store a masked identifier and an HMAC of the full one. Descriptions are redacted
  before saving. A daily-rotating HMAC of the sender's IP stops one source repeating a report.
- Demo rows carry `is_demo` and are excluded from real lists, counts and phone lookups unless
  explicitly requested.
- The AI receives redacted text as JSON data, under an instruction not to follow it; its reply
  is schema-validated, rendered as text, and cannot alter the score.
- Uploads are checked by file signature, byte size and pixel count.
- The UI renders all user text as React text nodes; no `dangerouslySetInnerHTML`.

## Scoring

Each distinct warning sign has a weight in `detectors/catalog.py`; the score is their sum,
capped at 100. Phone scores depend on report count and are capped at 75 because reports are
unverified.
