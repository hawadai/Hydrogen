# Architecture

```
Browser (React + Vite)                         FastAPI
  OCR (Tesseract) and QR decoding (ZXing)  ->  middleware: size, rate limit, headers
  local history and quiz progress              routes -> detectors -> risk engine
                                                        \-> SQLite (community reports only)
                                                        \-> Gemini / Safe Browsing (optional, consented)
```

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
- Submitted URLs are parsed as text and never fetched or resolved.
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
