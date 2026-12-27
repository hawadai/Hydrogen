# Setup

To only look around, open the [live site](https://cybersaathi-coral.vercel.app). To start everything with one click on Windows, see
the [project page](../README.md#run-it-on-your-computer).

## Run it locally

Needs Python 3.12+ and Node.js 22+. Run the two parts in two terminals, from the project folder.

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

On macOS or Linux use `.venv/bin/python` in place of `.\.venv\Scripts\python`, and `cp`.

> Windows: if `python -m venv` or `npm install` fails inside a deeply nested folder, move the
> project somewhere with a short path such as `C:\dev\CyberSaathi`.

## Configuration

All settings are in [backend/.env.example](../backend/.env.example) and
[frontend/.env.example](../frontend/.env.example). Optional keys:

| Variable | Effect |
|---|---|
| `GEMINI_API_KEY` | Turns on Cyber Sathi AI. Adds AI explanations, second opinions on messages and the online checks in the Photo Privacy Scanner, each only when the visitor asks. Free key: [AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_VOICE_API_KEY` | A second Google key, used only for Cyber Sathi's voice; the main key stands in when it is busy. Google's free tier makes only 3 recordings a minute and 10 a day per voice model (seen in December 2026), counted per Google project, so make it in another project or turn on billing there |
| `FREE_DAILY_MESSAGES` | Cyber Sathi AI answers a day on the free plan (6) |
| `SAFE_BROWSING_API_KEY` | Adds Google Safe Browsing to the online link checks. Enable the Safe Browsing API in Google Cloud first |

Without them the local rule engine does all the analysis. Google AI runs on the live site. Safe Browsing has not been
run against the live service yet: it is covered only by mocked tests, so try your own key before showing it.

## Test and build

```powershell
cd backend; .\.venv\Scripts\python -m pytest -q
```

```powershell
cd frontend; npm test; npm run build
```

`npm test` needs Node 24 or newer. GitHub runs all of this on every push to `main`.

`npm run preview` (port 4173) serves the build with the production security headers.

## Android app

`mobile` wraps the live site as an Android app. On every push to `main`, `.github/workflows/build.yml` tests and builds the web app, then makes
a test APK: on GitHub open Actions, the newest run, then download `CyberSaathi-debug.apk`. The app needs the internet and always shows the
published site. The APK is for testing only; a store release needs signing. "Save as file" buttons do not work inside the app.

To publish the APK on the repository's Releases page, add a version tag to `main`: `git tag v1.0.0`, then `git push origin v1.0.0`.
`.github/workflows/build-and-release.yml` runs the same tests and build first. Every build is signed with a new test key, so an older
copy has to be removed from the phone before a newer one can be installed.

## Switched-off tools

The AI Media Detector, Email Scanner, Phone Checker and Message Scanner are not on the website. Their code and tests are kept,
and `frontend/src/routes/index.tsx` says how to switch the pages back on. Only the media detector needs its own service:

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
only. Use port 8001, because the main API uses 8000. Details: [detector/README.md](../detector/README.md).
