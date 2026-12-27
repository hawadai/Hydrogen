# API contract

Base path `/api`. JSON unless noted. TypeScript mirror: `frontend/src/types/api.ts`.
Interactive docs: `http://127.0.0.1:8000/docs`.

## Errors

```json
{ "success": false, "error": { "code": "INVALID_INPUT", "message": "Please check the 'text' field: ..." } }
```

Codes: `INVALID_INPUT` (422), `DUPLICATE` (409), `NOT_FOUND` (404), `LENGTH_REQUIRED` (411),
`PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `SERVER_ERROR` (500).

## Scan response (all scan endpoints)

```json
{
  "success": true,
  "scan_type": "message",
  "risk_score": 85,
  "risk_level": "high",
  "summary": "Strong warning signs found. ...",
  "indicators": [
    { "code": "otp_request", "title": "OTP or PIN request", "severity": "high",
      "evidence": "Send your OTP", "description": "..." }
  ],
  "recommendations": ["Do not share your OTP or PIN with anyone."],
  "analysis_method": "local_rules",
  "limitations": ["..."],
  "is_demo": false,
  "ai_status": "not_requested",
  "ai": null,
  "details": {}
}
```

- `risk_level`: `low` 0-29, `moderate` 30-69, `high` 70-100, `unknown`.
- `risk_score` is `null` for unknown results and for all media results. It counts warning
  signs and is not a probability.
- `analysis_method`: `local_rules`, `community_database`, `metadata_analysis`, with `+gemini`
  appended when AI was used.
- `ai_status`: `not_requested`, `used`, `unavailable`. AI never changes the score.

## Endpoints

All scan bodies accept `language` (`en` | `ne`). Text scans also accept `allow_external_ai`.

| Method and path | Body / query | `details` |
|---|---|---|
| `GET /health` | | `{status, ai_available, reputation_available, temporary_storage, max_upload_mb}` |
| `GET /scan/capabilities` | | `{requires_api_keys, lists{domains, phones, phishing_database}}` |
| `POST /scan/url` | `url` | `host, domain, official_domain, tests[], phishing_list, phishing_lists[], online` |
| `POST /scan/url/steps` | same as `/scan/url` | The same check as JSON lines while it runs: one `read` (tests and saved lists), one `service` per online service with its answer and time, then `result` with the full response |
| `POST /scan/message` | `text`, `platform` | `links[]` |
| `POST /scan/email` | `sender, subject, body, attachments[]` (names only) | `links[], sender_domain` |
| `POST /scan/email/file` | multipart `file` (.eml, max 2 MB), `language` | adds `subject, attachments, reported_authentication` |
| `POST /scan/qr` | `content` (decoded text), `online_check` | `kind`, payment or URL fields |
| `POST /scan/qr/image` | multipart `file` (picture, max 8 MB), `online_check`, `language` | the most worrying of up to 5 codes, plus `content` and `codes` |
| `POST /photo/opinion` | multipart `file` and/or `text`, `agreed=true`, `language` | `{verdict, kind, signs, steps}` from Google AI |
| `POST /photo/risks` | multipart `file` (max 3 MB), `agreed=true`, `language` | `{risks: [{kind, where, why, fix}]}` from Google AI |
| `POST /scan/phone` | `number`, `country_code` (`+977`), `include_demo` | `e164, total_reports, categories[], latest_report, number_type, region, original_carrier, ftc` |
| `POST /scan/media` | multipart `file`, `language` (max 8 MB, 30 MP) | `verdict, format, width, height, camera, software, ...` |
| `GET /reports` | `q, category, province, sort, demo, limit (<=50), offset` | `{items[], total}` |
| `GET /reports/stats` | `demo` | `{total, by_category, by_province, trend[30]}` |
| `GET /reports/categories` | | `{categories, provinces}` |
| `GET /academy/questions` | `language` | `{questions[]}` without answers |
| `POST /academy/submit` | `{answers:[{id, choice}], language}` | `{results[], correct_count, xp}` |
| `GET /assistant/me` | headers `X-Plan-Key`, `X-Visitor`, `X-Device` | `{plan, features[], limit, left, resets_at, available, voices[], history}` |
| `POST /assistant/chat` | `{id, messages[], language, reply, spoken}` | JSON lines: `start`, `text`… (a second `start` means the answer begins again), then `done {actions, left}` or `error {code, message}` |
| `POST /assistant/check` | multipart `text` and/or `file`, `id`, `language` | risk card `{level, signs, now, consequences, prevent, locked, ...}` |
| `POST /assistant/listen`, `/speak`, `/complaint`, `/score`, `/report` | Standard; `report` is Premium | text, MP3 (streamed), drafts, score, PDF |
| `GET, PUT, DELETE /assistant/record`; `PUT /assistant/history`; `/assistant/chats` | paid plans; chats only after consent | saved progress and conversations |
| `GET /emergency/{type}` | `language`; type: `money, otp, password, malware, account, impersonation` | steps, evidence, contacts |

Media verdicts: `potentially_ai`, `potentially_manipulated`, `insufficient_evidence`,
`no_significant_indicators`.

## Detector service (`detector/`, proxied at `/api/media`)

| Method and path | Body | Returns |
|---|---|---|
| `GET /health` | | `{models: {pixel, face}, ocr_ready, watermarks}` |
| `POST /analyze?samples=2..24` | multipart `file` (image, or MP4/MOV/M4V/WebM, max 100 MiB) | `{kind, frames_checked, model_ready, summary, frames[], notice}` |

The summary also carries `visible` (AI labels read from the picture) and the report carries
`metadata` (unverified file tags). Scores run from 0 to 1 and are `null` when not scored. Errors are `{detail}`.

URL scan `details` include `phishing_list` (`listed`, `not_listed` or `unavailable`) and
`phishing_list_date`.

Rate limits per client per minute: 30 scans, 120 reads; 5 reports per 10 minutes.

## Privacy Cleanup

See [PRIVACY_CLEANUP.md](PRIVACY_CLEANUP.md#api).

## Scam Dashboard

Public, under `/api/dashboard`: `GET latest?q&language&source&kind&days` (scam news grouped by type, with coverage trends), `meta, data, warnings, warnings/{id}, articles, feed, messages,
sources, challenge, stream` and `POST report` (multipart `data` + optional `screenshot`),
`corrections, subscribe, unsubscribe`. `GET report/{reference}` returns the status of one report.

Staff, under `/api/admin`: sign in with `POST login`, then send `Authorization: Bearer <token>`.
Reports are sent only through `POST /dashboard/report`.

Scheduler, under `/api/jobs`: `GET sync` and `GET daily`, both need `Authorization: Bearer $CRON_SECRET`.
