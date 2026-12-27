<div align="center">

<img src="frontend/public/favicon-green.svg" width="72" alt="">

# CyberSaathi

**Stay aware. Stay safe.**

A digital-safety website for people in Nepal, in English and नेपाली.<br>
Check a link, screenshot, photo or QR code, see if your data leaked, and get help after a scam.

**[Open the live site](https://cybersaathi-coral.vercel.app)** &nbsp;|&nbsp; [Five-minute demo](docs/DEMO.md) &nbsp;|&nbsp; [How it is built](docs/ARCHITECTURE.md)

[![Tests and Android app](https://github.com/hawadai/Hydrogen/actions/workflows/build.yml/badge.svg)](https://github.com/hawadai/Hydrogen/actions/workflows/build.yml)

<img src="docs/images/home.webp" width="820" alt="The CyberSaathi home page in the dark theme">

</div>

## The problem

Scam messages in Nepal arrive in Nepali, English and Romanized Nepali, and copy names people trust, such as wallets and
banks. Most safety tools understand only English and give no local help. CyberSaathi explains the warning signs in plain
words and shows what to do next. No account is needed.

## What it does

| Tool | What you get |
|---|---|
| **Link Scanner** | 17 checks on the address plus free security services, shown step by step. The link is never opened. |
| **Screenshot Checker** | Reads the words in a message or payment screenshot and points out scam signs. |
| **QR Scanner** | Shows what a QR code hides before you open or pay anything. |
| **Photo Privacy Scanner** | Shows what a photo gives away, such as GPS, camera details and readable signs. |
| **Data Breach Check** | Asks several free services whether an email address was in a leak. |
| **Privacy Cleanup** | A checklist, removal request guides and a tracker after a leak. |
| **Cyber Sathi AI** | A chat assistant on every page, in Nepali and English. Voice comes with paid plans. |
| **Scam Dashboard** | The newest scam news from Nepali sources, with how each scam works. |
| **I've Been Scammed** | Calm steps, evidence to keep and official contacts. Always free. |
| **Report a Scam** | Private reports that staff review before anything is shown in public. |

<table>
  <tr>
    <td width="50%"><img src="docs/images/link-scanner.webp" alt="Link Scanner showing a high-risk result for an imitation Khalti address"></td>
    <td width="50%"><img src="docs/images/assistant.webp" alt="Cyber Sathi AI open beside the tools"></td>
  </tr>
  <tr>
    <td align="center">Link Scanner with a made-up fake address</td>
    <td align="center">Cyber Sathi AI</td>
  </tr>
</table>

<div align="center">
<img src="docs/images/phone-home.webp" width="230" alt="Home page on a phone"> &nbsp;&nbsp; <img src="docs/images/phone-assistant.webp" width="230" alt="Cyber Sathi AI on a phone">
</div>

## How it works

```mermaid
flowchart LR
  A["Website<br>React"] -->|/api| B["Backend<br>Python, FastAPI"]
  C["Android app"] --> A
  B --> D[("Database")]
  B --> E["Scam rules and<br>saved threat lists"]
  B --> F["Google AI and<br>security services"]
```

- **The backend is required.** It holds the scam rules, reports, plans and secret keys. The website cannot scan links or chat without it.
- **Rules first, AI second.** Risk scores come from rules that show their evidence. AI explains and never sets the score.
- **Privacy.** Scans are not stored on our server. Phone numbers, codes and passwords that can be detected are removed before text goes to AI.

| Part | Built with |
|---|---|
| Website | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.12, FastAPI, SQLAlchemy, SQLite or Postgres |
| AI | Google Gemini on the server; CLIP, PaddleOCR and Tesseract in the browser |
| App and hosting | Capacitor for Android, Vercel, Neon, GitHub Actions |

## Run it on your computer

**Windows, one click:** install [Python 3.12](https://www.python.org/downloads/) and [Node.js 22 or newer](https://nodejs.org/),
download this project, then double-click **`Start CyberSaathi Demo.cmd`**. The first start takes several minutes and needs the
internet. The site then opens at http://localhost:5173. Keep the window open, and close it to stop.

No key is needed, except a free `GEMINI_API_KEY` in `backend/.env` for the AI features. Manual steps for Windows, macOS and
Linux are in [Setup](docs/SETUP.md).

## What is in each folder

| Folder | Contents |
|---|---|
| [`frontend/`](frontend) | The website: pages, components, languages and themes |
| [`backend/`](backend) | The API, scam rules, assistant, database and tests |
| [`mobile/`](mobile) | The Android app, which shows the live site |
| [`detector/`](detector) | Image and video AI detector. Switched off for now, code kept |
| [`docs/`](docs) | Guides and pictures |

## Documentation

| Guide | For |
|---|---|
| [Demo script](docs/DEMO.md) | Presenting it in five minutes, with likely questions |
| [Setup](docs/SETUP.md) | Running, settings, tests and the Android app |
| [Architecture](docs/ARCHITECTURE.md) | How the parts fit, privacy and security decisions |
| [How each tool works](docs/TOOLS.md) | Checks, outside services, plans and credits |
| [API](docs/API.md) | Every endpoint |
| [Scam Dashboard](docs/SCAM_DASHBOARD.md) and [Privacy Cleanup](docs/PRIVACY_CLEANUP.md) | Details, staff area and database |
| [Deploy](docs/DEPLOY.md) and [Design system](docs/DESIGN_SYSTEM.md) | Publishing, colours and components |

## Good to know

- A low score is not proof that something is safe. New tricks can be missed. See [known limitations](docs/LIMITATIONS.md).
- Plans use a demo checkout that takes no money.
- CyberSaathi is independent. It is not part of Nepal Police or the government.

Released under the [MIT License](LICENSE). Outside data and models keep their own terms, listed in [How each tool works](docs/TOOLS.md).
